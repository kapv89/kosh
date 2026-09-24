//! The domain operations (build spec 6.6 and Part 7).
//!
//! Every operation is a function over one transaction of the tenant store. The coordinator order
//! is fixed: open (`BEGIN IMMEDIATE`), ACL, BEFORE hooks, write, AFTER hooks, recompute `_hash`,
//! append `_audit`, append the op to `_ops` on a primary, `COMMIT`. Nothing is visible to another
//! connection before commit, and any error rolls back all of it.

pub mod actor;
pub mod agent;
pub mod commit;
pub mod error;
pub mod form;
pub mod hooks;
pub mod migration;
pub mod org;
pub mod record;
pub mod repo;
pub mod scripts;

pub use actor::Actor;
pub use error::{DomainError, FieldError};
pub use org::Org;

use kosh_ids::Uuid7;
use kosh_store::{AuditEntry, Tx};

/// What `ClaimRefused` discloses about the current holder to a non-admin.
///
/// KOSH-OPEN(#11): applied default — the holder's node id, never the user.
pub const CLAIM_REFUSED_DISCLOSES: HolderDisclosure = HolderDisclosure::NodeIdOnly;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HolderDisclosure {
    Nothing,
    NodeIdOnly,
    NodeAndUser,
}

/// What happens to a holder's edits when its upload-back is refused as `Recalled`.
///
/// KOSH-OPEN(#15): applied default — kept locally as a new draft copy with a `_recalled_from`
/// marker, re-uploadable only as a new record. Nothing merges.
pub const RECALLED_EDITS_KEPT_AS_DRAFT: bool = true;

/// The actions the ACL decides on (build spec 10.4). M1 uses the subset records need.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    Read,
    Create,
    Update,
    Delete,
    Transition,
    AdminSchema,
}

/// Step 2 of the coordinator. Users, roles and grants arrive in M4; until then every operation is
/// performed by the fixed development user, who may do everything.
pub(crate) fn authorize(
    _tx: &Tx<'_>,
    _actor: &Actor,
    _action: Action,
    _scope: &str,
) -> Result<(), DomainError> {
    Ok(())
}

pub(crate) fn audit(
    tx: &Tx<'_>,
    actor: &Actor,
    action: &str,
    form_id: Option<&str>,
    record_id: Option<&Uuid7>,
    detail: &str,
) -> Result<(), DomainError> {
    tx.audit(&AuditEntry {
        at: now_ms(),
        user_id: *actor.user_id.as_bytes(),
        node_id: *actor.node_id.as_bytes(),
        agent_id: actor.agent_id.map(|a| *a.as_bytes()),
        action,
        form_id,
        record_id: record_id.map(|r| *r.as_bytes()),
        detail,
        commit_sha: None,
    })?;
    Ok(())
}

pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
// These tests pin the Part 18 defaults, so asserting on constants is the point.
#[allow(clippy::assertions_on_constants)]
mod tests {
    #[test]
    fn defaults() {
        assert_eq!(
            super::CLAIM_REFUSED_DISCLOSES,
            super::HolderDisclosure::NodeIdOnly
        );
        assert!(super::RECALLED_EDITS_KEPT_AS_DRAFT);
    }
}
