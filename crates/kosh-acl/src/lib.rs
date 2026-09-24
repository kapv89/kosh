//! Users, roles, permissions, row filters and enrolment tokens (build spec Part 10).
//!
//! KOSH-OPEN(#10): the ACL model in build spec 10.4–10.5 (scopes org/module/form/status, the
//! action list, union-only resolution, per-role row filters) needs Kapil's yes/no before M4.
//!
//! Filled in by M4.

/// Which authoring surfaces a worker node may use.
///
/// KOSH-OPEN(#14): proposed default — workers use screens 10, 11 and 5 (read + local), and 1, 2
/// and 4 read-only; everything else is primary-only and shown disabled with a reason. Stop before
/// M6.
pub fn screen_usable_on_worker(canonical_screen: u8) -> WorkerAccess {
    match canonical_screen {
        10 | 11 => WorkerAccess::Full,
        5 => WorkerAccess::ReadAndLocal,
        1 | 2 | 4 => WorkerAccess::ReadOnly,
        _ => WorkerAccess::PrimaryOnly,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WorkerAccess {
    Full,
    ReadAndLocal,
    ReadOnly,
    PrimaryOnly,
}

/// What the self-service pre-auth flow (new username, new private key) creates on a device.
///
/// KOSH-OPEN(#19): proposed — it creates the identity of a device that will host a primary, and
/// QR enrolment is how a worker joins an existing org. Stop before M5.
pub const SELF_SERVICE_FLOW_CREATES: SelfService = SelfService::PrimaryHostIdentity;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SelfService {
    PrimaryHostIdentity,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn worker_defaults_match_the_register() {
        assert_eq!(screen_usable_on_worker(10), WorkerAccess::Full);
        assert_eq!(screen_usable_on_worker(5), WorkerAccess::ReadAndLocal);
        assert_eq!(screen_usable_on_worker(7), WorkerAccess::PrimaryOnly);
    }
}
