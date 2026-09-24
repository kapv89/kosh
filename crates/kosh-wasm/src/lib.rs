//! wasmtime runtime with fuel metering and no network or filesystem (build spec 9.6).
//!
//! Filled in by M3.

/// Default fuel per call (org-configurable).
pub const DEFAULT_FUEL: u64 = 1_000_000_000;

#[cfg(test)]
mod tests {
    #[test]
    fn default_fuel() {
        assert_eq!(super::DEFAULT_FUEL, 1_000_000_000);
    }
}
