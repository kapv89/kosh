//! The tenant repo as users see it: history, and single-step rollback (build spec 8.3).

use std::collections::BTreeSet;

use kosh_git::CommitInfo;
use kosh_proto::{schema::v1::FormDefinition, textproto};
use kosh_schema::{
    ddl::{self, q, table_name},
    diff::type_changes,
    validate,
};
use rusqlite::params;

use crate::{audit, commit::with_commit, migration, now_ms, Actor, DomainError, Org};

pub fn log(org: &Org, path: Option<&str>, limit: usize) -> Result<Vec<CommitInfo>, DomainError> {
    Ok(org.repo.log(path, limit)?)
}

/// What a rollback did.
#[derive(Debug, Clone, Default)]
pub struct RolledBack {
    pub commit: String,
    pub created: Vec<String>,
    pub dropped: Vec<String>,
    pub migrated: Vec<String>,
    pub abandoned_migrations: Vec<u64>,
}

fn forms_at(org: &Org, sha: &str) -> Result<Vec<FormDefinition>, DomainError> {
    let mut out = Vec::new();
    for name in org.repo.list_dir(Some(sha), "forms")? {
        if !name.ends_with(".textproto") {
            continue;
        }
        let text =
            String::from_utf8_lossy(&org.repo.read_file(Some(sha), &format!("forms/{name}"))?)
                .into_owned();
        let form: FormDefinition = textproto::parse(&text)?;
        validate(&form).map_err(DomainError::InvalidSchema)?;
        out.push(form);
    }
    Ok(out)
}

/// Single-step rollback to `sha`: brings the applied schema to what `sha` defines and makes a new
/// commit on `main` whose tree is `sha`'s. Both happen or neither. Refused, with the reason, when
/// the schema change would destroy data (unless `allow_data_loss`) or the data does not permit it.
/// Works offline: nothing here needs another node.
///
/// Pending migrations are abandoned: they were generated against a definition the rollback
/// replaces.
pub fn rollback(
    org: &Org,
    actor: &Actor,
    sha: &str,
    allow_data_loss: bool,
) -> Result<RolledBack, DomainError> {
    if !org.repo.has_commit(sha) {
        return Err(DomainError::NotFound(format!("commit {sha}")));
    }
    let target = forms_at(org, sha)?;
    let current: Vec<FormDefinition> = org.store.forms()?.into_iter().map(|a| a.form).collect();

    with_commit(org, |tx, c| {
        let mut out = RolledBack::default();
        let ids: BTreeSet<String> = current
            .iter()
            .chain(target.iter())
            .map(|f| f.form_id.clone())
            .collect();
        let mut plan: Vec<(Option<&FormDefinition>, Option<&FormDefinition>)> = Vec::new();
        for id in &ids {
            let now = current.iter().find(|f| &f.form_id == id);
            let then = target.iter().find(|f| &f.form_id == id);
            if now != then {
                plan.push((now, then));
            }
        }

        let old_commits: std::collections::BTreeMap<String, String> = org
            .store
            .forms()?
            .into_iter()
            .map(|a| (a.form.form_id.clone(), a.schema_commit))
            .collect();

        // Check everything before changing anything.
        for (now, then) in &plan {
            match (now, then) {
                (Some(now), None) => {
                    let n: i64 = tx
                        .conn()
                        .query_row(
                            &format!("SELECT count(*) FROM {}", q(&table_name(&now.form_id))),
                            [],
                            |r| r.get(0),
                        )
                        .map_err(kosh_store::StoreError::from)?;
                    if n > 0 && !allow_data_loss {
                        return Err(DomainError::Refused {
                            reason: format!("form {} does not exist at {sha} and holds {n} record(s); rerun with --allow-data-loss to drop it", now.form_id),
                            record_ids: vec![],
                        });
                    }
                }
                (Some(now), Some(then)) => {
                    if !type_changes(now, then).is_empty() {
                        return Err(DomainError::Refused {
                            reason: format!(
                                "form {}: rollback would change a field's type",
                                now.form_id
                            ),
                            record_ids: vec![],
                        });
                    }
                    // A dropped column that holds no values loses nothing, so it needs no flag.
                    let t = q(&table_name(&now.form_id));
                    for f in now
                        .fields
                        .iter()
                        .filter(|f| !then.fields.iter().any(|g| g.field_id == f.field_id))
                    {
                        let n: i64 = tx
                            .conn()
                            .query_row(
                                &format!(
                                    "SELECT count(*) FROM {t} WHERE {} IS NOT NULL",
                                    q(&f.field_id)
                                ),
                                [],
                                |r| r.get(0),
                            )
                            .map_err(kosh_store::StoreError::from)?;
                        if n > 0 && !allow_data_loss {
                            return Err(DomainError::Refused {
                                reason: format!("form {}: rollback drops field {:?}, which holds values in {n} record(s); rerun with --allow-data-loss", now.form_id, f.field_id),
                                record_ids: vec![],
                            });
                        }
                    }
                    migration::precheck(tx, now, then)?;
                }
                _ => {}
            }
        }

        for (now, then) in &plan {
            match (now, then) {
                (Some(now), None) => {
                    tx.exec_ddl(&[format!("DROP TABLE {}", q(&table_name(&now.form_id)))])?;
                    tx.conn()
                        .execute("DELETE FROM _forms WHERE form_id = ?1", [&now.form_id])
                        .map_err(kosh_store::StoreError::from)?;
                    out.dropped.push(now.form_id.clone());
                }
                (None, Some(then)) => {
                    tx.exec_ddl(&ddl::create_table(then))?;
                    out.created.push(then.form_id.clone());
                }
                (Some(now), Some(then)) => {
                    migration::run_ddl(tx, now, then)?;
                    out.migrated.push(then.form_id.clone());
                }
                (None, None) => {}
            }
        }

        let mut stmt = tx
            .conn()
            .prepare("SELECT seq FROM _migrations WHERE applied_at IS NULL")
            .map_err(kosh_store::StoreError::from)?;
        out.abandoned_migrations = stmt
            .query_map([], |r| r.get::<_, i64>(0))
            .map_err(kosh_store::StoreError::from)?
            .filter_map(Result::ok)
            .map(|s| s as u64)
            .collect();
        drop(stmt);
        tx.conn()
            .execute("DELETE FROM _migrations WHERE applied_at IS NULL", [])
            .map_err(kosh_store::StoreError::from)?;

        let short = &sha[..sha.len().min(12)];
        let commit = c.revert_to(tx, actor, sha, &format!("rollback to {short}"))?;
        let now_ts = now_ms();
        for (now, then) in &plan {
            if let Some(then) = then {
                tx.put_form(then, &commit, now_ts)?;
            }
            let form_id = then
                .map(|f| f.form_id.clone())
                .or_else(|| now.map(|f| f.form_id.clone()))
                .unwrap_or_default();
            let from = old_commits.get(&form_id).cloned().unwrap_or_default();
            let seq: i64 = tx
                .conn()
                .query_row(
                    "SELECT coalesce(max(seq), 0) + 1 FROM _migrations",
                    [],
                    |r| r.get(0),
                )
                .map_err(kosh_store::StoreError::from)?;
            tx.conn()
                .execute(
                    "INSERT INTO _migrations (seq, form_id, applied_at, from_commit, to_commit, rollback_of) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![seq, form_id, now_ts, from, commit, sha],
                )
                .map_err(kosh_store::StoreError::from)?;
        }
        tx.meta_set("schema_head", &commit)?;
        audit(
            tx,
            actor,
            "repo.rollback",
            None,
            None,
            &format!("{{\"to\":\"{sha}\",\"commit\":\"{commit}\"}}"),
        )?;
        out.commit = commit;
        Ok(out)
    })
}

/// Commits one file to `main` after validating it by where it goes (build spec 8.2: `main` always
/// compiles and validates). Forms, migrations and node config have their own flows and are
/// refused here.
pub fn write(
    org: &Org,
    actor: &Actor,
    path: &str,
    content: &[u8],
    message: &str,
) -> Result<String, DomainError> {
    let bad = path.is_empty()
        || path.starts_with('/')
        || path
            .split('/')
            .any(|seg| seg.is_empty() || seg == "." || seg == "..");
    if bad {
        return Err(DomainError::invalid(
            "path",
            format!("{path:?} is not a repo path"),
        ));
    }
    if path.starts_with("forms/") || path.starts_with("migrations/") || path == "kosh.textproto" {
        return Err(DomainError::invalid(
            "path",
            format!("{path} is written by `form apply`, `migrate` or node config, not directly"),
        ));
    }
    let is_ts = path.ends_with(".ts");
    if is_ts && (path.starts_with("hooks/") || path.starts_with("scripts/")) {
        kosh_hooks::compile::compile(path, &String::from_utf8_lossy(content)).map_err(|d| {
            DomainError::CompileFailed {
                path: path.to_owned(),
                diagnostics: d,
            }
        })?;
    } else if path.starts_with("scripts/") && path.ends_with(".textproto") {
        let def: kosh_proto::schema::v1::OrgScriptDefinition =
            textproto::parse(&String::from_utf8_lossy(content))?;
        kosh_ids::validate_module_id(&def.script_id)
            .map_err(|e| DomainError::invalid("script_id", e.to_string()))?;
        if path != format!("scripts/{}.textproto", def.script_id) {
            return Err(DomainError::invalid(
                "path",
                format!(
                    "script {} must live at scripts/{}.textproto",
                    def.script_id, def.script_id
                ),
            ));
        }
        if !org.repo.file_exists(None, &def.script_path) {
            return Err(DomainError::NotFound(format!(
                "script source {}; commit it first",
                def.script_path
            )));
        }
    } else if path.starts_with("wasm/") && !path.ends_with(".wasm") {
        return Err(DomainError::invalid(
            "path",
            "wasm/ holds .wasm modules only",
        ));
    }
    with_commit(org, |tx, c| {
        let sha = c.commit(tx, actor, message, &[(path, Some(content))])?;
        audit(
            tx,
            actor,
            "repo.write",
            None,
            None,
            &format!("{{\"path\":{path:?},\"commit\":\"{sha}\"}}"),
        )?;
        Ok(sha)
    })
}
