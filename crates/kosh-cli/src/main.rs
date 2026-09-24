//! kosh: the admin and developer CLI. In-process against the store until M4; an RPC client after.

fn main() {
    println!("kosh {}", env!("CARGO_PKG_VERSION"));
}

#[cfg(test)]
mod tests {
    #[test]
    fn binary_links() {}
}
