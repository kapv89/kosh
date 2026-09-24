//! Applying and reading form definitions (build spec Parts 5, 6.3, 8).
//!
//! Every `apply` is a commit on `main` authored by the acting user. A new form is committed and
//! its table created in the same unit of work. A changed definition of an existing form is not
//! applied: it becomes a migration, generated and committed, applied later by an explicit step.

use kosh_proto::{schema::v1::FormDefinition, textproto};
use kosh_schema::{ddl, validate, validate_against_repo};

use crate::{audit, commit::with_commit, migration, now_ms, Actor, DomainError, Org};

/// The result of `apply`.
#[derive(Debug)]
pub enum Applied {
    /// A new form: committed, table created, live.
    Created {
        form: FormDefinition,
        table: String,
        commit: String,
    },
    /// An existing form: a migration was generated and committed; nothing is applied yet.
    MigrationGenerated(migration::Generated),
}

pub fn apply(org: &Org, actor: &Actor, text: &str) -> Result<Applied, DomainError> {
    let form: FormDefinition = textproto::parse(text)?;
    validate(&form).map_err(DomainError::InvalidSchema)?;
    if org.store.form(&form.form_id)?.is_some() {
        return migration::generate(org, actor, text).map(Applied::MigrationGenerated);
    }
    with_commit(org, |tx, c| {
        if tx.form(&form.form_id)?.is_some() {
            return Err(DomainError::MigrationRequired(form.form_id.clone()));
        }
        validate_against_repo(
            &form,
            |other| tx.form(other).ok().flatten().is_some(),
            |path| org.repo.file_exists(None, path),
        )
        .map_err(DomainError::InvalidSchema)?;
        crate::hooks::check_bindings(org, &form)?;
        tx.exec_ddl(&ddl::create_table(&form))?;
        let path = format!("forms/{}.textproto", form.form_id);
        let sha = c.commit(
            tx,
            actor,
            &format!("form {}: create", form.form_id),
            &[(&path, Some(text.as_bytes()))],
        )?;
        tx.put_form(&form, &sha, now_ms())?;
        tx.meta_set("schema_head", &sha)?;
        audit(
            tx,
            actor,
            "form.apply",
            Some(&form.form_id),
            None,
            &format!(
                "{{\"table\":\"{}\",\"commit\":\"{sha}\"}}",
                ddl::table_name(&form.form_id)
            ),
        )?;
        Ok(Applied::Created {
            table: ddl::table_name(&form.form_id),
            form: form.clone(),
            commit: sha,
        })
    })
}

/// The applied definition, as canonical textproto.
pub fn dump(org: &Org, form_id: &str) -> Result<String, DomainError> {
    let applied = org
        .store
        .form(form_id)?
        .ok_or_else(|| DomainError::NotFound(format!("form {form_id}")))?;
    Ok(textproto::print(&applied.form))
}

pub fn list(org: &Org) -> Result<Vec<FormDefinition>, DomainError> {
    Ok(org.store.forms()?.into_iter().map(|a| a.form).collect())
}
