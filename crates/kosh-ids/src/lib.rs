//! Identifiers, patterns and hashes (build spec Part 4).

use std::{fmt, sync::LazyLock};

use blake2::{
    digest::{consts::U16, consts::U32, Digest},
    Blake2s,
};
use regex::Regex;

pub type Blake2s128 = Blake2s<U16>;
pub type Blake2s256 = Blake2s<U32>;

/// BLAKE2s-256 of `data`.
pub fn blake2s256(data: &[u8]) -> [u8; 32] {
    Blake2s256::digest(data).into()
}

/// BLAKE2s-128 of `data`.
pub fn blake2s128(data: &[u8]) -> [u8; 16] {
    Blake2s128::digest(data).into()
}

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
#[error("invalid {kind} {value:?}: must match {pattern}")]
pub struct InvalidId {
    pub kind: &'static str,
    pub value: String,
    pub pattern: &'static str,
}

macro_rules! pattern {
    ($name:ident, $kind:literal, $re:literal) => {
        pub fn $name(value: &str) -> Result<(), InvalidId> {
            static RE: LazyLock<Regex> =
                LazyLock::new(|| Regex::new(concat!("^", $re, "$")).unwrap());
            if RE.is_match(value) {
                Ok(())
            } else {
                Err(InvalidId {
                    kind: $kind,
                    value: value.to_owned(),
                    pattern: $re,
                })
            }
        }
    };
}

pattern!(validate_org_id, "org id", "[a-z][a-z0-9_]{1,31}");
pattern!(validate_form_id, "form id", "[a-z][a-z0-9_]{1,63}");
pattern!(validate_field_id, "field id", "[a-z][a-z0-9_]{1,63}");
pattern!(validate_status_id, "status id", "[a-z][a-z0-9_]{1,63}");
pattern!(validate_module_id, "module id", "[a-z][a-z0-9_]{1,63}");
pattern!(validate_username, "username", "[a-z0-9_]{2,32}");

/// A validated org id. Also the SQLite file stem and repo directory name.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct OrgId(String);

impl OrgId {
    pub fn new(value: &str) -> Result<Self, InvalidId> {
        validate_org_id(value)?;
        Ok(Self(value.to_owned()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// BLAKE2s-128 of the UTF-8 id, hex. Published in mDNS TXT records instead of the id.
    pub fn org_hash(&self) -> String {
        hex::encode(blake2s128(self.0.as_bytes()))
    }
}

impl fmt::Display for OrgId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

/// A UUIDv7, stored as a 16-byte BLOB and rendered as lowercase hex with dashes. Used for record,
/// user and lease ids. Generated on the creating node, so drafts get ids offline.
#[derive(Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Uuid7(uuid::Uuid);

impl Uuid7 {
    pub fn new() -> Self {
        Self(uuid::Uuid::now_v7())
    }

    pub fn from_bytes(bytes: &[u8]) -> Option<Self> {
        uuid::Uuid::from_slice(bytes).ok().map(Self)
    }

    pub fn parse(text: &str) -> Option<Self> {
        uuid::Uuid::parse_str(text).ok().map(Self)
    }

    pub const fn from_u128(v: u128) -> Self {
        Self(uuid::Uuid::from_u128(v))
    }

    pub fn as_bytes(&self) -> &[u8; 16] {
        self.0.as_bytes()
    }
}

impl Default for Uuid7 {
    fn default() -> Self {
        Self::new()
    }
}

impl fmt::Display for Uuid7 {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0.hyphenated())
    }
}

impl fmt::Debug for Uuid7 {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "Uuid7({self})")
    }
}

pub type RecordId = Uuid7;
pub type UserId = Uuid7;
pub type LeaseId = Uuid7;

/// BLAKE2s-128 of a node's Ed25519 public key. The public key is the identity; this is the handle.
#[derive(Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct NodeId([u8; 16]);

impl NodeId {
    pub fn from_pubkey(pubkey: &[u8; 32]) -> Self {
        Self(blake2s128(pubkey))
    }

    pub fn from_bytes(bytes: &[u8]) -> Option<Self> {
        bytes.try_into().ok().map(Self)
    }

    pub fn parse(text: &str) -> Option<Self> {
        hex::decode(text).ok().and_then(|b| Self::from_bytes(&b))
    }

    pub fn as_bytes(&self) -> &[u8; 16] {
        &self.0
    }
}

impl fmt::Display for NodeId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&hex::encode(self.0))
    }
}

impl fmt::Debug for NodeId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "NodeId({self})")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn org_id_pattern() {
        assert!(OrgId::new("acme").is_ok());
        assert!(OrgId::new("a").is_err(), "too short");
        assert!(OrgId::new("Acme").is_err(), "uppercase");
        assert!(OrgId::new("1acme").is_err(), "leading digit");
        assert_eq!(OrgId::new("acme").unwrap().org_hash().len(), 32);
    }

    #[test]
    fn uuid7_round_trips_and_orders_by_time() {
        let a = Uuid7::new();
        let b = Uuid7::new();
        assert!(a < b);
        assert_eq!(Uuid7::from_bytes(a.as_bytes()), Some(a));
        assert_eq!(Uuid7::parse(&a.to_string()), Some(a));
    }

    #[test]
    fn node_id_is_hash_of_pubkey() {
        let id = NodeId::from_pubkey(&[7; 32]);
        assert_eq!(NodeId::parse(&id.to_string()), Some(id));
        assert_ne!(id, NodeId::from_pubkey(&[8; 32]));
    }
}
