# Software Distribution and Licensing Strategy

- **Notebook:** Kosh (Chat #9)
- **Date:** Oct 20, 2026
- **URL:** https://gemini.google.com/app/a621c53db3f87cbd
- **Turns:** 1 user / 1 model
- **Canvas Docs:** 0

---

## User

I want to distribute the software in such a way:

1. For airgapped systems, there are .apk, .dmg, .exe, .deb and a cli binary etc available which they can install directly on their machine to set it up as a kosh machine.
2. For internet users, there are app store, play store, apt, etc channels available, through which a shell which can help with licensed users setup is installable. Through this shell, they can apply for a kosh license with a form + some marketing screen. On human reviewed activation of their license, the rust binaries for the platform will be downloaded by the shell and the kosh functionality will be bootstrapped by an automation.

---

## Gemini

Splitting Project Kosh’s distribution into a **Fat Air-Gapped Bundle** and a **Thin Online Bootstrapper Shell** aligns with the Dual-Track strategy—protecting your core Rust IP from casual reverse-engineering on public app stores while providing a high-touch onboarding funnel for System Integrators (SIs) and enterprise buyers.

However, moving to a two-stage "download-and-execute" model on public channels introduces specific OS-level security blocks (especially on iOS and Android) that must be navigated carefully.

## 1. Track 1: The Air-Gapped "Fat Binary" Distribution

For sovereign, defense, or regulated PSU environments where external internet egress is impossible, the installer must be completely self-contained.

- **Packaging & Payload:** Direct builds (`.apk`, `.dmg`, `.msi`/`.exe`, `.deb`, and a static musl/glibc CLI binary) containing the full **100% Rust Control Plane** (`swc`, `boa_engine`, `wasmtime`, `git2`, SQLite) alongside the pre-compiled **Capacitor + React Web** frontend.
- **Genesis State Bundling:** Because the machine cannot reach a licensing or bootstrap server, the binary embeds a compressed seed archive of the default ERP repository (the 13 core screens, default `textproto` schemas, and standard `koshEndowments` libraries). On first boot, the Rust binary extracts this into `/repos/system.git` and initializes the local SQLite file.
- **Offline Cryptographic Licensing:** To prevent unauthorized copying of the air-gapped binary, the node starts in a locked state and displays a hardware-bound **Machine Fingerprint QR Code** (or text string). The admin scans this with an external phone, submits it to your team, and receives a cryptographically signed **Ed25519 License File (`.koshlic`)** or signed QR code to scan back into the air-gapped machine, unlocking the local control plane.

## 2. Track 2: The Internet "Thin Shell" & Human-in-the-Loop (HITL) Bootstrapper

Using public channels (`apt`, `brew`, Windows Winget, Play Store, App Store) as a lead-capture and provisioning funnel turns the installer itself into a gated qualification pipeline.

```
[Public Store / APT] ──► [Thin Shell Installed] ──► [Marketing + License Form]
                                                               │
   ┌─────────────────── [Human Review & Approval] ◄────────────┘
   │
   ▼
[Signed Entitlement Token Issued] ──► [Shell Pulls Rust Core / Wasm + Default Git Repo] ──► [Kosh Bootstrapped]
```

### The 4-Stage Provisioning Lifecycle:

1. **The Lightweight Shell:** The initial install contains only the Capacitor/React UI shell (or a lightweight CLI wrapper for `apt`) displaying an interactive showcase of Kosh's architecture and an application form (Company Name, SI Partner Status, Expected Node Role, Use Case).
2. **Cryptographic CSR Generation:** When the user submits the form, the shell generates an **Ed25519 keypair** in the device's secure enclave/keystore and sends the **Public Key** along with the form payload to the Kosh Licensing Server.
3. **Human Review & Activation:** Your team reviews the application in your internal Kosh CRM. Upon approval, your backend signs an **Entitlement Certificate** bound to the user's Public Key and pushes a notification (or updates the polling status) to the waiting shell.
4. **Automated Binary & Genesis Bootstrap:**
  - The shell uses the Entitlement Certificate to authenticate against your private release CDN.
  - It downloads the platform-specific Rust control plane binary, verifies its **SHA-256 checksum** and **Ed25519 release signature**, and executes the local setup automation.
  - Finally, the newly awakened Rust binary clones the genesis `.git` repository containing the 13 core ERP screens and initializes the 1:1 SQLite database.

## 3. Critical OS & Store Policy Constraints (And How to Solve Them)

While this two-stage binary download works natively on **Linux (`apt`), Windows (`.exe`), and standalone macOS (`.dmg`)**, public mobile and desktop app stores strictly prohibit downloading and executing native compiled machine code post-installation.

| Platform / Channel | Store Policy on Downloading Rust Binaries | The Kosh Architectural Workaround |
| --- | --- | --- |
| **Linux (`apt`) / CLI** | **Allowed.** Complete freedom to pull and set up `systemd` daemons and native binaries. | None needed. The `apt` package installs `kosh-bootstrap`, which fetches the `koshd` Rust daemon upon license activation. |
| **Windows / macOS Direct** | **Allowed.** Signed `.exe` and notarized `.dmg` apps can download and spawn child binaries inside user space (`AppData` / `Application Support`). | Ensure the downloaded Rust binary is also code-signed with your Apple Developer ID / Microsoft Authenticode so OS gatekeepers don't quarantine it on launch. |
| **Apple App Store (iOS / macOS)** | **Strictly Banned.** Guideline 2.5.2 forbids downloading or executing native binaries, `.dylib`s, or dynamic executables after install. | **Compile Rust into the Shell, Gate the Genesis Repo:** Ship the compiled Rust static library (`.a`) inside the App Store binary, kept dormant without a cryptographic license. Upon human approval, the shell downloads the **encrypted Genesis `.git` bundle** (the 13 TSX screens, `textproto` schemas, and JS hooks), which Apple permits under interpreted/sandboxed configuration rules. |
| **Google Play Store (Android)** | **Banned.** Play Store policy prohibits downloading executable native code (`.so` files or ELF binaries) from external servers. | **Use Play Feature Delivery or Gate the Genesis Repo:** Either bundle the JNI Rust `.so` library in the base APK (unlocked via the license key) and download the Genesis `.git` repo on activation, or use **Google Play On-Demand Dynamic Feature Modules** so the native library is served via Google's own CDN once your backend flips the user's license flag. |

## 4. Securing the Bootstrap Automation

To ensure an attacker cannot simply copy a licensed user's downloaded Rust binary onto an unlicensed machine:

- **Hardware-Bound Certificates:** When the human reviewer approves the license, the issued certificate should bind the user's `Node_ID` (Ed25519 Public Key) to the specific `Org_ID`.
- **Startup Verification:** Every time the Rust control plane boots, it checks the local cryptographic license signature against the OS hardware UUID and its local private key. If the binary is copied to another machine, signature verification fails and the control plane drops back to the licensing request screen.
- **Transport Layer Tie-In:** That exact same Ed25519 certificate issued during human approval becomes the node's cryptographic identity for **Noise Protocol (`Noise_IK`)** handshakes across your P2P, BLE, and Public Tunnel relays.

Would you like to design the exact state-machine and schema for this **License & Provisioning Engine** (so you can run the human review workflow inside a Kosh instance itself), or focus on the desktop daemon (`systemd`/`launchd`) bootstrap scripts first?
