# Android Tethering Network Architecture Explained

- **Notebook:** Kosh (Chat #16)
- **Date:** Sep 6, 2026
- **URL:** https://gemini.google.com/app/eb92be3d3283f2d0
- **Turns:** 3 user / 3 model

---

## User

When I turn on tethering in an android phone, is the source phone and the other connected peers part of the same network?

---

## Gemini

Yes, the source Android phone and all connected peers are part of the same local network (LAN).

- **The Phone as Gateway/Router:** When you enable Wi-Fi hotspot or USB/Bluetooth tethering, Android provisions a local network interface (typically `wlan1`, `ap0`, or `rndis0`) and runs a local DHCP and DNS server (via `dnsmasq` or Android’s internal network stack).
- **IP Addressing:** The phone assigns itself a private IP address on that subnet (most commonly `192.168.43.1` on standard Android builds) to serve as the default gateway, while assigning addresses in the same subnet (e.g., `192.168.43.x/24`) to connected clients.
- **Direct Peer-to-Host Communication:** Connected peers can communicate directly with the host phone over local sockets (TCP/UDP) using the phone's gateway IP address.

### Client-to-Client Isolation Caveat

While peers can reliably talk to the host phone, communication *between* two connected clients (peer-to-peer over the hotspot) depends on the device vendor's configuration:

- Many stock and AOSP-based ROMs permit intra-BSS traffic (peer-to-peer client traffic).
- Some OEM skins or carrier-locked firmware enable **AP Isolation** (client isolation) by default via `iptables` rules to prevent connected devices on the hotspot from discovering or communicating directly with each other.

---

## User

How is it in devices connected via bluetooth? Can multiple kosh workers connect to the same kosh primary via bluetooth?

---

## Gemini

Yes, multiple worker nodes can connect to the same primary node over Bluetooth, but how that functions depends on whether you are using **OS-level Bluetooth Tethering (PAN)** or **Direct Bluetooth Low Energy / RFCOMM (Application Layer)**.

### 1. OS-Level Bluetooth Tethering (Bluetooth PAN / BNEP)

- **Network Topology:** When an Android or iOS device acts as a Bluetooth tethering host, it implements the Bluetooth **PAN-NAP (Network Access Point)** profile over BNEP (Bluetooth Network Encapsulation Protocol).
- **IP Addressing:** Just like Wi-Fi tethering, the primary node assigns an IP subnet (often under a virtual bridge or `bt-pan` interface) and allocates IP addresses to joined clients. Both the primary host and connected peers reside on that same local IP subnet.
- **Multiple Connections:** The underlying Bluetooth Classic Piconet protocol technically supports up to 7 active concurrent client devices connected to one master. In practice, however, stock Android and iOS implementations often limit concurrent PAN tethering connections to a single active client, or throttle heavily if multiple connect.

### 2. Application-Level BLE / RFCOMM (Kosh Track B Protocol)

For Kosh’s Track B architecture—where the mobile primary node orchestrates field workers via localized tunnels without requiring OS-level network sharing:

- **Multi-Client Support:** A mobile primary node running Kosh's Rust control plane can advertise GATT services or L2CAP/RFCOMM channels. Multiple worker nodes can establish concurrent peer-to-peer data channels to the single primary hub simultaneously.
- **No Subnet / IP Layer Needed:** In this mode, workers are not joining an OS-level IP network. Instead, they stream serialized Domain RPC payloads or chunked Write-Ahead Log (WAL) fragments directly over point-to-point Bluetooth transport sockets.
- **Bandwidth Limits:** Bluetooth Classic (EDR) tops out around 2–3 Mbps, and BLE tops out around ~1–2 Mbps in real-world conditions. While this throughput is too constrained for streaming large files, it is well suited for Kosh’s compressed binary Domain RPC payloads.

---

## User

Explain Application-Level BLE in more detail

---

## Gemini

**Application-Level Bluetooth Low Energy (BLE)** in Kosh refers to using BLE directly within the application's pure-Rust control plane as a point-to-point data transport, rather than relying on OS-level network sharing (like Bluetooth PAN or Wi-Fi tethering).

Instead of delegating connection management to mobile operating system network stacks, Kosh uses GATT (Generic Attribute Profile) services or L2CAP credit-based connection-oriented channels to stream Domain RPCs and synchronization data between nodes off the public web.

### 1. Architectural Topology: Peripheral vs. Central

In Track B mobile deployments, Kosh assigns distinct BLE roles based on the node hierarchy:

- **Primary Node (GATT Server / Peripheral):** The mobile device (such as an iPhone or Android phone) acting as the authoritative sovereign primary advertises custom 128-bit UUID services. It manages concurrent connection intervals, receives inbound RPC mutations from workers, and sequences state transitions.
- **Worker / Edge Nodes (GATT Clients / Centrals):** Satellite devices (field tablets, handheld terminals) scan for the primary node’s advertised service UUID. Once paired via local out-of-band key verification, they open dedicated communication channels directly to the primary.

### 2. Transport Primitives: GATT vs. L2CAP CoC

Application-level BLE in Kosh can be driven via two primary mechanisms:

- **GATT Characteristics (Chunked Streaming):**
  - The primary node exposes distinct characteristics for **Inbound RPCs** (Write Without Response / Write With Response) and **Outbound Events / Sync** (Indications / Notifications).
  - Because the default BLE Maximum Transmission Unit (MTU) can be as small as 23 bytes (yielding ~20 bytes of usable attribute payload), the Rust control plane performs an **MTU Exchange** at connection setup to negotiate sizes up to 512 bytes.
  - Payloads larger than the negotiated MTU are segmented by a thin application-layer framing protocol (adding sequence counters and end-of-frame markers) and reassembled in memory on the receiving node.
- **L2CAP Connection-Oriented Channels (CoC):**
  - Bypasses the GATT attribute table overhead entirely, opening a direct, bi-directional, stream-like socket between devices.
  - Provides native flow control via credit-based packet sequencing, making it significantly faster and less CPU-intensive for larger binary payloads.

### 3. Integration with the Kosh Core Stack

Application-level BLE maps directly into Kosh’s zero-trust execution and data model:

- **Domain RPCs over Raw Database Sync:** Rather than attempting to push large relational tables over narrow BLE bandwidth, edge workers stream compressed binary Domain RPCs (e.g., serialized via Protocol Buffers, CBOR, or FlatBuffers). Commands like updating a record status compress down to tens of bytes, fitting comfortably inside 1–2 BLE packets.
- **2D Ownership Transitions:** When a field worker submits an offline edit, the RPC payload is pushed over BLE to move the record state from `draft` to `uploaded` on the primary. The primary executes the transaction within its local SQLite instance, validates it via the `boa_engine` TypeScript hooks, and signals a status update back to the client.
- **Bypassing OS Network Layers:** No IP addresses, routing tables, DNS, or gateway configurations are created. The mobile host does not need hotspot or tethering modes turned on, leaving the standard cellular and Wi-Fi radios unencumbered and avoiding carrier restrictions on tethering.

### 4. Operating System Constraints & Mitigations

- **iOS Background Throttling:** When an iPhone primary node enters the background, iOS aggressively throttles BLE throughput and connection interval latency. CoreBluetooth background execution modes (`bluetooth-peripheral` and `bluetooth-central`) must be declared, and sync tasks must align with opportunistic system wakeups (via `BGTaskScheduler`).
- **Android Peripheral Stability:** Android devices vary widely in BLE chipsets and firmware support for multiple concurrent peripheral connections. While modern hardware supports 4 to 7 active links, connection parameters (connection interval, slave latency, supervision timeout) must be explicitly managed by the control plane to avoid connection drops.
- **Mutual Authentication & Encryption:** Because communication occurs over an open wireless medium, Kosh uses out-of-band key exchanges (such as ephemeral QR code scans during device onboarding) to cryptographically seal the payload before it hits the BLE radio, ensuring zero-trust isolation even if BLE link-layer encryption is compromised.
