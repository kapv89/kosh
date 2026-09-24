//! kosh: the admin and developer CLI.
//!
//! Until M4 it operates on the tenant store in-process, as the fixed development user. From M4 it
//! becomes an RPC client with a device identity.

use std::{path::PathBuf, process::ExitCode};

use clap::{Parser, Subcommand};
use kosh_domain::{
    form, migration, migration::SingleNodePolicy, record, record::Change, repo, scripts, Actor,
    DomainError, Org,
};
use kosh_ids::Uuid7;
use kosh_proto::rpc::v1::{DataState, Op, OrderBy, Predicate, RecordFilter};
use kosh_proto::schema::v1::{FieldType, FormDefinition};
use kosh_schema::values::{to_proto, FieldValue};
use kosh_store::StoredRecord;
use serde_json::{json, Map, Value};

#[derive(Parser)]
#[command(name = "kosh", version, about = "Kosh admin and developer CLI")]
struct Cli {
    /// Directory holding one subdirectory per org.
    #[arg(long, global = true, env = "KOSH_DATA_DIR", default_value = "data")]
    data_dir: PathBuf,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Orgs: one SQLite file and one git repo each.
    #[command(subcommand)]
    Org(OrgCmd),
    /// Form definitions (textproto instances of the metaschema).
    #[command(subcommand)]
    Form(FormCmd),
    /// Records of a form.
    #[command(subcommand)]
    Record(RecordCmd),
    /// Schema migrations for existing forms: generated, reviewed, then applied explicitly.
    #[command(subcommand)]
    Migrate(MigrateCmd),
    /// The org's git repository: history and single-step rollback.
    #[command(subcommand)]
    Repo(RepoCmd),
    /// Org scripts.
    #[command(subcommand)]
    Script(ScriptCmd),
}

#[derive(Subcommand)]
enum ScriptCmd {
    /// Run an org script ad hoc. Its input and output are JSON.
    Run {
        #[arg(long)]
        org: String,
        script_id: String,
        #[arg(long, default_value = "{}")]
        input: String,
    },
}

#[derive(Subcommand)]
enum MigrateCmd {
    /// Generate (and commit) a migration from a changed definition of an existing form.
    Generate {
        #[arg(long)]
        org: String,
        file: PathBuf,
    },
    /// Apply a pending migration.
    Apply {
        #[arg(long)]
        org: String,
        seq: u64,
        /// Permit a migration that drops fields and their data.
        #[arg(long)]
        allow_data_loss: bool,
    },
    /// List migrations, pending and applied.
    List {
        #[arg(long)]
        org: String,
    },
}

#[derive(Subcommand)]
enum RepoCmd {
    /// Commits on main, newest first.
    Log {
        #[arg(long)]
        org: String,
        #[arg(long)]
        path: Option<String>,
        #[arg(long, default_value_t = 50)]
        limit: usize,
    },
    /// Commit one file (a hook, an org script, a wasm module) after validating it.
    Write {
        #[arg(long)]
        org: String,
        /// Path inside the repo, e.g. hooks/validate_gate_out.ts.
        path: String,
        /// Local file to read.
        file: PathBuf,
        #[arg(long, short)]
        message: Option<String>,
    },
    /// Roll git and the applied schema back to a commit, together, or refuse with the reason.
    Rollback {
        #[arg(long)]
        org: String,
        sha: String,
        #[arg(long)]
        allow_data_loss: bool,
    },
}

#[derive(Subcommand)]
enum OrgCmd {
    /// Create an org; this node becomes its primary.
    Create { org_id: String },
}

#[derive(Subcommand)]
enum FormCmd {
    /// Validate and apply a form textproto.
    Apply {
        #[arg(long)]
        org: String,
        file: PathBuf,
    },
    /// Print the applied definition as canonical textproto.
    Dump {
        #[arg(long)]
        org: String,
        form_id: String,
    },
    /// List applied forms.
    List {
        #[arg(long)]
        org: String,
    },
}

#[derive(Subcommand)]
enum RecordCmd {
    Create {
        #[arg(long)]
        org: String,
        #[arg(long)]
        form: String,
        /// field=value, repeatable. Values are literals in the field's type.
        #[arg(long = "set", value_name = "FIELD=VALUE")]
        set: Vec<String>,
        /// field=path: the file's bytes become the value of a BLOB field. Repeatable.
        #[arg(long = "set-file", value_name = "FIELD=PATH")]
        set_file: Vec<String>,
    },
    Get {
        #[arg(long)]
        org: String,
        #[arg(long)]
        form: String,
        id: String,
    },
    List {
        #[arg(long)]
        org: String,
        #[arg(long)]
        form: String,
        /// Business status filter, repeatable.
        #[arg(long)]
        status: Vec<String>,
        /// Data state filter (draft|uploaded|downloaded|discarded), repeatable.
        #[arg(long = "data-state")]
        data_state: Vec<String>,
        /// field=value equality filter, repeatable.
        #[arg(long = "where", value_name = "FIELD=VALUE")]
        where_: Vec<String>,
        #[arg(long)]
        include_discarded: bool,
        #[arg(long)]
        order_by: Option<String>,
        #[arg(long)]
        desc: bool,
        #[arg(long, default_value_t = 100)]
        limit: u32,
        #[arg(long, default_value_t = 0)]
        offset: u64,
    },
    Update {
        #[arg(long)]
        org: String,
        #[arg(long)]
        form: String,
        id: String,
        #[arg(long = "set", value_name = "FIELD=VALUE")]
        set: Vec<String>,
        #[arg(long = "set-file", value_name = "FIELD=PATH")]
        set_file: Vec<String>,
        /// Set a field to null, repeatable.
        #[arg(long)]
        unset: Vec<String>,
        #[arg(long)]
        expected_rev: Option<i64>,
    },
    /// Move a record along a permitted transition of its status graph.
    Transition {
        #[arg(long)]
        org: String,
        #[arg(long)]
        form: String,
        id: String,
        to_status: String,
        #[arg(long)]
        expected_rev: Option<i64>,
    },
    /// Soft-delete a record into the org's trash.
    Discard {
        #[arg(long)]
        org: String,
        #[arg(long)]
        form: String,
        id: String,
    },
}

fn pairs(items: &[String]) -> Result<Vec<(String, String)>, DomainError> {
    items
        .iter()
        .map(|s| {
            s.split_once('=')
                .map(|(k, v)| (k.to_owned(), v.to_owned()))
                .ok_or_else(|| DomainError::invalid(s, "expected FIELD=VALUE"))
        })
        .collect()
}

fn record_id(text: &str) -> Result<Uuid7, DomainError> {
    Uuid7::parse(text)
        .ok_or_else(|| DomainError::invalid("id", format!("{text:?} is not a record id")))
}

fn value_json(v: &FieldValue, ty: FieldType) -> Value {
    match v {
        FieldValue::Null => Value::Null,
        FieldValue::Text(s) if ty == FieldType::Json => {
            serde_json::from_str(s).unwrap_or(Value::String(s.clone()))
        }
        FieldValue::Text(s) => Value::String(s.clone()),
        FieldValue::Integer(i) => json!(i),
        FieldValue::Bool(b) => json!(b),
        FieldValue::Bytes(b) if ty == FieldType::Reference => Uuid7::from_bytes(b).map_or_else(
            || Value::String(hex::encode(b)),
            |u| Value::String(u.to_string()),
        ),
        FieldValue::Bytes(b) => Value::String(hex::encode(b)),
    }
}

fn record_json(form: &FormDefinition, r: &StoredRecord) -> Value {
    let s = &r.sys;
    let mut fields = Map::new();
    for def in &form.fields {
        fields.insert(
            def.field_id.clone(),
            value_json(
                r.field(&def.field_id).unwrap_or(&FieldValue::Null),
                def.field_type(),
            ),
        );
    }
    json!({
        "id": s.id.to_string(),
        "form_id": form.form_id,
        "status": s.status,
        "data_state": s.data_state.as_str(),
        "rev": s.rev,
        "owner_node": s.owner_node.to_string(),
        "origin_node": s.origin_node.to_string(),
        "created_by": s.created_by.to_string(),
        "updated_by": s.updated_by.to_string(),
        "created_at": s.created_at,
        "updated_at": s.updated_at,
        "uploaded_at": s.uploaded_at,
        "discarded_at": s.discarded_at,
        "ttl_expires_at": s.ttl_expires_at,
        "schema_commit": s.schema_commit,
        "hash": hex::encode(s.hash),
        "fields": fields,
    })
}

fn migration_json(g: &migration::Generated) -> Value {
    json!({
        "migration": g.migration.seq,
        "form_id": g.migration.form_id,
        "file": g.path,
        "commit": g.commit,
        "data_loss": g.migration.data_loss,
        "applied": false,
        "generated_sql": g.migration.generated_sql,
    })
}

fn applied_form(org: &Org, form_id: &str) -> Result<FormDefinition, DomainError> {
    Ok(org
        .store
        .form(form_id)?
        .ok_or_else(|| DomainError::NotFound(format!("form {form_id}")))?
        .form)
}

fn print(v: &Value) {
    println!("{}", serde_json::to_string_pretty(v).expect("json"));
}

fn run(cli: Cli) -> Result<(), DomainError> {
    let dev = Actor::dev();
    let data = &cli.data_dir;
    match cli.command {
        Command::Org(OrgCmd::Create { org_id }) => {
            let org = Org::create(data, &org_id, &dev)?;
            print(&json!({
                "org_id": org.id.as_str(),
                "org_hash": org.id.org_hash(),
                "dir": org.dir.display().to_string(),
                "sqlite": org.store.path().display().to_string(),
                "repo": org.repo.path().display().to_string(),
                "head": org.repo.head()?,
            }));
        }
        Command::Form(FormCmd::Apply { org, file }) => {
            let org = Org::open(data, &org)?;
            let text = std::fs::read_to_string(&file)?;
            match form::apply(&org, &dev, &text)? {
                form::Applied::Created {
                    form,
                    table,
                    commit,
                } => print(
                    &json!({ "form_id": form.form_id, "table": table, "fields": form.fields.len(), "commit": commit }),
                ),
                form::Applied::MigrationGenerated(g) => print(&migration_json(&g)),
            }
        }
        Command::Form(FormCmd::Dump { org, form_id }) => {
            let org = Org::open(data, &org)?;
            print!("{}", form::dump(&org, &form_id)?);
        }
        Command::Form(FormCmd::List { org }) => {
            let org = Org::open(data, &org)?;
            let forms: Vec<Value> = form::list(&org)?
                .iter()
                .map(|f| json!({ "form_id": f.form_id, "name": f.name, "module_id": f.module_id }))
                .collect();
            print(&Value::Array(forms));
        }
        Command::Record(cmd) => record_cmd(data, &dev, cmd)?,
        Command::Migrate(MigrateCmd::Generate { org, file }) => {
            let org = Org::open(data, &org)?;
            let g = migration::generate(&org, &dev, &std::fs::read_to_string(&file)?)?;
            print(&migration_json(&g));
        }
        Command::Migrate(MigrateCmd::Apply {
            org,
            seq,
            allow_data_loss,
        }) => {
            let org = Org::open(data, &org)?;
            // Single-node ack policy until worker and replica gating arrives in M7.
            let a = migration::apply(&org, &dev, seq, allow_data_loss, &SingleNodePolicy)?;
            print(&json!({
                "migration": a.seq,
                "form_id": a.form_id,
                "applied": true,
                "ack_policy": a.acks.policy,
                "acked": a.acks.acked.iter().map(|n| n.to_string()).collect::<Vec<_>>(),
            }));
        }
        Command::Migrate(MigrateCmd::List { org }) => {
            let org = Org::open(data, &org)?;
            let rows: Vec<Value> = migration::list(&org)?
                .iter()
                .map(|m| json!({ "seq": m.seq, "form_id": m.form_id, "applied_at": m.applied_at, "from_commit": m.from_commit, "to_commit": m.to_commit, "rollback_of": m.rollback_of }))
                .collect();
            print(&Value::Array(rows));
        }
        Command::Repo(RepoCmd::Log { org, path, limit }) => {
            let org = Org::open(data, &org)?;
            let log: Vec<Value> = repo::log(&org, path.as_deref(), limit)?
                .iter()
                .map(|c| json!({ "sha": c.sha, "author": c.author, "message": c.message, "at_ms": c.at_ms, "paths": c.paths }))
                .collect();
            print(&Value::Array(log));
        }
        Command::Repo(RepoCmd::Write {
            org,
            path,
            file,
            message,
        }) => {
            let org = Org::open(data, &org)?;
            let bytes = std::fs::read(&file)?;
            let sha = repo::write(
                &org,
                &dev,
                &path,
                &bytes,
                message.as_deref().unwrap_or(&format!("write {path}")),
            )?;
            print(&json!({ "path": path, "commit": sha }));
        }
        Command::Script(ScriptCmd::Run {
            org,
            script_id,
            input,
        }) => {
            let org = Org::open(data, &org)?;
            let input: Value = serde_json::from_str(&input)
                .map_err(|e| DomainError::invalid("input", format!("not JSON: {e}")))?;
            let run = scripts::run(&org, &dev, &script_id, &input)?;
            print(
                &json!({ "output": run.output, "log": run.logs, "duration_ms": run.duration_ms as u64 }),
            );
        }
        Command::Repo(RepoCmd::Rollback {
            org,
            sha,
            allow_data_loss,
        }) => {
            let org = Org::open(data, &org)?;
            let r = repo::rollback(&org, &dev, &sha, allow_data_loss)?;
            print(&json!({
                "commit": r.commit,
                "created": r.created,
                "dropped": r.dropped,
                "migrated": r.migrated,
                "abandoned_migrations": r.abandoned_migrations,
            }));
        }
    }
    Ok(())
}

fn record_cmd(data: &std::path::Path, dev: &Actor, cmd: RecordCmd) -> Result<(), DomainError> {
    let set_changes =
        |set: &[String], files: &[String]| -> Result<Vec<(String, Change)>, DomainError> {
            let mut out: Vec<(String, Change)> = pairs(set)?
                .into_iter()
                .map(|(k, v)| (k, Change::Set(FieldValue::Text(v))))
                .collect();
            for (k, path) in pairs(files)? {
                out.push((k, Change::Set(FieldValue::Bytes(std::fs::read(&path)?))));
            }
            Ok(out)
        };
    match cmd {
        RecordCmd::Create {
            org,
            form,
            set,
            set_file,
        } => {
            let org = Org::open(data, &org)?;
            let r = record::create(&org, dev, &form, &set_changes(&set, &set_file)?)?;
            print(&record_json(&applied_form(&org, &form)?, &r));
        }
        RecordCmd::Get { org, form, id } => {
            let org = Org::open(data, &org)?;
            let r = record::get(&org, &form, &record_id(&id)?)?;
            print(&record_json(&applied_form(&org, &form)?, &r));
        }
        RecordCmd::List {
            org,
            form,
            status,
            data_state,
            where_,
            include_discarded,
            order_by,
            desc,
            limit,
            offset,
        } => {
            let org = Org::open(data, &org)?;
            let def = applied_form(&org, &form)?;
            let mut states = Vec::new();
            for s in &data_state {
                let ds = match s.as_str() {
                    "draft" => DataState::Draft,
                    "uploaded" => DataState::Uploaded,
                    "downloaded" => DataState::Downloaded,
                    "discarded" => DataState::Discarded,
                    other => {
                        return Err(DomainError::invalid(
                            "data-state",
                            format!("{other:?} is not a data state"),
                        ))
                    }
                };
                states.push(ds as i32);
            }
            let filter = RecordFilter {
                r#where: pairs(&where_)?
                    .into_iter()
                    .map(|(field, v)| Predicate {
                        field,
                        op: Op::Eq as i32,
                        value: Some(to_proto(&FieldValue::Text(v))),
                        values: vec![],
                    })
                    .collect(),
                status_in: status,
                data_state_in: states,
                order_by: order_by
                    .map(|field| {
                        vec![OrderBy {
                            field,
                            descending: desc,
                        }]
                    })
                    .unwrap_or_default(),
                include_discarded,
            };
            let rows = record::list(&org, &form, &filter, limit, offset)?;
            print(&Value::Array(
                rows.iter().map(|r| record_json(&def, r)).collect(),
            ));
        }
        RecordCmd::Update {
            org,
            form,
            id,
            set,
            set_file,
            unset,
            expected_rev,
        } => {
            let org = Org::open(data, &org)?;
            let mut changes = set_changes(&set, &set_file)?;
            changes.extend(unset.into_iter().map(|k| (k, Change::Unset)));
            let r = record::update(&org, dev, &form, &record_id(&id)?, &changes, expected_rev)?;
            print(&record_json(&applied_form(&org, &form)?, &r));
        }
        RecordCmd::Transition {
            org,
            form,
            id,
            to_status,
            expected_rev,
        } => {
            let org = Org::open(data, &org)?;
            let r =
                record::transition(&org, dev, &form, &record_id(&id)?, &to_status, expected_rev)?;
            print(&record_json(&applied_form(&org, &form)?, &r));
        }
        RecordCmd::Discard { org, form, id } => {
            let org = Org::open(data, &org)?;
            let r = record::discard(&org, dev, &form, &record_id(&id)?)?;
            print(&record_json(&applied_form(&org, &form)?, &r));
        }
    }
    Ok(())
}

fn main() -> ExitCode {
    match run(Cli::parse()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("error: {e}");
            eprintln!("code: {}", e.code().as_str_name());
            ExitCode::from(2)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use clap::CommandFactory;

    #[test]
    fn cli_definition_is_valid() {
        Cli::command().debug_assert();
    }
}
