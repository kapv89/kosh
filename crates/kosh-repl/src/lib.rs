//! Replication: op log, streaming, ACKs, replica apply and failover (build spec Part 13).
//!
//! KOSH-OPEN(#9): how workers verify a new primary after failover when the old primary is gone.
//! Proposed: a promotion certificate signed by the promoted replica, with admin re-enrolment as
//! the fallback. Stop before M8.
//!
//! Filled in by M8.

#[cfg(test)]
mod tests {
    #[test]
    fn crate_links() {}
}
