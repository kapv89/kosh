//! Per-tenant SQLite store (build spec Part 6).
//!
//! One org = one SQLite file = one git repo (non-negotiable #1). Filled in by M1.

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_at_rest_is_filesystem_level() {
        assert_eq!(AT_REST_ENCRYPTION, AtRest::FilesystemLevel);
    }
}
