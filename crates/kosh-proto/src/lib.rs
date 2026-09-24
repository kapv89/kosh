//! Kosh wire contracts and the metaschema, generated from `/proto` by prost.
//!
//! The module tree mirrors the protobuf packages because prost's cross-package references are
//! relative (`super::super::…`). Use the re-exports (`kosh_proto::schema::v1::FormDefinition`).

use std::sync::LazyLock;

use prost_reflect::DescriptorPool;

pub mod textproto;

/// Every message in `/proto`, for reflection (textproto parse and print).
pub static DESCRIPTOR_POOL: LazyLock<DescriptorPool> = LazyLock::new(|| {
    DescriptorPool::decode(
        include_bytes!(concat!(env!("OUT_DIR"), "/file_descriptor_set.bin")).as_ref(),
    )
    .expect("embedded descriptor set is valid")
});

#[allow(clippy::all, clippy::pedantic, missing_docs)]
pub mod kosh {
    pub mod schema {
        pub mod v1 {
            include!(concat!(env!("OUT_DIR"), "/kosh.schema.v1.rs"));
        }
    }
    pub mod ops {
        pub mod v1 {
            include!(concat!(env!("OUT_DIR"), "/kosh.ops.v1.rs"));
        }
    }
    pub mod node {
        pub mod v1 {
            include!(concat!(env!("OUT_DIR"), "/kosh.node.v1.rs"));
        }
    }
    pub mod rpc {
        pub mod v1 {
            include!(concat!(env!("OUT_DIR"), "/kosh.rpc.v1.rs"));
        }
    }
}

pub use kosh::{node, ops, rpc, schema};

#[cfg(test)]
mod tests {
    use super::*;
    use prost::Message;

    #[test]
    fn every_package_is_in_the_descriptor_pool() {
        let names: Vec<_> = DESCRIPTOR_POOL
            .all_messages()
            .map(|m| m.full_name().to_owned())
            .collect();
        for want in [
            "kosh.schema.v1.FormDefinition",
            "kosh.schema.v1.Migration",
            "kosh.ops.v1.MutatingDomainOp",
            "kosh.node.v1.NodeConfig",
            "kosh.rpc.v1.Envelope",
            "kosh.rpc.v1.RecordFilter",
        ] {
            assert!(names.iter().any(|n| n == want), "missing {want}");
        }
    }

    #[test]
    fn binary_round_trip() {
        let op = ops::v1::MutatingDomainOp {
            epoch: 3,
            seq: 42,
            form_id: "f".into(),
            ..Default::default()
        };
        let bytes = op.encode_to_vec();
        assert_eq!(
            ops::v1::MutatingDomainOp::decode(bytes.as_slice()).unwrap(),
            op
        );
    }
}
