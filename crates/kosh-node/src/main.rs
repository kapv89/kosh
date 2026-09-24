//! kosh-node: one binary for the primary, worker and replica roles (build spec Part 2.1).
//! Roles are per org, not per process.
//!
//! KOSH-OPEN(#13): what a replica shows to a user who opens Kosh on it. Proposed default: a single
//! "replica node" status page. Built in M8.

fn main() {
    println!(
        "kosh-node {}: nothing to serve until M4",
        env!("CARGO_PKG_VERSION")
    );
}

#[cfg(test)]
mod tests {
    #[test]
    fn binary_links() {}
}
