//! Reading and writing rows of form tables. These functions take a plain `&Connection`, so the
//! same code serves the writer transaction and the readers.

use kosh_ids::{Blake2s256, NodeId, Uuid7};
use kosh_proto::rpc::v1::RecordFilter;
use kosh_proto::schema::v1::FormDefinition;
use kosh_schema::{
    ddl::{q, table_name},
    values::FieldValue,
};
use rusqlite::{params_from_iter, Connection, OptionalExtension, Row};

use crate::{
    filter::{self, FilterError},
    sql::{from_sql, from_sql_typed, to_sql},
    StoreError,
};

/// The four data states (build spec 7.2). Fixed by the platform.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum DataStateName {
    Draft,
    Uploaded,
    Downloaded,
    Discarded,
}

impl DataStateName {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Draft => "draft",
            Self::Uploaded => "uploaded",
            Self::Downloaded => "downloaded",
            Self::Discarded => "discarded",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        Some(match s {
            "draft" => Self::Draft,
            "uploaded" => Self::Uploaded,
            "downloaded" => Self::Downloaded,
            "discarded" => Self::Discarded,
            _ => return None,
        })
    }
}

/// The `_`-prefixed columns of a form table (build spec 6.3).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SystemColumns {
    pub id: Uuid7,
    pub status: String,
    pub data_state: DataStateName,
    pub owner_node: NodeId,
    pub lease_id: Option<Uuid7>,
    pub origin_node: NodeId,
    pub created_by: Uuid7,
    pub updated_by: Uuid7,
    pub created_at: i64,
    pub updated_at: i64,
    pub uploaded_at: Option<i64>,
    pub discarded_at: Option<i64>,
    pub ttl_expires_at: Option<i64>,
    pub rev: i64,
    pub schema_commit: String,
    pub hash: [u8; 32],
}

/// One row: system columns plus the user fields in form order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoredRecord {
    pub sys: SystemColumns,
    pub fields: Vec<(String, FieldValue)>,
}

impl StoredRecord {
    pub fn field(&self, id: &str) -> Option<&FieldValue> {
        self.fields.iter().find(|(k, _)| k == id).map(|(_, v)| v)
    }

    /// BLAKE2s-256 over the canonical serialisation of the user columns plus `_status`
    /// (build spec 6.3). Used by signatures and by replication state roots.
    pub fn compute_hash(&self) -> [u8; 32] {
        use blake2::Digest as _;
        let mut h = Blake2s256::new();
        for (k, v) in &self.fields {
            h.update((k.len() as u32).to_be_bytes());
            h.update(k.as_bytes());
            h.update(v.canonical_bytes());
        }
        h.update(b"\x00_status\x00");
        h.update(self.sys.status.as_bytes());
        h.finalize().into()
    }
}

const SYSTEM_SELECT: &str = "\"_id\",\"_status\",\"_data_state\",\"_owner_node\",\"_lease_id\",\"_origin_node\",\"_created_by\",\"_updated_by\",\"_created_at\",\"_updated_at\",\"_uploaded_at\",\"_discarded_at\",\"_ttl_expires_at\",\"_rev\",\"_schema_commit\",\"_hash\"";
const N_SYSTEM: usize = 16;

fn uuid_col(row: &Row<'_>, i: usize) -> rusqlite::Result<Uuid7> {
    let b: Vec<u8> = row.get(i)?;
    Uuid7::from_bytes(&b).ok_or_else(|| {
        rusqlite::Error::InvalidColumnType(i, "uuid".into(), rusqlite::types::Type::Blob)
    })
}
fn node_col(row: &Row<'_>, i: usize) -> rusqlite::Result<NodeId> {
    let b: Vec<u8> = row.get(i)?;
    NodeId::from_bytes(&b).ok_or_else(|| {
        rusqlite::Error::InvalidColumnType(i, "node id".into(), rusqlite::types::Type::Blob)
    })
}

fn read_row(row: &Row<'_>, form: &FormDefinition) -> rusqlite::Result<StoredRecord> {
    let lease: Option<Vec<u8>> = row.get(4)?;
    let state: String = row.get(2)?;
    let hash: Vec<u8> = row.get(15)?;
    let sys = SystemColumns {
        id: uuid_col(row, 0)?,
        status: row.get(1)?,
        data_state: DataStateName::parse(&state).ok_or_else(|| {
            rusqlite::Error::InvalidColumnType(2, "_data_state".into(), rusqlite::types::Type::Text)
        })?,
        owner_node: node_col(row, 3)?,
        lease_id: lease.and_then(|b| Uuid7::from_bytes(&b)),
        origin_node: node_col(row, 5)?,
        created_by: uuid_col(row, 6)?,
        updated_by: uuid_col(row, 7)?,
        created_at: row.get(8)?,
        updated_at: row.get(9)?,
        uploaded_at: row.get(10)?,
        discarded_at: row.get(11)?,
        ttl_expires_at: row.get(12)?,
        rev: row.get(13)?,
        schema_commit: row.get(14)?,
        hash: hash.try_into().unwrap_or([0; 32]),
    };
    let mut fields = Vec::with_capacity(form.fields.len());
    for (i, f) in form.fields.iter().enumerate() {
        fields.push((
            f.field_id.clone(),
            from_sql_typed(row.get_ref(N_SYSTEM + i)?, f.field_type()),
        ));
    }
    Ok(StoredRecord { sys, fields })
}

fn select_columns(form: &FormDefinition) -> String {
    let mut cols = SYSTEM_SELECT.to_owned();
    for f in &form.fields {
        cols.push(',');
        cols.push_str(&q(&f.field_id));
    }
    cols
}

fn system_values(r: &StoredRecord) -> Vec<rusqlite::types::Value> {
    use rusqlite::types::Value as V;
    let s = &r.sys;
    vec![
        V::Blob(s.id.as_bytes().to_vec()),
        V::Text(s.status.clone()),
        V::Text(s.data_state.as_str().into()),
        V::Blob(s.owner_node.as_bytes().to_vec()),
        s.lease_id
            .map_or(V::Null, |l| V::Blob(l.as_bytes().to_vec())),
        V::Blob(s.origin_node.as_bytes().to_vec()),
        V::Blob(s.created_by.as_bytes().to_vec()),
        V::Blob(s.updated_by.as_bytes().to_vec()),
        V::Integer(s.created_at),
        V::Integer(s.updated_at),
        s.uploaded_at.map_or(V::Null, V::Integer),
        s.discarded_at.map_or(V::Null, V::Integer),
        s.ttl_expires_at.map_or(V::Null, V::Integer),
        V::Integer(s.rev),
        V::Text(s.schema_commit.clone()),
        V::Blob(s.hash.to_vec()),
    ]
}

fn all_values(form: &FormDefinition, r: &StoredRecord) -> Vec<rusqlite::types::Value> {
    let mut values = system_values(r);
    for f in &form.fields {
        values.push(to_sql(r.field(&f.field_id).unwrap_or(&FieldValue::Null)));
    }
    values
}

pub fn insert(
    conn: &Connection,
    form: &FormDefinition,
    r: &StoredRecord,
) -> Result<(), StoreError> {
    let cols = select_columns(form);
    let n = N_SYSTEM + form.fields.len();
    let marks = vec!["?"; n].join(",");
    conn.execute(
        &format!(
            "INSERT INTO {} ({cols}) VALUES ({marks})",
            q(&table_name(&form.form_id))
        ),
        params_from_iter(all_values(form, r)),
    )?;
    Ok(())
}

/// Overwrites every column of an existing row.
pub fn update(
    conn: &Connection,
    form: &FormDefinition,
    r: &StoredRecord,
) -> Result<(), StoreError> {
    let names: Vec<String> = SYSTEM_SELECT
        .split(',')
        .map(str::to_owned)
        .chain(form.fields.iter().map(|f| q(&f.field_id)))
        .collect();
    let sets: Vec<String> = names.iter().skip(1).map(|n| format!("{n} = ?")).collect();
    let mut values = all_values(form, r);
    let id = values.remove(0);
    values.push(id);
    conn.execute(
        &format!(
            "UPDATE {} SET {} WHERE \"_id\" = ?",
            q(&table_name(&form.form_id)),
            sets.join(", ")
        ),
        params_from_iter(values),
    )?;
    Ok(())
}

pub fn get(
    conn: &Connection,
    form: &FormDefinition,
    id: &Uuid7,
) -> Result<Option<StoredRecord>, StoreError> {
    let sql = format!(
        "SELECT {} FROM {} WHERE \"_id\" = ?1",
        select_columns(form),
        q(&table_name(&form.form_id))
    );
    Ok(conn
        .query_row(&sql, [id.as_bytes().as_slice()], |row| read_row(row, form))
        .optional()?)
}

#[derive(Debug, thiserror::Error)]
pub enum ListError {
    #[error(transparent)]
    Filter(#[from] FilterError),
    #[error(transparent)]
    Store(#[from] StoreError),
}

impl From<rusqlite::Error> for ListError {
    fn from(e: rusqlite::Error) -> Self {
        ListError::Store(StoreError::Sqlite(e))
    }
}

/// Lists records matching `filter`. `offset` is the page cursor.
pub fn list(
    conn: &Connection,
    form: &FormDefinition,
    f: &RecordFilter,
    limit: u32,
    offset: u64,
) -> Result<Vec<StoredRecord>, ListError> {
    let compiled = filter::compile(form, f)?;
    let sql = format!(
        "SELECT {} FROM {} {} {} LIMIT {} OFFSET {}",
        select_columns(form),
        q(&table_name(&form.form_id)),
        compiled.where_sql,
        compiled.order_sql,
        limit.max(1),
        offset
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(compiled.params), |row| read_row(row, form))?;
    Ok(rows.collect::<Result<_, _>>()?)
}

/// Whether another row that counts for uniqueness (uploaded or downloaded) already holds `value`
/// in `field_id`. Drafts on different nodes cannot be checked against each other, so only the
/// states the partial unique index covers are consulted.
pub fn unique_conflict(
    conn: &Connection,
    form_id: &str,
    field_id: &str,
    value: &FieldValue,
    except: &Uuid7,
) -> Result<bool, StoreError> {
    let sql = format!(
        "SELECT EXISTS (SELECT 1 FROM {} WHERE {} = ?1 AND \"_id\" != ?2 AND \"_data_state\" IN ('uploaded','downloaded'))",
        q(&table_name(form_id)),
        q(field_id)
    );
    Ok(conn.query_row(
        &sql,
        rusqlite::params![to_sql(value), except.as_bytes().as_slice()],
        |r| r.get(0),
    )?)
}

/// BLAKE2s-256 over every row of `table`, in rowid order, every column included.
pub fn table_checksum(conn: &Connection, table: &str) -> Result<[u8; 32], StoreError> {
    use blake2::Digest as _;
    let mut stmt = conn.prepare(&format!("SELECT * FROM {} ORDER BY rowid", q(table)))?;
    let n = stmt.column_count();
    let mut rows = stmt.query([])?;
    let mut h = Blake2s256::new();
    while let Some(row) = rows.next()? {
        for i in 0..n {
            h.update(from_sql(row.get_ref(i)?).canonical_bytes());
        }
        h.update(b"\n");
    }
    Ok(h.finalize().into())
}
