//! Schema migrations for existing forms (build spec 7.7, Part 8).
//!
//! Changing an existing form never applies directly. `generate` commits the new definition and a
//! migration file together, and records the migration as pending; `apply` is a separate, explicit
//! step that runs the DDL in one transaction once the ack policy is satisfied. New forms apply
//! immediately and are not migrations.

use kosh_ids::{NodeId, Uuid7};
use kosh_proto::{
    schema::v1::{schema_change::Change, FieldType, FormDefinition, Migration},
    textproto,
};
use kosh_schema::{
    ddl::{q, table_name},
    diff::{self, diff, is_text_type, migration_ddl, type_changes},
    validate,
};
use kosh_store::{records, Tx};
use rusqlite::{params, OptionalExtension};

use crate::{audit, commit::with_commit, now_ms, Actor, DomainError, Org};

/// A pending or applied migration, as `_migrations` records it.
#[derive(Debug, Clone)]
pub struct MigrationRow {
    pub seq: u64,
    pub form_id: String,
    pub applied_at: Option<i64>,
    pub from_commit: String,
    pub to_commit: String,
    pub rollback_of: Option<String>,
}

/// The outcome of evaluating a migration's ack policy.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AckOutcome {
    pub policy: &'static str,
    pub acked: Vec<NodeId>,
    pub pending: Vec<NodeId>,
    pub evicted: Vec<NodeId>,
    pub satisfied: bool,
}

impl AckOutcome {
    fn json(&self) -> String {
        let ids = |v: &[NodeId]| {
            v.iter()
                .map(|n| format!("\"{n}\""))
                .collect::<Vec<_>>()
                .join(",")
        };
        format!(
            "{{\"policy\":\"{}\",\"acked\":[{}],\"pending\":[{}],\"evicted\":[{}],\"satisfied\":{}}}",
            self.policy,
            ids(&self.acked),
            ids(&self.pending),
            ids(&self.evicted),
            self.satisfied
        )
    }
}

/// Decides whether a migration may be applied (build spec 7.7). M2 ships the single-node policy;
/// quorum-plus-eviction across workers and replicas arrives in M7.
pub trait AckPolicy {
    fn evaluate(&self, tx: &Tx<'_>, seq: u64, primary: NodeId) -> Result<AckOutcome, DomainError>;
}

/// A primary with no workers or replicas: its own delivery is the only one, so it auto-acks.
pub struct SingleNodePolicy;

impl AckPolicy for SingleNodePolicy {
    fn evaluate(
        &self,
        _tx: &Tx<'_>,
        _seq: u64,
        primary: NodeId,
    ) -> Result<AckOutcome, DomainError> {
        Ok(AckOutcome {
            policy: "single_node",
            acked: vec![primary],
            pending: vec![],
            evicted: vec![],
            satisfied: true,
        })
    }
}

/// The result of generating a migration.
#[derive(Debug, Clone)]
pub struct Generated {
    pub migration: Migration,
    pub path: String,
    pub commit: String,
}

fn slug(form_id: &str, d: &diff::Diff) -> String {
    let s: String = format!("{form_id}_{}", diff::summary(d))
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '_'
            }
        })
        .collect();
    let mut s = s
        .split('_')
        .filter(|p| !p.is_empty())
        .collect::<Vec<_>>()
        .join("_");
    s.truncate(60);
    s.trim_end_matches('_').to_owned()
}

pub fn file_name(seq: u64, slug: &str) -> String {
    format!("migrations/{seq:04}_{slug}.textproto")
}

fn next_seq(tx: &Tx<'_>) -> Result<u64, DomainError> {
    let max: Option<i64> = tx
        .conn()
        .query_row("SELECT max(seq) FROM _migrations", [], |r| r.get(0))
        .map_err(kosh_store::StoreError::from)?;
    Ok(max.unwrap_or(0) as u64 + 1)
}

fn pending_for(tx: &Tx<'_>, form_id: &str) -> Result<Option<u64>, DomainError> {
    let seq: Option<i64> = tx
        .conn()
        .query_row("SELECT seq FROM _migrations WHERE form_id = ?1 AND applied_at IS NULL ORDER BY seq LIMIT 1", [form_id], |r| r.get(0))
        .optional()
        .map_err(kosh_store::StoreError::from)?;
    Ok(seq.map(|s| s as u64))
}

fn ids(tx: &Tx<'_>, sql: &str, p: impl rusqlite::Params) -> Result<Vec<Uuid7>, DomainError> {
    let mut stmt = tx
        .conn()
        .prepare(sql)
        .map_err(kosh_store::StoreError::from)?;
    let rows = stmt
        .query_map(p, |r| r.get::<_, Vec<u8>>(0))
        .map_err(kosh_store::StoreError::from)?;
    let mut out = Vec::new();
    for r in rows {
        if let Some(id) = Uuid7::from_bytes(&r.map_err(kosh_store::StoreError::from)?) {
            out.push(id);
        }
    }
    Ok(out)
}

/// The checks that need the data: a change that live rows would violate is refused, naming the
/// rows. Field-type changes are refused outright (see `kosh_schema::diff::type_changes`).
pub(crate) fn precheck(
    tx: &Tx<'_>,
    old: &FormDefinition,
    new: &FormDefinition,
) -> Result<(), DomainError> {
    let changed_types = type_changes(old, new);
    if !changed_types.is_empty() {
        return Err(DomainError::Refused {
            reason: format!(
                "changing a field's type is not supported; add a new field instead ({})",
                changed_types.join(", ")
            ),
            record_ids: vec![],
        });
    }
    let t = q(&table_name(&new.form_id));
    for change in diff(old, new)
        .changes
        .iter()
        .filter_map(|c| c.change.as_ref())
    {
        match change {
            Change::DropStatus(status) => {
                let occupied = ids(
                    tx,
                    &format!("SELECT \"_id\" FROM {t} WHERE \"_status\" = ?1 ORDER BY \"_id\""),
                    [status],
                )?;
                if !occupied.is_empty() {
                    return Err(DomainError::Refused {
                        reason: format!(
                            "status {status:?} is occupied by {} record(s); move them first",
                            occupied.len()
                        ),
                        record_ids: occupied,
                    });
                }
            }
            Change::AddField(f) if f.is_required && f.default_value.is_empty() => {
                let rows = ids(tx, &format!("SELECT \"_id\" FROM {t} ORDER BY \"_id\""), [])?;
                if !rows.is_empty() {
                    return Err(DomainError::Refused {
                        reason: format!("required field {:?} has no default_value, and {} existing record(s) would have no value", f.field_id, rows.len()),
                        record_ids: rows,
                    });
                }
            }
            Change::AlterField(fc) => {
                let (Some(from), Some(to)) = (&fc.from, &fc.to) else {
                    continue;
                };
                let col = q(&to.field_id);
                if to.is_required && !from.is_required {
                    let empty = if is_text_type(to.field_type()) {
                        format!(" OR {col} = ''")
                    } else {
                        String::new()
                    };
                    let bad = ids(
                        tx,
                        &format!(
                            "SELECT \"_id\" FROM {t} WHERE {col} IS NULL{empty} ORDER BY \"_id\""
                        ),
                        [],
                    )?;
                    if !bad.is_empty() {
                        return Err(DomainError::Refused {
                            reason: format!(
                                "{} record(s) have no value for {:?}, which would become required",
                                bad.len(),
                                to.field_id
                            ),
                            record_ids: bad,
                        });
                    }
                }
                if to.is_unique && !from.is_unique {
                    let bad = ids(
                        tx,
                        &format!(
                            "SELECT \"_id\" FROM {t} WHERE \"_data_state\" IN ('uploaded','downloaded') AND {col} IS NOT NULL AND {col} IN
                             (SELECT {col} FROM {t} WHERE \"_data_state\" IN ('uploaded','downloaded') GROUP BY {col} HAVING count(*) > 1) ORDER BY \"_id\""
                        ),
                        [],
                    )?;
                    if !bad.is_empty() {
                        return Err(DomainError::Refused {
                            reason: format!(
                                "{} record(s) share values of {:?}, which would become unique",
                                bad.len(),
                                to.field_id
                            ),
                            record_ids: bad,
                        });
                    }
                }
                if to.field_type() == FieldType::Enum {
                    let allowed: Vec<String> = to
                        .enum_spec
                        .as_ref()
                        .map(|e| e.values.clone())
                        .unwrap_or_default();
                    let list = allowed
                        .iter()
                        .map(|v| kosh_schema::ddl::lit(v))
                        .collect::<Vec<_>>()
                        .join(",");
                    let bad = ids(tx, &format!("SELECT \"_id\" FROM {t} WHERE {col} IS NOT NULL AND {col} NOT IN ({list}) ORDER BY \"_id\""), [])?;
                    if !bad.is_empty() {
                        return Err(DomainError::Refused {
                            reason: format!(
                                "{} record(s) hold values of {:?} that are no longer allowed",
                                bad.len(),
                                to.field_id
                            ),
                            record_ids: bad,
                        });
                    }
                }
                if !to.validation_regex.is_empty() && to.validation_regex != from.validation_regex {
                    let re = regex::Regex::new(&to.validation_regex)
                        .map_err(|e| DomainError::Internal(e.to_string()))?;
                    let rows = records::list(
                        tx.conn(),
                        old,
                        &kosh_proto::rpc::v1::RecordFilter {
                            include_discarded: true,
                            ..Default::default()
                        },
                        u32::MAX,
                        0,
                    )?;
                    let bad: Vec<Uuid7> = rows
                        .iter()
                        .filter(|r| {
                            r.field(&to.field_id)
                                .and_then(|v| v.string_form())
                                .is_some_and(|s| !re.is_match(&s))
                        })
                        .map(|r| r.sys.id)
                        .collect();
                    if !bad.is_empty() {
                        return Err(DomainError::Refused {
                            reason: format!(
                                "{} record(s) do not match the new pattern for {:?}",
                                bad.len(),
                                to.field_id
                            ),
                            record_ids: bad,
                        });
                    }
                }
            }
            _ => {}
        }
    }
    Ok(())
}

/// Runs a form's DDL change inside `tx` and brings every row's `_hash` up to date, since `_hash`
/// covers the user columns and those just changed.
pub(crate) fn run_ddl(
    tx: &Tx<'_>,
    old: &FormDefinition,
    new: &FormDefinition,
) -> Result<(), DomainError> {
    tx.exec_ddl(&migration_ddl(old, new))?;
    rehash(tx, new)
}

pub(crate) fn rehash(tx: &Tx<'_>, form: &FormDefinition) -> Result<(), DomainError> {
    let rows = records::list(
        tx.conn(),
        form,
        &kosh_proto::rpc::v1::RecordFilter {
            include_discarded: true,
            ..Default::default()
        },
        u32::MAX,
        0,
    )?;
    let sql = format!(
        "UPDATE {} SET \"_hash\" = ?1 WHERE \"_id\" = ?2",
        q(&table_name(&form.form_id))
    );
    for r in rows {
        tx.conn()
            .execute(
                &sql,
                params![r.compute_hash().to_vec(), r.sys.id.as_bytes().to_vec()],
            )
            .map_err(kosh_store::StoreError::from)?;
    }
    Ok(())
}

/// Generates a migration for a changed definition of an existing form: commits the new
/// `forms/<id>.textproto` and `migrations/<seq>_<slug>.textproto` in one commit and records the
/// migration as pending. The database schema is not touched.
pub fn generate(org: &Org, actor: &Actor, text: &str) -> Result<Generated, DomainError> {
    let new: FormDefinition = textproto::parse(text)?;
    validate(&new).map_err(DomainError::InvalidSchema)?;
    with_commit(org, |tx, c| {
        let applied = tx
            .form(&new.form_id)?
            .ok_or_else(|| DomainError::NotFound(format!("form {}", new.form_id)))?;
        if let Some(seq) = pending_for(tx, &new.form_id)? {
            return Err(DomainError::Conflict(format!(
                "migration {seq} for form {} is pending; apply it first",
                new.form_id
            )));
        }
        let d = diff(&applied.form, &new);
        if d.is_empty() && applied.form == new {
            return Err(DomainError::Conflict(format!(
                "form {} is unchanged",
                new.form_id
            )));
        }
        kosh_schema::validate_against_repo(
            &new,
            |other| tx.form(other).ok().flatten().is_some(),
            |p| org.repo.file_exists(None, p),
        )
        .map_err(DomainError::InvalidSchema)?;
        crate::hooks::check_bindings(org, &new)?;
        precheck(tx, &applied.form, &new)?;

        let seq = next_seq(tx)?;
        let migration = Migration {
            seq,
            form_id: new.form_id.clone(),
            from_commit: applied.schema_commit.clone(),
            // The commit that adds this file is its to_commit; a file cannot name its own commit,
            // so the sha is recorded in _migrations.to_commit instead.
            to_commit: String::new(),
            changes: d.changes.clone(),
            data_loss: d.data_loss,
            generated_sql: migration_ddl(&applied.form, &new).join(";\n"),
        };
        let path = file_name(seq, &slug(&new.form_id, &d));
        let mig_text = textproto::print(&migration);
        let form_path = format!("forms/{}.textproto", new.form_id);
        let message = format!(
            "form {}: migration {seq:04} ({})",
            new.form_id,
            diff::summary(&d)
        );
        let sha = c.commit(
            tx,
            actor,
            &message,
            &[
                (&form_path, Some(text.as_bytes())),
                (&path, Some(mig_text.as_bytes())),
            ],
        )?;
        tx.conn()
            .execute(
                "INSERT INTO _migrations (seq, form_id, applied_at, from_commit, to_commit) VALUES (?1, ?2, NULL, ?3, ?4)",
                params![seq as i64, new.form_id, applied.schema_commit, sha],
            )
            .map_err(kosh_store::StoreError::from)?;
        audit(
            tx,
            actor,
            "migration.generate",
            Some(&new.form_id),
            None,
            &format!("{{\"seq\":{seq},\"data_loss\":{}}}", d.data_loss),
        )?;
        Ok(Generated {
            migration,
            path,
            commit: sha,
        })
    })
}

fn row(tx: &Tx<'_>, seq: u64) -> Result<MigrationRow, DomainError> {
    tx.conn()
        .query_row("SELECT seq, form_id, applied_at, from_commit, to_commit, rollback_of FROM _migrations WHERE seq = ?1", [seq as i64], |r| {
            Ok(MigrationRow { seq: r.get::<_, i64>(0)? as u64, form_id: r.get(1)?, applied_at: r.get(2)?, from_commit: r.get(3)?, to_commit: r.get(4)?, rollback_of: r.get(5)? })
        })
        .optional()
        .map_err(kosh_store::StoreError::from)?
        .ok_or_else(|| DomainError::NotFound(format!("migration {seq}")))
}

/// The result of applying a migration.
#[derive(Debug, Clone)]
pub struct Applied {
    pub seq: u64,
    pub form_id: String,
    pub acks: AckOutcome,
}

/// Applies a pending migration: regenerates its DDL from the two definitions and refuses if that
/// differs from the reviewed SQL in the file, refuses data loss unless allowed, checks the data,
/// evaluates the ack policy, then runs the DDL and records the result in one transaction.
pub fn apply(
    org: &Org,
    actor: &Actor,
    seq: u64,
    allow_data_loss: bool,
    policy: &dyn AckPolicy,
) -> Result<Applied, DomainError> {
    let primary = org.primary_node()?;
    org.store.write(|tx| {
        let m = row(tx, seq)?;
        if m.applied_at.is_some() {
            return Err(DomainError::Conflict(format!("migration {seq} is already applied")));
        }
        let files = org.repo.list_dir(Some(&m.to_commit), "migrations")?;
        let prefix = format!("{seq:04}_");
        let file = files.iter().find(|f| f.starts_with(&prefix)).ok_or_else(|| DomainError::NotFound(format!("migration file {prefix}* at {}", m.to_commit)))?;
        let migration: Migration = textproto::parse(&String::from_utf8_lossy(&org.repo.read_file(Some(&m.to_commit), &format!("migrations/{file}"))?))?;

        let applied = tx.form(&m.form_id)?.ok_or_else(|| DomainError::NotFound(format!("form {}", m.form_id)))?;
        if applied.schema_commit != migration.from_commit {
            return Err(DomainError::Conflict(format!("form {} changed since migration {seq} was generated", m.form_id)));
        }
        let new: FormDefinition = textproto::parse(&String::from_utf8_lossy(&org.repo.read_file(Some(&m.to_commit), &format!("forms/{}.textproto", m.form_id))?))?;
        validate(&new).map_err(DomainError::InvalidSchema)?;
        let sql = migration_ddl(&applied.form, &new);
        if sql.join(";\n") != migration.generated_sql {
            return Err(DomainError::Internal(format!("migration {seq}: regenerated SQL differs from the reviewed SQL in {file}; refusing")));
        }
        if migration.data_loss && !allow_data_loss {
            let dropped: Vec<String> = migration.changes.iter().filter_map(|c| match &c.change {
                Some(Change::DropField(f)) => Some(f.clone()),
                _ => None,
            }).collect();
            return Err(DomainError::Refused {
                reason: format!("migration {seq} drops field(s) {} and their data; rerun with --allow-data-loss to proceed", dropped.join(", ")),
                record_ids: vec![],
            });
        }
        precheck(tx, &applied.form, &new)?;

        let acks = policy.evaluate(tx, seq, primary)?;
        if !acks.satisfied {
            return Err(DomainError::MigrationPending { seq, pending: acks.pending.clone() });
        }
        run_ddl(tx, &applied.form, &new)?;
        tx.put_form(&new, &m.to_commit, now_ms())?;
        let now = now_ms();
        tx.conn()
            .execute("UPDATE _migrations SET applied_at = ?1, ack_policy_result = ?2 WHERE seq = ?3", params![now, acks.json(), seq as i64])
            .map_err(kosh_store::StoreError::from)?;
        for node in &acks.acked {
            tx.conn()
                .execute("INSERT OR REPLACE INTO _migration_acks (seq, node_id, acked_at) VALUES (?1, ?2, ?3)", params![seq as i64, node.as_bytes().to_vec(), now])
                .map_err(kosh_store::StoreError::from)?;
        }
        tx.meta_set("schema_head", &m.to_commit)?;
        crate::commit::invalidate_script_cache(tx)?;
        audit(tx, actor, "migration.apply", Some(&m.form_id), None, &format!("{{\"seq\":{seq},\"acks\":{}}}", acks.json()))?;
        Ok(Applied { seq, form_id: m.form_id, acks })
    })
}

pub fn list(org: &Org) -> Result<Vec<MigrationRow>, DomainError> {
    org.store.read(|c| {
        let mut stmt = c.prepare("SELECT seq, form_id, applied_at, from_commit, to_commit, rollback_of FROM _migrations ORDER BY seq").map_err(kosh_store::StoreError::from)?;
        let rows = stmt
            .query_map([], |r| Ok(MigrationRow { seq: r.get::<_, i64>(0)? as u64, form_id: r.get(1)?, applied_at: r.get(2)?, from_commit: r.get(3)?, to_commit: r.get(4)?, rollback_of: r.get(5)? }))
            .map_err(kosh_store::StoreError::from)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| DomainError::from(kosh_store::StoreError::from(e)))
    })
}
