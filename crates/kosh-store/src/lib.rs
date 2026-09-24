//! The per-tenant store (build spec Part 6): one SQLite file per org (non-negotiable #1).
//!
//! `TenantStore` owns one writer connection behind a mutex and a small pool of readers. Every
//! mutation happens in [`TenantStore::write`], which is one `BEGIN IMMEDIATE … COMMIT`: the
//! closure's `Ok` commits, its `Err` rolls everything back (non-negotiable #2).

pub mod bootstrap;
pub mod filter;
pub mod records;
pub mod sql;

use std::{
    path::{Path, PathBuf},
    sync::Mutex,
};

use kosh_ids::OrgId;
use kosh_proto::{schema::v1::FormDefinition, textproto};
use rusqlite::{params, Connection, OptionalExtension, Transaction, TransactionBehavior};

pub use records::{DataStateName, StoredRecord, SystemColumns};

/// How an org's data is protected at rest on disk.
///
/// KOSH-OPEN(#7): page-level encryption (SQLCipher-style) versus filesystem/OS-level encryption.
/// The passphrase-derived key for primaries is settled; the mechanism is not. Applied default:
/// filesystem/OS level through M8, so the store itself writes plaintext pages. Stop before M8 if
/// page-level is wanted earlier, since it changes replication snapshots.
pub const AT_REST_ENCRYPTION: AtRest = AtRest::FilesystemLevel;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AtRest {
    FilesystemLevel,
    PageLevel,
}

const MAX_READERS: usize = 4;

#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error(transparent)]
    Sqlite(#[from] rusqlite::Error),
    #[error("org {0} already exists")]
    AlreadyExists(String),
    #[error("org {0} not found")]
    OrgNotFound(String),
    #[error("stored form {0} is unreadable: {1}")]
    CorruptForm(String, String),
    #[error(transparent)]
    Io(#[from] std::io::Error),
}

/// Which pragmas an org's file is opened with. Primaries use `synchronous=FULL`; workers `NORMAL`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Durability {
    Primary,
    Worker,
}

pub struct TenantStore {
    org: OrgId,
    path: PathBuf,
    durability: Durability,
    writer: Mutex<Connection>,
    readers: Mutex<Vec<Connection>>,
}

/// The write transaction handed to domain operations.
pub struct Tx<'a> {
    tx: Transaction<'a>,
}

impl<'a> Tx<'a> {
    /// The underlying connection, for the record helpers.
    pub fn conn(&self) -> &Connection {
        &self.tx
    }

    pub fn meta_get(&self, key: &str) -> Result<Option<String>, StoreError> {
        meta_get(&self.tx, key)
    }

    pub fn meta_set(&self, key: &str, value: &str) -> Result<(), StoreError> {
        self.tx.execute("INSERT INTO _meta (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value", params![key, value])?;
        Ok(())
    }

    /// Runs DDL statements inside the transaction.
    pub fn exec_ddl(&self, statements: &[String]) -> Result<(), StoreError> {
        for s in statements {
            self.tx.execute_batch(s)?;
        }
        Ok(())
    }

    pub fn form(&self, form_id: &str) -> Result<Option<AppliedForm>, StoreError> {
        applied_form(&self.tx, form_id)
    }

    pub fn put_form(
        &self,
        form: &FormDefinition,
        schema_commit: &str,
        now: i64,
    ) -> Result<(), StoreError> {
        self.tx.execute(
            "INSERT INTO _forms (form_id, module_id, textproto, schema_commit, applied_at) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(form_id) DO UPDATE SET module_id = excluded.module_id, textproto = excluded.textproto,
               schema_commit = excluded.schema_commit, applied_at = excluded.applied_at",
            params![form.form_id, form.module_id, textproto::print(form), schema_commit, now],
        )?;
        Ok(())
    }

    pub fn audit(&self, entry: &AuditEntry<'_>) -> Result<(), StoreError> {
        self.tx.execute(
            "INSERT INTO _audit (at, user_id, node_id, agent_id, action, form_id, record_id, detail, commit_sha)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                entry.at,
                entry.user_id.as_slice(),
                entry.node_id.as_slice(),
                entry.agent_id.map(|a| a.to_vec()),
                entry.action,
                entry.form_id,
                entry.record_id.map(|r| r.to_vec()),
                entry.detail,
                entry.commit_sha,
            ],
        )?;
        Ok(())
    }
}

/// A form definition as applied to this file.
#[derive(Debug, Clone)]
pub struct AppliedForm {
    pub form: FormDefinition,
    pub schema_commit: String,
    pub applied_at: i64,
}

/// One append to `_audit`.
pub struct AuditEntry<'a> {
    pub at: i64,
    pub user_id: [u8; 16],
    pub node_id: [u8; 16],
    pub agent_id: Option<[u8; 16]>,
    pub action: &'a str,
    pub form_id: Option<&'a str>,
    pub record_id: Option<[u8; 16]>,
    pub detail: &'a str,
    pub commit_sha: Option<&'a str>,
}

fn meta_get(conn: &Connection, key: &str) -> Result<Option<String>, StoreError> {
    Ok(conn
        .query_row("SELECT value FROM _meta WHERE key = ?1", [key], |r| {
            r.get(0)
        })
        .optional()?)
}

fn applied_form(conn: &Connection, form_id: &str) -> Result<Option<AppliedForm>, StoreError> {
    let row: Option<(String, String, i64)> = conn
        .query_row(
            "SELECT textproto, schema_commit, applied_at FROM _forms WHERE form_id = ?1",
            [form_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;
    row.map(|(text, schema_commit, applied_at)| {
        let form = textproto::parse(&text)
            .map_err(|e| StoreError::CorruptForm(form_id.to_owned(), e.to_string()))?;
        Ok(AppliedForm {
            form,
            schema_commit,
            applied_at,
        })
    })
    .transpose()
}

fn open_conn(path: &Path, durability: Durability) -> Result<Connection, StoreError> {
    let conn = Connection::open(path)?;
    let sync = match durability {
        Durability::Primary => "FULL",
        Durability::Worker => "NORMAL",
    };
    conn.execute_batch(&format!(
        "PRAGMA journal_mode=WAL; PRAGMA synchronous={sync}; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA temp_store=MEMORY;"
    ))?;
    Ok(conn)
}

impl TenantStore {
    /// The database file for an org inside its org directory.
    pub fn db_path(org_dir: &Path, org: &OrgId) -> PathBuf {
        org_dir.join(format!("{org}.sqlite"))
    }

    /// Creates the org's SQLite file and its system tables. Fails if it already exists.
    pub fn create(org_dir: &Path, org: &OrgId, durability: Durability) -> Result<Self, StoreError> {
        let path = Self::db_path(org_dir, org);
        if path.exists() {
            return Err(StoreError::AlreadyExists(org.to_string()));
        }
        std::fs::create_dir_all(org_dir)?;
        let mut conn = open_conn(&path, durability)?;
        let tx = conn.transaction()?;
        tx.execute_batch(bootstrap::SYSTEM_TABLES)?;
        tx.execute(
            "INSERT INTO _meta (key, value) VALUES ('org_id', ?1), ('store_version', ?2)",
            params![org.as_str(), bootstrap::STORE_VERSION.to_string()],
        )?;
        tx.commit()?;
        Ok(Self {
            org: org.clone(),
            path,
            durability,
            writer: Mutex::new(conn),
            readers: Mutex::new(Vec::new()),
        })
    }

    pub fn open(org_dir: &Path, org: &OrgId, durability: Durability) -> Result<Self, StoreError> {
        let path = Self::db_path(org_dir, org);
        if !path.exists() {
            return Err(StoreError::OrgNotFound(org.to_string()));
        }
        let conn = open_conn(&path, durability)?;
        Ok(Self {
            org: org.clone(),
            path,
            durability,
            writer: Mutex::new(conn),
            readers: Mutex::new(Vec::new()),
        })
    }

    pub fn org(&self) -> &OrgId {
        &self.org
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Runs `f` in one write transaction. `Ok` commits; `Err` rolls back and leaves the file as it
    /// was. Nothing is visible to any other connection before commit.
    pub fn write<T, E>(&self, f: impl FnOnce(&Tx<'_>) -> Result<T, E>) -> Result<T, E>
    where
        E: From<StoreError>,
    {
        let mut conn = self.writer.lock().expect("writer mutex poisoned");
        let tx = conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(StoreError::from)?;
        let tx = Tx { tx };
        let out = f(&tx)?;
        tx.tx.commit().map_err(StoreError::from)?;
        Ok(out)
    }

    /// Runs `f` against a reader connection.
    pub fn read<T, E>(&self, f: impl FnOnce(&Connection) -> Result<T, E>) -> Result<T, E>
    where
        E: From<StoreError>,
    {
        let conn = self.readers.lock().expect("reader pool poisoned").pop();
        let conn = match conn {
            Some(c) => c,
            None => open_conn(&self.path, self.durability)?,
        };
        let out = f(&conn);
        let mut pool = self.readers.lock().expect("reader pool poisoned");
        if pool.len() < MAX_READERS {
            pool.push(conn);
        }
        out
    }

    pub fn meta(&self, key: &str) -> Result<Option<String>, StoreError> {
        self.read(|c| meta_get(c, key))
    }

    pub fn form(&self, form_id: &str) -> Result<Option<AppliedForm>, StoreError> {
        self.read(|c| applied_form(c, form_id))
    }

    pub fn forms(&self) -> Result<Vec<AppliedForm>, StoreError> {
        self.read(|c| {
            let mut stmt = c.prepare("SELECT form_id FROM _forms ORDER BY form_id")?;
            let ids: Vec<String> = stmt
                .query_map([], |r| r.get(0))?
                .collect::<Result<_, _>>()?;
            ids.iter()
                .filter_map(|id| applied_form(c, id).transpose())
                .collect()
        })
    }

    /// BLAKE2s-256 over every row of a table in primary-key order. Tests use it to prove that a
    /// refused operation left the table untouched.
    pub fn table_checksum(&self, table: &str) -> Result<[u8; 32], StoreError> {
        self.read(|c| records::table_checksum(c, table))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_at_rest_is_filesystem_level() {
        assert_eq!(AT_REST_ENCRYPTION, AtRest::FilesystemLevel);
    }

    #[test]
    fn create_bootstraps_system_tables_and_rolls_back_on_error() {
        let dir = tempfile::tempdir().unwrap();
        let org = OrgId::new("acme").unwrap();
        let store = TenantStore::create(dir.path(), &org, Durability::Primary).unwrap();
        assert_eq!(store.meta("store_version").unwrap().as_deref(), Some("1"));
        assert!(matches!(
            TenantStore::create(dir.path(), &org, Durability::Primary),
            Err(StoreError::AlreadyExists(_))
        ));

        let r: Result<(), StoreError> = store.write(|tx| {
            tx.meta_set("probe", "1")?;
            Err(StoreError::OrgNotFound("forced".into()))
        });
        assert!(r.is_err());
        assert_eq!(store.meta("probe").unwrap(), None, "rolled back");
    }

    #[test]
    fn audit_is_append_only() {
        let dir = tempfile::tempdir().unwrap();
        let store = TenantStore::create(
            dir.path(),
            &OrgId::new("acme").unwrap(),
            Durability::Primary,
        )
        .unwrap();
        store
            .write(|tx| {
                tx.audit(&AuditEntry {
                    at: 1,
                    user_id: [1; 16],
                    node_id: [2; 16],
                    agent_id: None,
                    action: "probe",
                    form_id: None,
                    record_id: None,
                    detail: "{}",
                    commit_sha: None,
                })
            })
            .unwrap();
        let e: Result<(), StoreError> = store.write(|tx| {
            tx.conn().execute("UPDATE _audit SET action = 'x'", [])?;
            Ok(())
        });
        assert!(e.unwrap_err().to_string().contains("append-only"));
        let e: Result<(), StoreError> = store.write(|tx| {
            tx.conn().execute("DELETE FROM _audit", [])?;
            Ok(())
        });
        assert!(e.unwrap_err().to_string().contains("append-only"));
    }
}
