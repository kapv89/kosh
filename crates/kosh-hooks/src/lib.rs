//! Hooks and org scripts in Boa, with the capability-limited host bridge (build spec Part 9).
//!
pub mod compile;
pub mod runtime;
pub mod value;

/// Whether `kosh.db.mutate` calls made by a hook fire the target form's own hooks.
///
/// KOSH-OPEN(#4): cascading hook execution is undecided. Applied default: no cascade — a
/// hook-triggered mutation is not an event.
pub const MUTATE_FIRES_HOOKS: bool = false;

/// Whether Boa bytecode is cached across invocations.
///
/// KOSH-OPEN(#5): applied default is off; only compiled JS source is cached, in `_script_cache`.
pub const CACHE_BYTECODE: bool = false;

#[cfg(test)]
// These tests pin the Part 18 defaults, so asserting on constants is the point.
#[allow(clippy::assertions_on_constants)]
mod tests {
    #[test]
    fn defaults_are_conservative() {
        assert!(!super::MUTATE_FIRES_HOOKS);
        assert!(!super::CACHE_BYTECODE);
    }
}
