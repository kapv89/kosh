//! Who is acting (non-negotiable #8: every mutation is attributable).

use kosh_ids::{NodeId, Uuid7};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Actor {
    pub user_id: Uuid7,
    pub node_id: NodeId,
    pub agent_id: Option<Uuid7>,
}

/// The fixed development identity used until users and device keys exist (M4). M1's exit
/// criteria attribute every record operation to it.
pub const DEV_USER_ID: Uuid7 = Uuid7::from_u128(0x0000_0000_0000_7000_8000_0000_0000_0001);
/// Stand-in public key for the development node, until real Ed25519 identities arrive in M4.
pub const DEV_NODE_PUBKEY: [u8; 32] = *b"kosh-dev-node-public-key-M1-only";

impl Actor {
    pub fn dev() -> Self {
        Self {
            user_id: DEV_USER_ID,
            node_id: NodeId::from_pubkey(&DEV_NODE_PUBKEY),
            agent_id: None,
        }
    }

    pub fn git_author(&self) -> kosh_git::Author {
        let name = match &self.agent_id {
            Some(a) => format!("agent:{a}"),
            None => format!("user:{}", self.user_id),
        };
        kosh_git::Author {
            name,
            email: format!("{}@node-{}.kosh", self.user_id, self.node_id),
        }
    }
}
