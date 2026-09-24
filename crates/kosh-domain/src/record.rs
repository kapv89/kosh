//! Record operations on one node (build spec 6.6, 7.1). Every operation runs as one transaction
//! through the coordinator order: ACL, BEFORE hooks, write, AFTER hooks, `_hash`, `_audit`,
//! op log, commit. Hooks arrive in M3 and the op log in M8; their places are marked.

use kosh_ids::Uuid7;
use kosh_proto::rpc::v1::RecordFilter;
use kosh_proto::schema::v1::{FieldType, FormDefinition, HookEvent, StatusNode};
use kosh_schema::values::{check_value, parse_literal, FieldValue};
use kosh_store::{
    records::{self, unique_conflict},
    DataStateName, StoredRecord, SystemColumns, Tx,
};

use crate::{
    audit, authorize,
    hooks::{fire, Firing},
    now_ms, Action, Actor, DomainError, FieldError, Org,
};

/// A requested change to one field.
#[derive(Debug, Clone)]
pub enum Change {
    Set(FieldValue),
    Unset,
}

fn load_form(tx: &Tx<'_>, form_id: &str) -> Result<(FormDefinition, String), DomainError> {
    let applied = tx
        .form(form_id)?
        .ok_or_else(|| DomainError::NotFound(format!("form {form_id}")))?;
    Ok((applied.form, applied.schema_commit))
}

fn status_node<'f>(form: &'f FormDefinition, id: &str) -> Option<&'f StatusNode> {
    form.status_graph
        .as_ref()?
        .statuses
        .iter()
        .find(|s| s.status_id == id)
}

fn is_missing(v: &FieldValue) -> bool {
    match v {
        FieldValue::Null => true,
        FieldValue::Text(s) => s.is_empty(),
        _ => false,
    }
}

/// Applies `changes` over `base`, type-checking each value. Unknown fields are errors.
fn merge(
    form: &FormDefinition,
    base: &mut [(String, FieldValue)],
    changes: &[(String, Change)],
    errors: &mut Vec<FieldError>,
) {
    for (field_id, change) in changes {
        let Some(def) = form.fields.iter().find(|f| &f.field_id == field_id) else {
            errors.push(FieldError {
                field_id: field_id.clone(),
                reason: format!("form {} has no such field", form.form_id),
            });
            continue;
        };
        let value = match change {
            Change::Unset => FieldValue::Null,
            Change::Set(v) => match check_value(def, v) {
                Ok(v) => v,
                Err(reason) => {
                    errors.push(FieldError {
                        field_id: field_id.clone(),
                        reason,
                    });
                    continue;
                }
            },
        };
        if let Some(slot) = base.iter_mut().find(|(k, _)| k == field_id) {
            slot.1 = value;
        }
    }
}

/// Field-level validation from the metaschema: required, pattern, and uniqueness against rows
/// that count for it. Uniqueness is only checked for rows in the states the unique index covers;
/// a draft cannot be checked against another node's drafts.
fn validate_fields(
    tx: &Tx<'_>,
    form: &FormDefinition,
    r: &StoredRecord,
    errors: &mut Vec<FieldError>,
) -> Result<(), DomainError> {
    for def in &form.fields {
        let v = r.field(&def.field_id).unwrap_or(&FieldValue::Null);
        if def.is_required && is_missing(v) {
            errors.push(FieldError {
                field_id: def.field_id.clone(),
                reason: "is required".into(),
            });
            continue;
        }
        if v.is_null() {
            continue;
        }
        if !def.validation_regex.is_empty() {
            let re = regex::Regex::new(&def.validation_regex)
                .map_err(|e| DomainError::Internal(format!("applied form has a bad regex: {e}")))?;
            let s = v.string_form().unwrap_or_default();
            if !re.is_match(&s) {
                errors.push(FieldError {
                    field_id: def.field_id.clone(),
                    reason: format!("{s:?} does not match {}", def.validation_regex),
                });
            }
        }
        if def.is_unique
            && matches!(
                r.sys.data_state,
                DataStateName::Uploaded | DataStateName::Downloaded
            )
            && unique_conflict(tx.conn(), &form.form_id, &def.field_id, v, &r.sys.id)?
        {
            errors.push(FieldError {
                field_id: def.field_id.clone(),
                reason: "must be unique; another record already has this value".into(),
            });
        }
    }
    Ok(())
}

fn required_for_status(
    form: &FormDefinition,
    status: &str,
    r: &StoredRecord,
    errors: &mut Vec<FieldError>,
) {
    if let Some(node) = status_node(form, status) {
        for f in &node.required_fields {
            if r.field(f).is_none_or(is_missing) {
                errors.push(FieldError {
                    field_id: f.clone(),
                    reason: format!("is required to enter status {status:?}"),
                });
            }
        }
    }
}

fn finish(errors: Vec<FieldError>) -> Result<(), DomainError> {
    if errors.is_empty() {
        Ok(())
    } else {
        Err(DomainError::InvalidInput(errors))
    }
}

/// Whether an operation fires its form's hooks. Writes staged by a hook through `kosh.db.mutate`
/// do not (open decision #4: no cascade).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Hooks {
    Fire,
    Skip,
}

/// Creates a record. On the primary it is `uploaded` from the start and owned by the primary; on a
/// worker it would be a local `draft` (M7). New records enter the graph's initial status.
pub fn create(
    org: &Org,
    actor: &Actor,
    form_id: &str,
    values: &[(String, Change)],
) -> Result<StoredRecord, DomainError> {
    org.store
        .write(|tx| create_in(tx, org, actor, form_id, values, Hooks::Fire))
}

/// `create` inside an existing transaction.
pub fn create_in(
    tx: &Tx<'_>,
    org: &Org,
    actor: &Actor,
    form_id: &str,
    values: &[(String, Change)],
    hooks: Hooks,
) -> Result<StoredRecord, DomainError> {
    let primary = org.primary_node()?;
    let (form, schema_commit) = load_form(tx, form_id)?;
    authorize(tx, actor, Action::Create, form_id)?;
    let initial = form
        .status_graph
        .as_ref()
        .map(|g| g.initial_status_id.clone())
        .unwrap_or_default();

    let mut errors = Vec::new();
    let mut fields: Vec<(String, FieldValue)> = form
        .fields
        .iter()
        .map(|f| {
            let v = if f.default_value.is_empty() {
                FieldValue::Null
            } else {
                parse_literal(f, &f.default_value).unwrap_or(FieldValue::Null)
            };
            (f.field_id.clone(), v)
        })
        .collect();
    merge(&form, &mut fields, values, &mut errors);

    let now = now_ms();
    let mut r = StoredRecord {
        sys: SystemColumns {
            id: Uuid7::new(),
            status: initial.clone(),
            data_state: DataStateName::Uploaded,
            owner_node: primary,
            lease_id: None,
            origin_node: actor.node_id,
            created_by: actor.user_id,
            updated_by: actor.user_id,
            created_at: now,
            updated_at: now,
            uploaded_at: Some(now),
            discarded_at: None,
            ttl_expires_at: None,
            rev: 1,
            schema_commit,
            hash: [0; 32],
        },
        fields,
    };
    validate_fields(tx, &form, &r, &mut errors)?;
    required_for_status(&form, &initial, &r, &mut errors);
    finish(errors)?;
    r.sys.hash = r.compute_hash();
    if hooks == Hooks::Fire {
        fire(
            tx,
            org,
            actor,
            &form,
            Firing {
                event: HookEvent::BeforeRecordCreate,
                record: &r,
                previous: None,
                from_status: None,
                to_status: Some(&initial),
            },
        )?;
    }
    records::insert(tx.conn(), &form, &r)?;
    if hooks == Hooks::Fire {
        fire(
            tx,
            org,
            actor,
            &form,
            Firing {
                event: HookEvent::OnRecordCommit,
                record: &r,
                previous: None,
                from_status: None,
                to_status: Some(&initial),
            },
        )?;
    }
    audit(
        tx,
        actor,
        "record.create",
        Some(form_id),
        Some(&r.sys.id),
        "{}",
    )?;
    // The mutating op is appended to _ops here on a primary (M8).
    reload(tx, &form, &r.sys.id)
}

/// The row as committed so far in this transaction, since an after-hook may have changed it.
fn reload(tx: &Tx<'_>, form: &FormDefinition, id: &Uuid7) -> Result<StoredRecord, DomainError> {
    load_record(tx, form, id)
}

fn load_record(
    tx: &Tx<'_>,
    form: &FormDefinition,
    id: &Uuid7,
) -> Result<StoredRecord, DomainError> {
    records::get(tx.conn(), form, id)?
        .ok_or_else(|| DomainError::NotFound(format!("record {id} in form {}", form.form_id)))
}

fn check_rev(r: &StoredRecord, expected_rev: Option<i64>) -> Result<(), DomainError> {
    match expected_rev {
        Some(rev) if rev != r.sys.rev => Err(DomainError::Conflict(format!(
            "record {} is at rev {}, not {rev}",
            r.sys.id, r.sys.rev
        ))),
        _ => Ok(()),
    }
}

/// Whether this node may write the record now. On the primary, an uploaded record is directly
/// writable; a discarded one is read-only; a downloaded one belongs to its holder.
fn check_writable(r: &StoredRecord) -> Result<(), DomainError> {
    match r.sys.data_state {
        DataStateName::Uploaded | DataStateName::Draft => Ok(()),
        DataStateName::Discarded => Err(DomainError::Conflict(format!(
            "record {} is discarded and read-only",
            r.sys.id
        ))),
        DataStateName::Downloaded => Err(DomainError::Conflict(format!(
            "record {} is held by node {} and read-only here",
            r.sys.id, r.sys.owner_node
        ))),
    }
}

pub fn get(org: &Org, form_id: &str, id: &Uuid7) -> Result<StoredRecord, DomainError> {
    let applied = org
        .store
        .form(form_id)?
        .ok_or_else(|| DomainError::NotFound(format!("form {form_id}")))?;
    org.store
        .read(|c| records::get(c, &applied.form, id).map_err(DomainError::from))?
        .ok_or_else(|| DomainError::NotFound(format!("record {id} in form {form_id}")))
}

pub fn list(
    org: &Org,
    form_id: &str,
    filter: &RecordFilter,
    limit: u32,
    offset: u64,
) -> Result<Vec<StoredRecord>, DomainError> {
    let applied = org
        .store
        .form(form_id)?
        .ok_or_else(|| DomainError::NotFound(format!("form {form_id}")))?;
    org.store
        .read(|c| records::list(c, &applied.form, filter, limit, offset).map_err(DomainError::from))
}

/// Updates field values. Business status is not a field and cannot be changed here; that is
/// `transition`.
pub fn update(
    org: &Org,
    actor: &Actor,
    form_id: &str,
    id: &Uuid7,
    changes: &[(String, Change)],
    expected_rev: Option<i64>,
) -> Result<StoredRecord, DomainError> {
    org.store.write(|tx| {
        update_in(
            tx,
            org,
            actor,
            form_id,
            id,
            changes,
            expected_rev,
            Hooks::Fire,
        )
    })
}

/// `update` inside an existing transaction.
#[allow(clippy::too_many_arguments)]
pub fn update_in(
    tx: &Tx<'_>,
    org: &Org,
    actor: &Actor,
    form_id: &str,
    id: &Uuid7,
    changes: &[(String, Change)],
    expected_rev: Option<i64>,
    hooks: Hooks,
) -> Result<StoredRecord, DomainError> {
    let (form, schema_commit) = load_form(tx, form_id)?;
    authorize(tx, actor, Action::Update, form_id)?;
    let before = load_record(tx, &form, id)?;
    check_rev(&before, expected_rev)?;
    check_writable(&before)?;

    let mut errors = Vec::new();
    let mut r = before.clone();
    merge(&form, &mut r.fields, changes, &mut errors);
    if before.sys.uploaded_at.is_some() {
        for def in form.fields.iter().filter(|f| f.is_immutable) {
            if r.field(&def.field_id) != before.field(&def.field_id) {
                errors.push(FieldError {
                    field_id: def.field_id.clone(),
                    reason: "is immutable after first upload".into(),
                });
            }
        }
    }
    validate_fields(tx, &form, &r, &mut errors)?;
    required_for_status(&form, &r.sys.status, &r, &mut errors);
    finish(errors)?;
    let now = now_ms();
    r.sys.rev += 1;
    r.sys.updated_at = now;
    r.sys.updated_by = actor.user_id;
    r.sys.schema_commit = schema_commit;
    r.sys.hash = r.compute_hash();
    if hooks == Hooks::Fire {
        fire(
            tx,
            org,
            actor,
            &form,
            Firing {
                event: HookEvent::BeforeRecordUpdate,
                record: &r,
                previous: Some(&before),
                from_status: None,
                to_status: None,
            },
        )?;
    }
    records::update(tx.conn(), &form, &r)?;
    if hooks == Hooks::Fire {
        fire(
            tx,
            org,
            actor,
            &form,
            Firing {
                event: HookEvent::OnRecordCommit,
                record: &r,
                previous: Some(&before),
                from_status: None,
                to_status: None,
            },
        )?;
    }
    audit(tx, actor, "record.update", Some(form_id), Some(id), "{}")?;
    reload(tx, &form, id)
}

/// Moves a record along one permitted transition of its form's status graph. Transitions not in
/// the graph are impossible: the row is untouched and the error names what is permitted.
/// `BEFORE_STATUS_CHANGE` hooks can veto with a message; the whole transition rolls back.
pub fn transition(
    org: &Org,
    actor: &Actor,
    form_id: &str,
    id: &Uuid7,
    to_status: &str,
    expected_rev: Option<i64>,
) -> Result<StoredRecord, DomainError> {
    org.store.write(|tx| {
        let (form, schema_commit) = load_form(tx, form_id)?;
        authorize(
            tx,
            actor,
            Action::Transition,
            &format!("{form_id}/status:{to_status}"),
        )?;
        let before = load_record(tx, &form, id)?;
        check_rev(&before, expected_rev)?;
        check_writable(&before)?;

        let permitted = status_node(&form, &before.sys.status)
            .map(|s| s.permitted_transitions.clone())
            .unwrap_or_default();
        if !permitted.iter().any(|p| p == to_status) {
            return Err(DomainError::TransitionNotPermitted {
                from: before.sys.status.clone(),
                to: to_status.to_owned(),
                permitted,
            });
        }
        let mut errors = Vec::new();
        required_for_status(&form, to_status, &before, &mut errors);
        finish(errors)?;
        let mut r = before.clone();
        let now = now_ms();
        r.sys.status = to_status.to_owned();
        r.sys.rev += 1;
        r.sys.updated_at = now;
        r.sys.updated_by = actor.user_id;
        r.sys.schema_commit = schema_commit;
        r.sys.hash = r.compute_hash();
        let from = before.sys.status.clone();
        let firing = |event| Firing {
            event,
            record: &r,
            previous: Some(&before),
            from_status: Some(&from),
            to_status: Some(to_status),
        };
        fire(tx, org, actor, &form, firing(HookEvent::BeforeStatusChange))?;
        records::update(tx.conn(), &form, &r)?;
        fire(tx, org, actor, &form, firing(HookEvent::AfterStatusChange))?;
        fire(tx, org, actor, &form, firing(HookEvent::OnRecordCommit))?;
        audit(
            tx,
            actor,
            "record.transition",
            Some(form_id),
            Some(id),
            &format!("{{\"from\":{from:?},\"to\":{to_status:?}}}"),
        )?;
        reload(tx, &form, id)
    })
}

/// Soft-deletes a record: `discarded`, stamped with the org's trash TTL, and indexed in `_trash`.
/// Its business status is untouched.
pub fn discard(
    org: &Org,
    actor: &Actor,
    form_id: &str,
    id: &Uuid7,
) -> Result<StoredRecord, DomainError> {
    let ttl = org.trash_ttl_ms();
    org.store.write(|tx| {
        let (form, _) = load_form(tx, form_id)?;
        authorize(tx, actor, Action::Delete, form_id)?;
        let before = load_record(tx, &form, id)?;
        check_writable(&before)?;
        let mut r = before.clone();
        let now = now_ms();
        r.sys.data_state = DataStateName::Discarded;
        r.sys.discarded_at = Some(now);
        r.sys.ttl_expires_at = Some(now + ttl);
        r.sys.rev += 1;
        r.sys.updated_at = now;
        r.sys.updated_by = actor.user_id;
        r.sys.hash = r.compute_hash();
        fire(tx, org, actor, &form, Firing { event: HookEvent::BeforeDiscard, record: &r, previous: Some(&before), from_status: None, to_status: None })?;
        records::update(tx.conn(), &form, &r)?;
        tx.conn()
            .execute("INSERT INTO _trash (form_id, record_id, discarded_at, ttl_expires_at) VALUES (?1, ?2, ?3, ?4)", rusqlite_params(form_id, id, now, now + ttl))
            .map_err(kosh_store::StoreError::from)?;
        fire(tx, org, actor, &form, Firing { event: HookEvent::OnRecordCommit, record: &r, previous: Some(&before), from_status: None, to_status: None })?;
        audit(tx, actor, "record.discard", Some(form_id), Some(id), "{}")?;
        reload(tx, &form, id)
    })
}

fn rusqlite_params<'a>(
    form_id: &'a str,
    id: &'a Uuid7,
    at: i64,
    ttl: i64,
) -> impl rusqlite::Params + 'a {
    (form_id, id.as_bytes().as_slice(), at, ttl)
}

/// True for the field types whose values are opaque bytes in the CLI's output.
pub fn is_bytes_type(ty: FieldType) -> bool {
    matches!(
        ty,
        FieldType::Blob | FieldType::Signature | FieldType::Reference
    )
}
