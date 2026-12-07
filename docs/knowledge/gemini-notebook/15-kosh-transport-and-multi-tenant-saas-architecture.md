# Kosh Transport and Multi-Tenant SaaS Architecture

- **Notebook:** Kosh (Chat #15)
- **Date:** Sep 6, 2026
- **URL:** https://gemini.google.com/app/be4f39b7c53f00f3
- **Turns:** 3 user / 3 model

---

## Prompt Evolution Across Turns

1. **Turn 1 (User):** Requested a 10-page technical proposal covering the modular **Kosh Transport Layer** (Primary, Worker, Replica roles; 4 transport modes with privacy-based ordering and at least 1 required) and **Multi-Single Tenant Cloud SaaS** architecture. *(Gemini v1.0.0 initially drafted continuous SQLite WAL streaming for replicas.)*
2. **Turn 2 (User):** *"1 update -- replicas are synced using acks of mutating kosh domain ops only, not WAL. Rewrite the doc to factor in this information across all the impacted components in the doc."* *(Gemini rewrote as v2.0.0 replacing WAL shipping with sequenced Mutating Domain Operation ACKs.)*
3. **Turn 3 (User):** Clarified that Mode 1 P2P explicitly includes networks created by a primary device's tethering, and reiterated Mutating Domain Ops replica sync. *(Gemini produced the final canonical v3.0.0 specification below.)*

---

## Final User Prompt (Turn 3)

The next 2 high level topics I want to explore in detail are:

- The Transport Layer of kosh, and
- Structuring kosh in such a way that a multi-single tenant deployment of kosh is possible that can be sold as a Cloud SaaS.

### kosh transport layer

The transport layer of kosh is the layer of kosh that enables cross device communication. A device here can be an org's primary node, an org's worker node, or a primary node's replica. An org's primary node can be a worker node in another org. Replica nodes cannot become anything else. Replica's are synced using synced domain ops rather than WAL.

The transport layer of kosh is configurable and enables cross node communication in multiple ways:

1. p2p with kosh nodes in the same network (this includes network created by a primary device's tethering) (is there some way to scan the network for available kosh nodes?)
2. p2p with kosh nodes via Bluetooth Application-Level BLE.
3. kosh tunneling servers in the same network.
4. public kosh tunneling servers.

By default, an org supports all the transport modes, with privacy based ordering between modes. Org admins can select in the org's primary node which modes are supported for this org, with at least 1 always required.

This modularization of the transport layer needs to work well with another objective of kosh - SaaS style, cloud backed, multi-single tenant deployments of kosh primary nodes and replicas should be possible which users can use as a disaster-proof kosh cloud.

Prepare a 10 page technical proposal for this in markdown.

---

## Gemini (Canonical v3.0.0 Proposal)

# SYSTEM ARCHITECTURE PROPOSAL: KOSH MODULAR TRANSPORT LAYER & MULTI-SINGLE TENANT CLOUD SAAS

- **Document Version:** 3.0.0
- **Target Architecture:** Kosh Core 100% Rust Control Plane
- **System Class:** Sovereign Edge-Native Infrastructure / Multi-Single Tenant Cloud Managed System
- **Subsystems:** Modular Cross-Device Transport Engine, Dynamic Local Subnet/Tethering Discovery, Application-Level BLE (L2CAP CoC), Intranet/Public Yamux Tunnel Multiplexing, Domain Operation Replication Engine, and Containerized Cloud SaaS Orchestration

### SECTION 1: EXECUTIVE SUMMARY & TOPOLOGY SPECIFICATION

Project Kosh provides an edge-native, zero-trust infrastructure combining a memory-safe 100% Rust control plane, WebAssembly/Boa sandboxing, and physical 1:1 database/Git repository tenant isolation. This technical proposal specifies the design and implementation of two interconnected architectural pillars:

- **The Kosh Modular Transport Layer:** An adaptive, privacy-prioritized networking substrate that enables deterministic cross-device communication across divergent physical interfaces—spanning local peer-to-peer networks (including mobile tethering/hotspots), Application-Level Bluetooth Low Energy (BLE), local intranet multiplexing servers, and public cloud tunneling relays.
- **Multi-Single Tenant Cloud SaaS Architecture:** A horizontally scalable, disaster-proof managed hosting framework providing dedicated primary nodes and high-availability standby replicas, engineered without compromising Kosh's foundational requirement of physical file-level tenant isolation.

```
+--------------------------------------------------------------------------------------------------+
|                                  KOSH UNIFIED TOPOLOGY MATRIX                                    |
+--------------------------------------------------------------------------------------------------+
|                                                                                                  |
|   +--------------------------+                                    +--------------------------+   |
|   |     Worker Node (W1)     | <==== mDNS / Directed UDP =======> |    Org A Primary Node    |   |
|   |  (Local Subnet / Tether) |       (Direct Socket Stream)       |  (Workstation / Mobile)  |   |
|   +--------------------------+                                    +--------------------------+   |
|                ▲                                                               ▲                 |
|                │ App-Level BLE                                                 │ Mutating Ops    |
|                │ (L2CAP CoC / No-IP)                                           │ Stream (mTLS)   |
|                ▼                                                               ▼                 |
|   +--------------------------+    Blind Encrypted Relay / Yamux   +--------------------------+   |
|   |     Worker Node (W2)     | <--------------------------------> |     Cloud SaaS Pod       |   |
|   |   (Field Edge Device)    |       (Public Tunnel Server)       |   (Primary or Replica)   |   |
|   +--------------------------+                                    +--------------------------+   |
|                                                                                                  |
+--------------------------------------------------------------------------------------------------+
```

#### 1.1 Node Archetypes & Structural Identities

- **Primary Node:** The single authoritative master for an organization. Maintains exclusive custody of the physical SQLite database file and the organization's embedded `.git` tree (via the `git2` crate). Executes ACID transaction commits, enforces single-owner write leases (transitioning records between `draft`, `uploaded`, `downloaded`, and `discarded`), runs Boa JS and Wasmtime hooks, and dispatches cryptographically sequenced mutating domain operations to registered replicas.
- **Worker Node:** An edge execution runtime or field terminal running Capacitor + React Web. Worker nodes do not maintain the authoritative ledger; they hold ephemeral local SQLite caches and stream compact binary Domain RPC messages over the active transport driver to transition records from `draft` to `uploaded`.
- **Replica Node:** A strictly bounded node dedicated to high-availability standbys and disaster recovery. Replicas are synchronized **exclusively via acknowledgments (ACKs) of mutating Kosh domain operations dispatched by the Primary Node, completely eliminating low-level Write-Ahead Log (WAL) page shipping**. Replicas ingest discrete, sequenced operational mutations, apply them deterministically against an independent, dedicated SQLite database replica, and confirm state progression via cryptographic operation acks. **Replica nodes cannot become anything else**; they are strictly hot/warm read-standbys and disaster recovery targets that can be promoted solely upon catastrophic primary loss.

#### 1.2 The Cross-Organization Fluidity Rule

- **The Dual-Role Invariant:** An organization's **Primary Node** may simultaneously function as a **Worker Node** inside another organization (e.g., an on-premise primary node running at a manufacturing plant acting as an edge worker feeding summary manifests to a holding company's cloud primary node).
- **The Replica Invariant:** A **Replica Node** is cryptographically locked to its specific primary. It cannot function as a worker, cannot assume primary authority for another tenant, and cannot service client RPC mutations directly.

### SECTION 2: THE MODULAR TRANSPORT LAYER ARCHITECTURE

```
+--------------------------------------------------------------------------------------------------+
|                                    KOSH TRANSPORT STACK                                          |
+--------------------------------------------------------------------------------------------------+
|      Application Layer: Domain RPCs | 2D Ownership Matrix | Mutating Ops Sync Stream             |
+--------------------------------------------------------------------------------------------------+
|      Session Layer: Noise Protocol Framework (Noise_IK_25519_ChaChaPoly_BLAKE2s)                 |
+--------------------------------------------------------------------------------------------------+
|      Framing & Multiplexing: Kosh Framing Protocol (KFP) + Yamux Stream Multiplexing             |
+--------------------------------------------------------------------------------------------------+
|      Transport Driver Abstraction Layer (`KoshTransportDriver` Trait)                            |
+-------------------+--------------------+-------------------------+-------------------------------+
|  Mode 1:          |  Mode 2:           |  Mode 3:                |  Mode 4:                      |
|  Local P2P        |  App-Level BLE     |  Local Tunnel Relay     |  Public Cloud Tunnel          |
|  (mDNS/UDP/Subnet)|  (L2CAP CoC Dynamic|  (Intranet Multiplexer) |  (Blind Relay / WireGuard-like|
+-------------------+--------------------+-------------------------+-------------------------------+
```

#### 2.1 Rust Transport Abstraction (`KoshTransportDriver`)

```rust
use async_trait::async_trait;
use tokio::io::{AsyncRead, AsyncWrite};
use std::pin::Pin;

pub type TransportStream = Pin<Box<dyn AsyncStream + Send>>;

pub trait AsyncStream: AsyncRead + AsyncWrite {}
impl<T: AsyncRead + AsyncWrite> AsyncStream for T {}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum TransportMode {
    LocalP2P = 1,          // Maximum Privacy: Air-Gapped LAN or Local Tethering Subnet
    ApplicationBLE = 2,    // Physical Proximity: Direct L2CAP CoC (Zero IP Networking)
    LocalTunnel = 3,       // Intranet Infrastructure: Private Corporate VLAN Relay
    PublicTunnel = 4,      // Egress Enabled: Blind Internet Cloud Relay
}

#[async_trait]
pub trait KoshTransportDriver: Send + Sync {
    fn mode(&self) -> TransportMode;
    async fn is_available(&self) -> bool;
    async fn listen(&self) -> Result<TransportListener, TransportError>;
    async fn dial(&self, peer: &PeerIdentity) -> Result<TransportStream, TransportError>;
}
```

#### 2.2 Wire Framing via Kosh Framing Protocol (KFP)

```
+------------------+------------------+------------------+-----------------------------------------+
|  Magic (2 Bytes) |  Msg Type (1B)   | Length (4 Bytes) |         Encrypted Payload (N Bytes)     |
|   0x4B   0x53    |  0x01 .. 0x06    |  Big-Endian u32  |      ChaCha20-Poly1305 Ciphertext + Tag |
+------------------+------------------+------------------+-----------------------------------------+
```

- **Magic Header:** `0x4B 0x53` (`KS` in ASCII).
- **Message Type Discriminators:**
  - `0x01` = Inbound Client Domain RPC (Worker → Primary)
  - `0x02` = Write Lease Request / Grant / Revocation
  - `0x03` = Mutating Domain Operation Stream Frame (Primary → Standby Replica)
  - `0x04` = Mutating Domain Operation Acknowledgment (Replica → Primary ACK)
  - `0x05` = Transport Control Handshake / Discovery Probe
  - `0x06` = Heartbeat / Keep-Alive
- **Payload Length:** 32-bit unsigned integer (maximum single frame = 16 MB).
- **Payload:** Sealed payload authenticated via an AEAD tag using the session cipher.

### SECTION 3: MODE 1: LOCAL NETWORK P2P DISCOVERY & TETHERING

#### 3.1 Network Topology: Standard LAN & Device Tethering
- **Infrastructure Wi-Fi / Corporate Intranet:** Standard enterprise APs and DHCP.
- **Mobile Device Tethering (Wi-Fi Hotspot / USB / PAN Tether):** Primary Node enables local Wi-Fi tethering (e.g., `192.168.43.0/24` on Android or `172.20.10.0/28` on iOS); connected workers share the subnet.

```
+--------------------------------------------------------------------------------------------------+
|                                    MODE 1 DISCOVERY ENGINE                                       |
+--------------------------------------------------------------------------------------------------+
|                                                                                                  |
|   Worker Node                                                    Primary Node (or Tether Host)   |
|        │                                                                       │                 |
|        ├─── 1. mDNS Multicast Query (_kosh._tcp.local.) ─────────────────────► │ (Standard LAN)  |
|        │                                                                       │                 |
|        ├─── 2. Directed UDP Subnet Ping (255.255.255.255:42424) ─────────────► │ (Tether Fallback|
|        │                                                                       │                 |
|        │ ◄── 3. Signed Announcement Packet ────────────────────────────────────┤                 |
|        │     [Node Public Key, Org Hash, Role, Epoch Counter, Listening Port]  │                 |
|        │                                                                       │                 |
|        ├─── 4. Direct TCP Handshake (TargetPort) ────────────────────────────► │                 |
|        ├─── 5. Noise_IK Mutual Authentication & Key Ratchet ─────────────────► │                 |
|                                                                                                  |
+--------------------------------------------------------------------------------------------------+
```

#### 3.2 Dynamic Network Scanning & Discovery Mechanics
- **Primary Mechanism — Multicast DNS (mDNS) / DNS-SD (`mdns-sd` crate):**
  - Service Type: `_kosh._tcp.local.`
  - DNS TXT Attributes: `node_id=<Public_Ed25519_Key_Hex>`, `org_hash=<BLAKE2s_128(Org_ID)>`, `role=<PRIMARY | REPLICA | WORKER>`, `epoch=<Domain_Mutation_Epoch_Counter>`
  - Multicast listeners: `224.0.0.251:5353` (IPv4) and `[FF02::FB]:5353` (IPv6).
- **Secondary Fallback — Directed Subnet UDP Probing:** Enumerates local interfaces, calculates subnet broadcast masks (e.g., `192.168.43.255`), and emits a 32-byte UDP beacon on port `42424`. Matching `org_hash` nodes reply with a signed UDP packet containing their TCP listening port.

#### 3.3 Zero-Information Leakage Guarantees
$\text{OrgHash} = \text{BLAKE2s-128}(\text{OrgID} \parallel \text{"kosh-discovery-salt"})$ — leaks zero tenant names, schemas, or business operations.

### SECTION 4: MODE 2: APPLICATION-LEVEL BLUETOOTH LOW ENERGY (BLE)

```
+--------------------------------------------------------------------------------------------------+
|                            APPLICATION-LEVEL BLE PROTOCOL STACK                                  |
+--------------------------------------------------------------------------------------------------+
|                                                                                                  |
|   PRIMARY NODE (Peripheral Role / GATT Server)                                                   |
|   * BLE Radio Advertising Custom Service UUID: `0000KOSH-0000-1000-8000-00805F9B34FB`            |
|   * Dynamic L2CAP Connection-Oriented Channel (CoC) PSM Allocated: `0x1001`                      |
|                                                                                                  |
|                                         ▲                                                        |
|                                         │ Raw Credit-Based Streaming Sockets                     |
|                                         │ (No IP Stack, No Subnet, No DHCP Required)             |
|                                         ▼                                                        |
|                                                                                                  |
|   WORKER NODE (Central Role / GATT Client)                                                       |
|   * Scans for Kosh Service UUID                                                                  |
|   * Connects and opens dynamic L2CAP channel directly to allocated PSM                           |
|   * Streams framed Domain RPCs and State Transition payloads                                     |
|                                                                                                  |
+--------------------------------------------------------------------------------------------------+
```

#### 4.1 L2CAP Connection-Oriented Channels (CoC) vs. GATT Characteristics
- **GATT Constraints:** Default 23-byte MTU (20B payload); even up to 512B requires per-attribute confirmations with high latency and battery cost.
- **L2CAP CoC Advantages:** Bypasses GATT attribute table; point-to-point credit-based stream over PSM delivering ~65 KB/s over BLE 5.0 2M PHY with hardware flow control.

#### 4.2 GATT Fallback Framing Engine
- `TX_CHAR_UUID` (Write Without Response): Client → Server stream.
- `RX_CHAR_UUID` (Indications / Notifications): Server → Client stream.
- Payloads exceeding negotiated GATT MTU (244–512B) use a 6-byte chunk header (`Chunk Index u16` | `Total Chunks u16` | `Fragment Payload`), reassembled in memory with composite BLAKE2s verification.

### SECTION 5: MODES 3 & 4: TUNNELING SERVERS (LOCAL & PUBLIC)

- **Mode 3 (Local Network Tunneling Servers):** Deployed on-prem inside private corporate VLANs to bridge segmented networks (e.g., Manufacturing Floor VLAN to Admin Office VLAN) with zero public internet egress.
- **Mode 4 (Public Kosh Tunneling Servers):** Deployed in cloud environments (AWS, Equinix, NIC Cloud); acts as a blind zero-knowledge relay routing ephemeral Noise session tokens.
- **NAT Traversal Pipeline:** Local Probe -> Connect to Tunnel Relay -> ICE/STUN Binding -> Direct UDP Hole Punching (for Full/Restricted/Port-Restricted Cone NATs) -> Symmetric NAT Fallback (Yamux over mTLS relay).

### SECTION 6: PRIVACY-BASED ORDERING & POLICY ENGINE

Default priority ladder: `1. Local P2P` → `2. Application-Level BLE` → `3. Local Tunnel Server` → `4. Public Tunnel Server`.

```rust
pub struct TransportSelector {
    supported_modes: Vec<TransportMode>,
    timeout_per_mode: std::time::Duration,
}

impl TransportSelector {
    pub async fn establish_connection(
        &self,
        peer: &PeerIdentity,
    ) -> Result<(TransportStream, TransportMode), TransportError> {
        let mut sorted_modes = self.supported_modes.clone();
        sorted_modes.sort(); // Strictly sorts 1 -> 2 -> 3 -> 4

        for mode in sorted_modes {
            tracing::info!(target: "kosh_transport", "Attempting connection via {:?}", mode);
            match self.dial_with_timeout(mode, peer, self.timeout_per_mode).await {
                Ok(stream) => {
                    tracing::info!(target: "kosh_transport", "Connected successfully via {:?}", mode);
                    return Ok((stream, mode));
                }
                Err(e) => {
                    tracing::warn!(target: "kosh_transport", "Mode {:?} unavailable: {}. Attempting fallback.", mode, e);
                    continue;
                }
            }
        }
        Err(TransportError::AllTransportsExhausted)
    }
}
```

- **Mandatory Constraint:** At least 1 transport mode is strictly mandatory.
- **Hard Air-Gap Lockdown:** Disabling Mode 4 rejects all outbound WAN sockets even if internet is present.

### SECTION 7: MULTI-SINGLE TENANT CLOUD SAAS ARCHITECTURE

```
+--------------------------------------------------------------------------------------------------+
|                                    KOSH CLOUD SAAS ARCHITECTURE                                  |
+--------------------------------------------------------------------------------------------------+
|                                                                                                  |
|      [ Public Edge Ingress / TLS Termination / Envoy Route Controller ]                          |
|                                       │                                                          |
|                        SNI Routing (e.g., `tenant-a.koshcloud.com`)                              |
|                                       ▼                                                          |
|      +─────────────────────────────────────────────────────────────────+                         |
|      |               KOSH SAAS ORCHESTRATOR / CONTROL PLANE            |                         |
|      +─────────────────────────────────────────────────────────────────+                         |
|                       │                                 │                                        |
|         k8s API Client▼                   k8s API Client▼                                        |
|   +───────────────────────────────+   +───────────────────────────────+                          |
|   | TENANT A POD (Primary AZ 1)   |   | TENANT B POD (Primary AZ 1)   |                          |
|   | +---------------------------+ |   | +---------------------------+ |                          |
|   | | Kosh Primary Container    | |   | | Kosh Primary Container    | |                          |
|   | | (Rust Core + Boa/Wasm)    | |   | | (Rust Core + Boa/Wasm)    | |                          |
|   | +---------------------------+ |   | +---------------------------+ |                          |
|   | +---------------------------+ |   | +---------------------------+ |                          |
|   | | Dedicated PersistentVol   | |   | | Dedicated PersistentVol   | |                          |
|   | | - `/data/tenant_a.sqlite` | |   | | - `/data/tenant_b.sqlite` | |                          |
|   | | - `/repos/tenant_a.git`   | |   | | - `/repos/tenant_b.git`   | |                          |
|   | +---------------------------+ |   | +---------------------------+ |                          |
|   +───────────────────────────────+   +───────────────────────────────+                          |
|                   │                                   │                                          |
|         Mutating  │ Ack-Based Sync          Mutating  │ Ack-Based Sync                           |
|         Op Stream ▼                         Op Stream ▼                                          |
|   +───────────────────────────────+   +───────────────────────────────+                          |
|   | TENANT A REPLICA POD (AZ 2)   |   | TENANT B REPLICA POD (AZ 3)   |                          |
|   | +---------------------------+ |   | +---------------------------+ |                          |
|   | | Standby Replica Container | |   | | Standby Replica Container | |                          |
|   | | (Op Replay + Standby DB)  | |   | | (Op Replay + Standby DB)  | |                          |
|   | +---------------------------+ |   | +---------------------------+ |                          |
|   | +---------------------------+ |   | +---------------------------+ |                          |
|   | | Dedicated Replica Vol     | |   | | Dedicated Replica Vol     | |                          |
|   | | - `/data/repl_a.sqlite`   | |   | | - `/data/repl_b.sqlite`   | |                          |
|   | +---------------------------+ |   | +---------------------------+ |                          |
|   +───────────────────────────────+   +───────────────────────────────+                          |
|                                                                                                  |
+--------------------------------------------------------------------------------------------------+
```

- **Physical 1:1 SQLite Database + 1:1 Git Repository + OS-Level Process Isolation (Kubernetes Pods / Firecracker microVMs).**
- **Operational Density:** `<30 MB` idle footprint enables up to 1,000 isolated tenant primary micro-containers per 64-core / 256 GB RAM host.

### SECTION 8: REPLICATION VIA MUTATING DOMAIN OPERATIONS ACKNOWLEDGMENTS

```
+--------------------------------------------------------------------------------------------------+
|                           DOMAIN OPERATION REPLICATION ENGINE                                    |
+--------------------------------------------------------------------------------------------------+
|                                                                                                  |
|   Primary Node Container (AZ 1)                               Standby Replica Container (AZ 2)   |
|                 │                                                             │                  |
|                 ├─── 1. Receive Mutating Client RPC ──────┐                   │                  |
|                 ├─── 2. Evaluate Hooks (Boa / Wasm) ──────┤                   │                  |
|                 ├─── 3. Commit Locally to SQLite DB ──────┘                   │                  |
|                 │                                                             │                  |
|                 ├─── 4. Stream Sequenced Mutating Op Frame ─────────────────► │                  |
|                 │       (Epoch, Sequence #, Deterministic Payload, Sig)       │                  |
|                 │                                                             │                  |
|                 │                                 5. Validate Sequence & Sig ─┤                  |
|                 │                                 6. Execute Local Tx Action ─┤                  |
|                 │                                 7. Commit to Standby DB ────┘                  |
|                 │                                                             │                  |
|                 │ ◄── 8. Mutating Domain Op ACK ──────────────────────────────┤                  |
|                 │        (Acked Seq #, State Root Hash, Replica Signature)    │                  |
|                 │                                                                                |
|                 └─── 9. Mark Operation Quorum-Acked (Replication Confirmed)                      |
|                                                                                                  |
+--------------------------------------------------------------------------------------------------+
```

- **Why WAL Shipping Is Eliminated:** Avoids binary/VFS tight coupling, enables independent schema diffing/rolling upgrades on standbys, and avoids multi-4KB-page write amplification.
- **Operation Stream Framing:** `Epoch Counter (u64 BE)` | `Op Sequence Counter (u64 BE)` | `Tx Timestamp (u64 BE)` | `Domain Op Type (u16 BE)` | `Target UUID (16B)` | `Deterministic Payload (Protobuf)` | `Prior Op Hash (BLAKE2s-256)` | `Primary Ed25519 Sig (64B)`.
- **Replica Execution:** Verifies Ed25519 signature, `Epoch == Current`, `Seq == LastAcked + 1`, commits parameterized SQLite transaction, returns signed `DomainOpAck` (`Acked Sequence`, `State Root Hash`, `Replica PubKey & Sig`).
- **Failover & PITR:** Orchestrator promotes highest contiguous acked replica and increments Generation Epoch (split-brain barrier). PITR replays chained mutating operations over a baseline snapshot.

### SECTION 9: INTEGRATION WITH THE 2D OWNERSHIP MATRIX

- `draft` -> Local edge SQLite cache; queued for outbound RPC over any active transport.
- `uploaded` -> Validated by Boa/Wasm hooks on Primary, streamed as Mutating Domain Op to Replicas, confirmed via ACK quorum.
- `downloaded` -> Primary grants signed Exclusive Write Lease with TTL (replicated as a Mutating Domain Op to standbys); offline edits tracked via append-only op-log + `sync_pending` flag.
- `discarded` -> Synchronized soft-delete propagated via Domain RPC to Primary and replicated to standbys.

### SECTION 10: DECLARATIVE SYSTEM CONFIGURATION SPECIFICATION (`textproto`)

```protobuf
# Kosh Node Core Configuration Specification
# Format: Protocol Buffer Text Format (textproto)

node_identity {
  node_id: "ed25519_pub_7f8c1a93b45e82d0184c2f10b7a42189d"
  organization_id: "org_enterprise_alpha"
  designated_role: PRIMARY_NODE
  friendly_name: "Headquarters Primary Node"
}

# Transport Layer Policies & Ordering
transport_config {
  allowed_modes: [
    MODE_LOCAL_P2P,
    MODE_APP_BLE,
    MODE_LOCAL_TUNNEL,
    MODE_PUBLIC_TUNNEL
  ]
  enforce_privacy_order: true
  handshake_timeout_ms: 3000
  keepalive_interval_sec: 15

  local_p2p {
    enable_mdns: true
    mdns_service_name: "_kosh._tcp.local."
    enable_udp_broadcast_probe: true
    probe_port: 42424
    listen_port: 42425
  }

  application_ble {
    service_uuid: "0000KOSH-0000-1000-8000-00805F9B34FB"
    l2cap_psm: 4097
    preferred_mtu: 512
    allow_gatt_fallback: true
  }

  local_tunnel {
    server_address: "kosh-relay.internal.lan:8443"
    auth_token_env: "KOSH_INTERNAL_RELAY_KEY"
  }

  public_tunnel {
    gateway_url: "wss://tunnel.koshcloud.com:443"
    enable_zero_knowledge_forwarding: true
    keepalive_interval_sec: 10
  }
}

# SaaS Managed Replication & HA Standby
saas_replication {
  is_cloud_managed: true
  replication_strategy: MUTATING_DOMAIN_OPERATIONS
  required_ack_quorum: 1
  ack_timeout_ms: 2500

  replica_targets: [
    {
      replica_id: "kosh_repl_zone_b_01"
      endpoint: "tls://repl-b.koshcloud.com:9443"
      transport_mode: MODE_PUBLIC_TUNNEL
      max_unacked_ops: 256
    }
  ]

  lease_policy {
    default_ttl_seconds: 3600
    fail_closed_on_network_loss: true
  }
}
```

### SECTION 11: IMPLEMENTATION ROADMAP & ENGINEERING PHASING

1. **Phase 1: Transport Core & Local Discovery** — `KoshTransportDriver` trait, KFP framing, `mdns-sd` + directed UDP subnet probing, `Noise_IK` + ChaCha20-Poly1305.
2. **Phase 2: Application-Level BLE Driver** — `btleplug`/OS L2CAP shims, Android NDK & iOS CoreBluetooth Capacitor bridges, L2CAP CoC with GATT fallback.
3. **Phase 3: Tunnel Multiplexers & Policy Engine** — Pure-Rust Yamux relays, STUN/ICE UDP hole punching, privacy-ordered selector with `textproto` config.
4. **Phase 4: Mutating Domain Op Replication & SaaS Orchestration** — `MutatingDomainOp` & `DomainOpAck` wire contracts, monotonic epoch failover coordinator, 1:1 DB + Git microVM orchestrator.
