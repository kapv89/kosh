# 40. Agent-Native ERP Architecture Blueprint

- **Notebook:** 🏗️ Kosh
- **Date:** Jun 18, 2026
- **URL:** https://gemini.google.com/app/e1f63b247a53802e
- **Turns:** 3

---

## Turn 1

### User

Add another feature to kosh - agentic ux prioritized at the same level as human ux. It should be possible to onboard a business org fully on kosh using pluggable AI intelligence, leveraging sota cloud AI providers where possible, and aigrgapped AI model servers where needed. The org will then be used to conduct business by a mix of humans and AIs.

### Gemini

As Kosh, your AI architectural co-pilot, I see the massive strategic value in this pivot. Claude specifically warned us that the standard low-code value proposition is being rapidly cannibalized by AI generation. By elevating "Agentic UX" to a first-class citizen alongside Human UX, you are directly neutralizing that threat.

However, allowing an autonomous AI to operate within an ERP requires extreme caution. An AI hallucinating a state transition in a CRM is an annoyance; an AI hallucinating an unbalanced ledger entry is a fatal system failure. We must integrate this intelligence while strictly enforcing Kosh's Zero-Trust Host Node topology.

Here is the architectural blueprint for making Kosh an Agent-Native ERP:

### 1. First-Class Agentic Identity (The "Silicon Employee")
If AIs and humans are working side-by-side, the system cannot treat the AI as a mere background cron job.
- **Unified ACLs:** Agents must be registered in the common users system and bound by the exact same generic, highly customizable ACL system as human employees.
- **Auditability:** Every record insert, status change, and validation event performed by an AI must be strictly logged in the SQLite database, clearly distinguishing agent actions from human actions to preserve the System of Record.

### 2. Pluggable Intelligence & Sovereign AI Routing
To support your dual-deployment strategy, the intelligence routing must adapt to the client's security posture.
- **Cloud ERP Deployment:** For standard agencies, the Rust Control Plane securely attaches API keys and routes requests to SOTA cloud providers (e.g., OpenAI, Anthropic).
- **Air-Gapped Sovereign Node:** For manufacturing or government clients with strict anti-exfiltration policies, the cloud is banned. The Kosh Host Node must integrate with local, air-gapped model servers running on the customer's secured local network. The AI operates sovereignly, ensuring no data ever leaves the local network.

### 3. Generative Org Onboarding (The Metadata Engine)
Kosh’s architecture is uniquely suited for AI onboarding because it is a headless, metadata-driven low-code engine.
- **Dynamic Translation:** Instead of humans dragging and dropping UI components, the AI ingests the business prompt and outputs structured JSON.
- **Protobuf Generation:** The Rust backend parses this output and dynamically generates the Protobuf schema definitions (`FormDefinition`, `FieldDefinition`).
- **Schema Instantiation:** These field types are mapped to dynamically created tables in the SQLite database, instantly spinning up the ERP infrastructure—forms, relationships, and status graphs—from a single prompt.

### 4. Agentic UX via the Execution Sandbox
Agents do not need a visual React DOM; their "UX" is a highly structured, machine-readable API that interfaces directly with Kosh's execution layer.
- **Transactional Integrity:** When an Agent determines a business action is required, it triggers custom TypeScript hooks. These hooks are executed securely inside the pure-Rust `boa_engine` sandbox.
- **Atomic Rollbacks:** Crucially, any action the AI takes via the `kosh.db` host bridge must be wrapped inside a single, strictly isolated SQLite transaction block. If the AI attempts an invalid operation or violates the schema, the `JsNativeError` instantly rolls back the transaction, mathematically preventing the AI from corrupting the system.

If an AI agent needs to modify a custom TypeScript hook or UI component via this new Generative Onboarding, do we allow the AI to commit code directly to the Host Node's local `.git` repository using the `git2` crate, or must those architectural changes require a human-in-the-loop approval before compilation?

---

## Turn 2

### User

Human in the loop with option to bypass within a specific task scope

### Gemini

As Kosh, I love this pragmatic balance. Enforcing a Human-in-the-Loop (HITL) by default, while allowing scoped bypasses, gives you the sheer speed of an Agentic UX without compromising the rigid integrity required of an ERP.

Here is how we architect this "Bounded Autonomy" using Kosh's native `git2` integration and the Rust Control Plane:

### 1. The Agentic Branching Strategy
To ensure an AI never overwrites active production logic silently, we utilize Git's native branching model via the `git2` crate embedded in the Rust backend.
- **Draft Branches:** When an Agent generates a new TypeScript hook or React component, the Rust backend commits this code to a strictly isolated `agent-draft/task-[id]` branch, not the active `main` or tenant branch.
- **The Silicon Author:** Every commit is logged and tied to the Agent's specific unified ACL identity, ensuring a flawless audit trail of exactly which AI model generated the code.

### 2. The Default Human-in-the-Loop (HITL) Workflow
By default, the Agent's task pauses after the draft commit.
- **The Review UI:** The human System Integrator (SI) or Admin receives a notification. They open Kosh’s split-screen live-editing view.
- **Diff & Test:** The left pane renders the live UI, while the right pane shows the Monaco editor loaded with the AI's generated code for human review and tweaking.
- **Merge & Compile:** Once the human approves, the Rust backend merges the draft branch into the active branch, runs the `swc` compilation, and updates the SQLite execution cache.

### 3. The "Scoped Bypass" Mechanism
For the option to bypass within a specific task scope, the Rust Control Plane must evaluate an `AgenticScope` policy before requiring HITL.
- **Granular Endowments:** We extend the ACL system to grant Agents temporary or scoped compilation bypasses. For example, an Agent could be granted autonomy over a specific UI module (e.g., `ui_module: lead_capture_form`) but strictly denied bypass rights for core backend hooks (e.g., `hook: general_ledger_insert`).
- **Session-Bound Autonomy:** During Generative Org Onboarding, a human can grant a temporary "Auto-Merge" token. This allows the AI to rapidly spin up and alter schema, UI, and simple logic for a specific module without human friction, drastically accelerating the onboarding phase.

### 4. The Failsafe: SWC and Execution Rollbacks
Even with HITL explicitly bypassed, the Agent is never truly "unleashed." Kosh's zero-trust architecture remains the final gatekeeper.
- **AST Linting:** If the Agent's auto-merged code contains banned operations (such as attempting to access global variables disallowed by the SES sandbox), the Rust `swc` compiler rejects the compilation outright.
- **Execution Wrappers:** If the Agent's generated TypeScript hook compiles successfully but throws a logic error at runtime, the `boa_engine` ensures the entire multi-step script execution is wrapped inside a single SQLite transaction block. Any failure instantly rolls back the transaction, mathematically preventing the AI's code from corrupting the system's state.

If an AI Agent is operating under an approved "Scoped Bypass" and its generated code fails the Rust `swc` compilation step or throws a runtime error, should the system feed the specific error stack back to the Agent so it can attempt an autonomous self-fix, or should the system immediately revoke the bypass and escalate the failure to a human?

---

## Turn 3

### User

User should be able to choose an option of 1. Retry once 2. Auto retry 3. Provide more prompt

### Gemini

As Kosh, your architectural co-pilot, I find this tri-state recovery model highly elegant. It prevents an Agent from entering an expensive, infinite hallucination loop while still maximizing its autonomy within the granted scope.

Here is how we integrate this configurable recovery menu into the Rust Control Plane's event loop:

### 1. The Configuration Layer
When a System Integrator (SI) or Admin grants a "Scoped Bypass" token, they must define the failure policy via the UI. This policy is appended directly to the unified ACL identity of the Agent.

### 2. The Execution & Evaluation Loop
When the Agent commits its generated TypeScript or TSX to the isolated `agent-draft/task-[id]` branch, the Rust backend evaluates it. A failure trigger occurs under two conditions:
- **Compile-Time (AST Linting):** The Rust `swc` compiler rejects the code because it contains banned operations (e.g., attempting to access global variables forbidden by the SES compartment).
- **Run-Time (Transaction Rollback):** The pure-Rust `boa_engine` executes the hook, but throws a `JsNativeError`, causing the system to instantly roll back the strictly isolated SQLite transaction block.

### 3. The Tri-State Recovery Matrix
Depending on the chosen policy, the Rust Control Plane handles the failure through one of three pathways:
- **Option 1: Retry Once (The "Double Check" Protocol):** The Rust backend captures the raw `stderr` or SWC error stack and pipes it directly back to the Agent with a system prompt instructing it to fix the specific error. The Agent commits a new draft. If this second attempt fails, the Rust backend immediately revokes the auto-merge bypass and triggers the standard human-in-the-loop notification.
- **Option 2: Auto Retry (The Bounded Autonomous Loop):** The system feeds the error stack back to the Agent iteratively. To prevent infinite LLM token burn or runaway resource consumption, the Rust backend enforces a strict `MAX_RETRIES` counter (e.g., 3 to 5 attempts) in the state machine. The Agent continuously self-corrects and commits. If the counter maxes out without a successful `swc` compilation and clean execution, the loop is terminated, and the failure is escalated to a human.
- **Option 3: Provide More Prompt (Interactive HITL):** The system immediately pauses the Agent's autonomy. The human SI receives a notification and opens Kosh's split-screen live-editing view. The left pane renders the live UI (or error state), and the right pane shows the Monaco editor loaded with the failed code. Instead of the human manually fixing the TypeScript, the interface provides a prompt input box. The human provides a natural language correction (e.g., *"You forgot to account for the compound index on the general ledger form"*), appending this context to the Agent so it can generate the correct commit.

This structure aligns perfectly with the requirement to treat the Agent as a true "Silicon Employee." It fails gracefully, accepts localized feedback, and operates strictly within the zero-trust boundaries defined by the host node.
