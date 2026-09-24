//! git2 wrapper for tenant repositories (build spec Part 8). There is no git binary on the host.
//!
//! Filled in by M1 and M2.

/// The object format of tenant repositories.
///
/// KOSH-OPEN(#8): the master spec says SHA-256 commits; libgit2's SHA-256 support is experimental.
/// Applied default: SHA-1.
pub const OBJECT_FORMAT: ObjectFormat = ObjectFormat::Sha1;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ObjectFormat {
    Sha1,
    Sha256,
}

#[cfg(test)]
mod tests {
    #[test]
    fn default_object_format_is_sha1() {
        assert_eq!(super::OBJECT_FORMAT, super::ObjectFormat::Sha1);
    }
}
