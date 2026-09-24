//! The domain operations: records, transitions, leases, claims (build spec Parts 6.6 and 7).
//!
//! Filled in by M1 onwards.

pub mod agent;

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
