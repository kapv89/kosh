//! Metaschema validation, textproto to SQL DDL diff, migration files (build spec Parts 5 and 8).
//!
//! Filled in by M1 and M2.

/// Migration ack-gating defaults (build spec 7.7).
///
/// KOSH-OPEN(#16): 100 % of active workers seen within 7 days, plus all replicas. Proposed, not
/// confirmed.
pub mod migration_defaults {
    pub const QUORUM_FRACTION: f64 = 1.0;
    pub const EVICTION_WINDOW_SECONDS: u32 = 7 * 24 * 60 * 60;
}

#[cfg(test)]
mod tests {
    #[test]
    fn defaults_are_the_spec_values() {
        assert_eq!(super::migration_defaults::QUORUM_FRACTION, 1.0);
        assert_eq!(super::migration_defaults::EVICTION_WINDOW_SECONDS, 604_800);
    }
}
