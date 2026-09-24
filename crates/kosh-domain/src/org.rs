//! An org: one directory holding one SQLite file, one bare git repo and a blob store
//! (build spec 6.1). Backup, migration and off-boarding are operations on that directory only.

use std::path::{Path, PathBuf};

use kosh_git::TenantRepo;
use kosh_ids::{NodeId, OrgId};
use kosh_proto::node::v1::{
    AckPolicy, HookLimits, LeasePolicy, MigrationPolicy, NodeConfig, NodeRole, TransportMode,
};
use kosh_proto::textproto;
use kosh_store::{AuditEntry, Durability, TenantStore};

use crate::{now_ms, Actor, DomainError};

pub const DEFAULT_TRASH_TTL_SECONDS: u32 = 30 * 24 * 60 * 60;
pub const DEFAULT_LEASE_TTL_SECONDS: u32 = 72 * 60 * 60;

pub struct Org {
    pub id: OrgId,
    pub dir: PathBuf,
    pub store: TenantStore,
    pub repo: TenantRepo,
    pub config: NodeConfig,
}

impl Org {
    pub fn dir_for(data_dir: &Path, id: &OrgId) -> PathBuf {
        data_dir.join(id.as_str())
    }

    /// Creates `<data_dir>/<org_id>/` with `<org_id>.sqlite`, a bare `repo/` whose initial commit
    /// holds `kosh.textproto`, and an empty `blobs/`. This node becomes the org's primary. On any
    /// failure the directory is removed, so a half-created org never exists.
    pub fn create(data_dir: &Path, org_id: &str, actor: &Actor) -> Result<Self, DomainError> {
        let id = OrgId::new(org_id).map_err(|e| DomainError::invalid("org_id", e.to_string()))?;
        let dir = Self::dir_for(data_dir, &id);
        if dir.exists() {
            return Err(DomainError::AlreadyExists(format!("org {id}")));
        }
        std::fs::create_dir_all(&dir)?;
        match Self::create_in(&dir, id, actor) {
            Ok(org) => Ok(org),
            Err(e) => {
                let _ = std::fs::remove_dir_all(&dir);
                Err(e)
            }
        }
    }

    fn create_in(dir: &Path, id: OrgId, actor: &Actor) -> Result<Self, DomainError> {
        let config = default_node_config(&id, &actor.node_id);
        let config_text = textproto::print(&config);
        let (repo, head) = TenantRepo::init(
            &dir.join("repo"),
            &actor.git_author(),
            &format!("Create org {id}"),
            &[("kosh.textproto", config_text.as_bytes())],
        )?;
        std::fs::create_dir_all(dir.join("blobs"))?;
        let store = TenantStore::create(dir, &id, Durability::Primary)?;
        store.write(|tx| -> Result<(), DomainError> {
            tx.meta_set("role", "primary")?;
            tx.meta_set("epoch", "1")?;
            tx.meta_set("primary_node", &actor.node_id.to_string())?;
            tx.meta_set("schema_head", &head)?;
            tx.audit(&AuditEntry {
                at: now_ms(),
                user_id: *actor.user_id.as_bytes(),
                node_id: *actor.node_id.as_bytes(),
                agent_id: actor.agent_id.map(|a| *a.as_bytes()),
                action: "org.create",
                form_id: None,
                record_id: None,
                detail: "{}",
                commit_sha: Some(&head),
            })?;
            Ok(())
        })?;
        Ok(Self {
            id,
            dir: dir.to_owned(),
            store,
            repo,
            config,
        })
    }

    pub fn open(data_dir: &Path, org_id: &str) -> Result<Self, DomainError> {
        let id = OrgId::new(org_id).map_err(|e| DomainError::invalid("org_id", e.to_string()))?;
        let dir = Self::dir_for(data_dir, &id);
        if !dir.exists() {
            return Err(DomainError::NotFound(format!("org {id}")));
        }
        let store = TenantStore::open(&dir, &id, Durability::Primary)?;
        let repo = TenantRepo::open(&dir.join("repo"))?;
        let config: NodeConfig = textproto::parse(&String::from_utf8_lossy(
            &repo.read_file(None, "kosh.textproto")?,
        ))?;
        Ok(Self {
            id,
            dir,
            store,
            repo,
            config,
        })
    }

    /// The node that holds authority for uploaded records.
    pub fn primary_node(&self) -> Result<NodeId, DomainError> {
        let hex = self
            .store
            .meta("primary_node")?
            .ok_or_else(|| DomainError::Internal("_meta.primary_node missing".into()))?;
        NodeId::parse(&hex)
            .ok_or_else(|| DomainError::Internal("_meta.primary_node unparsable".into()))
    }

    pub fn trash_ttl_ms(&self) -> i64 {
        let s = if self.config.trash_ttl_seconds == 0 {
            DEFAULT_TRASH_TTL_SECONDS
        } else {
            self.config.trash_ttl_seconds
        };
        i64::from(s) * 1000
    }
}

/// The node config committed at org creation (build spec 12.5).
fn default_node_config(id: &OrgId, node: &NodeId) -> NodeConfig {
    NodeConfig {
        org_id: id.to_string(),
        node_id: node.to_string(),
        role: NodeRole::Primary as i32,
        // Only mode 1 is implemented before M9, so it is the only one permitted by default. An
        // admin widens this deliberately; the public relay (mode 4) is never on by default.
        permitted_modes: vec![TransportMode::LocalP2p as i32],
        replication_targets: vec![],
        lease_policy: Some(LeasePolicy {
            default_ttl_seconds: DEFAULT_LEASE_TTL_SECONDS,
            fail_closed_on_network_loss: false,
        }),
        migration_policy: Some(MigrationPolicy {
            quorum_fraction: kosh_schema::migration_defaults::QUORUM_FRACTION,
            eviction_window_seconds: kosh_schema::migration_defaults::EVICTION_WINDOW_SECONDS,
        }),
        ack_policy: Some(AckPolicy { quorum: 1 }),
        trash_ttl_seconds: DEFAULT_TRASH_TTL_SECONDS,
        hook_limits: Some(HookLimits {
            wall_clock_ms: 2_000,
            memory_mb: 64,
            recursion_limit: 512,
            max_queries: 100,
            max_mutations: 1_000,
            wasm_fuel: kosh_wasm_default_fuel(),
            script_wall_clock_ms: 60_000,
            script_memory_mb: 256,
        }),
    }
}

const fn kosh_wasm_default_fuel() -> u64 {
    1_000_000_000
}
