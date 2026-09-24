//! Making a git commit and a SQLite transaction one unit (build spec 8.2, 8.3: "both happen or
//! neither").
//!
//! The commit is written inside the store's write closure, after the database work that can fail.
//! If the transaction then rolls back — because a later step failed or the COMMIT itself did — the
//! branch is moved back to where it was. The orphaned commit object stays unreachable in the repo;
//! history visible on `main` is never rewritten by a successful operation.

use kosh_store::Tx;

use crate::{Actor, DomainError, Org};

pub struct Committer<'o> {
    org: &'o Org,
}

impl Committer<'_> {
    /// Commits `changes` to `main` and invalidates the script cache in the same transaction, since
    /// any repo change can change what a script path compiles to (M2 exit criteria).
    pub fn commit(
        &self,
        tx: &Tx<'_>,
        actor: &Actor,
        message: &str,
        changes: &[(&str, Option<&[u8]>)],
    ) -> Result<String, DomainError> {
        let sha = self
            .org
            .repo
            .commit_changes(&actor.git_author(), message, changes)?;
        invalidate_script_cache(tx)?;
        Ok(sha)
    }

    /// A new commit on `main` whose tree equals `sha`'s.
    pub fn revert_to(
        &self,
        tx: &Tx<'_>,
        actor: &Actor,
        sha: &str,
        message: &str,
    ) -> Result<String, DomainError> {
        let new = self.org.repo.revert_to(sha, &actor.git_author(), message)?;
        invalidate_script_cache(tx)?;
        Ok(new)
    }
}

pub(crate) fn invalidate_script_cache(tx: &Tx<'_>) -> Result<(), DomainError> {
    tx.conn()
        .execute("DELETE FROM _script_cache", [])
        .map_err(kosh_store::StoreError::from)?;
    Ok(())
}

/// Runs `f` in one store transaction with a `Committer`; if the transaction does not commit, the
/// branch is restored.
pub fn with_commit<T>(
    org: &Org,
    f: impl FnOnce(&Tx<'_>, &Committer<'_>) -> Result<T, DomainError>,
) -> Result<T, DomainError> {
    let before = org.repo.head()?;
    let committer = Committer { org };
    let result = org.store.write(|tx| f(tx, &committer));
    if result.is_err() && org.repo.head()? != before {
        org.repo.reset_main(&before)?;
    }
    result
}
