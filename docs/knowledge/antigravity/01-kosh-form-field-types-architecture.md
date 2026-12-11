# Project Kosh — Form Field Types Architecture & Rationale (`formv2`)

- **Author:** Antigravity (Architectural Proposal)
- **Date:** December 8, 2026
- **Companion Type Specification:** [`docs/knowledge/antigravity/formv2.ts`](./formv2.ts)
- **Baseline Reviewed:** [`spec/form.ts`](../../../spec/form.ts) (v1), [`docs/knowledge/gemini-notebook/00-kosh-model-redesign.md`](../gemini-notebook/00-kosh-model-redesign.md), [`docs/knowledge/gemini-notebook/README.md`](../gemini-notebook/README.md)

---

## 1. Executive Thesis: Why the Field Type System Determines Kosh's Addressable Market

Kosh is not a narrow vertical SaaS — it is a **sovereign, local-first, zero-trust, agent-native ERP/CRM platform** built on:
- **1:1 SQLite per organization** (WAL + FTS5 + statically linked `sqlite-vec`),
- **1:1 Embedded `.git` repository per organization** (`.textproto` schemas, hooks, and SES React TSX UIs),
- **Pure-Rust control plane** (`boa_engine` TS hooks, `wasmtime` Rust HPC hooks, `swc` AST verification),
- **Offline-first multi-mode transport** (Local P2P, BLE L2CAP CoC, Intranet LAN, Blind Cloud Relay),
- **Unified Status-State & Recursive Fractal Lease Topology** (`StatusNode.state: DRAFT | UPLOADED | DOWNLOADED | DISCARDED`, with Level $n+1$ sub-graphs nested strictly inside `DOWNLOADED` statuses).

In a programmable ERP/CRM, **the field type system is the grammar of business reality**. If the type system is too thin (e.g., only strings, floats, and JSON), every implementation has to reinvent financial rounding, units of measure, checksum validation, offline blob references, reference snapshots, and DPDP privacy rules inside ad-hoc hooks — creating bugs and breaking interoperability across modules and Silicon Employees. Conversely, if the type system is bloated with overly narrow industry fields (e.g., `blood_pressure_systolic` or `container_tare_weight`), the core engine becomes rigid and unmaintainable.

The sweet spot is a **complete, orthogonal algebra of 48 field types organized into 10 categories**, paired with **cross-cutting field governance metadata** (`fieldNumber`, `indexing`, `privacy`, `acl`, `ui`) and **arbitrary-depth compositional containers** (`struct`, `list`, `union`). Together, these unlock virtually every real-world business vertical — Finance & Double-Entry Books of Account, Cold-Chain & Freight Logistics, Manufacturing/MES/BOM, CRM/Sales/Support, Pharma/Healthcare/GxP, Construction/Field Service/GIS, HR/Payroll, Indian PSU & Statutory Compliance (GST, PAN, e-Way Bill, GeM, CVC, Companies Act Rule 3(1), DPDP 2023), Legal/Procurement, IoT Telemetry, and Agentic AI RAG — without bloating the Rust control plane.

---

## 2. The Five First-Principles Inclusion Criteria

Every field type proposed in [`docs/knowledge/antigravity/formv2.ts`](./formv2.ts) earned first-class status by passing at least one of five strict architectural tests:

1. **Distinct Arithmetic, Ordering, or Wire Semantics:** Does it fail if modeled as a plain `string` or IEEE-754 `float`? *(Examples: `decimal`, `money`, `percent`, `quantity`, `datetime` with timezone, `duration`, `period`, `vector`.)*
2. **Offline-First / Sync-Budget Safety:** Does naive modeling break SQLite WAL, BLE L2CAP CoC sync, or offline record readability? *(Examples: lazy-resolved `ResourceRef` carrying `ResourceId (string) | Uint8Array` so lightweight IDs propagate across the peer chain and raw bytes stream from the Primary Node only when fetched for display/processing; offline-safe `auto_number` allocation strategies; `snapshotMode: 'frozen_on_write' | 'refresh_on_sync'` on `refer_one`/`refer_many`.)*
3. **Deterministic Validation & Statutory Integrity:** Does validating it natively in Rust/Boa eliminate whole classes of enterprise compliance bugs? *(Examples: `identifier` with built-in GSTIN/PAN/ISO-6346/IBAN/VIN checksums; `signature` binding Ed25519/DSC/eSign digests to exact record hashes; `enum` with immutable option IDs.)*
4. **Native Hardware, UX, or AI Engine Integration:** Does it directly wire into Capacitor mobile hardware, SQLite extensions, or Kosh's zero-trust runtime? *(Examples: `barcode` with GS1 pharma parsing, `geo_point`/`geo_shape`, `principal` for Human/Silicon Employee/Bot Ed25519 actors, `vector` for `sqlite-vec`.)*
5. **Strict Separation of Storage Type vs. Field Property:** UI affordances and governance rules must NOT masquerade as field types. *(Example: v1's `search` field type is retired and replaced by `indexing.fullTextSearch: true` on any field; v1's plaintext `password` is replaced by envelope-encrypted `secret` + field-level `privacy: FieldPrivacyConfig`.)*

---

## 3. Critical Critique of `spec/form.ts` (v1) → Upgrades in `docs/knowledge/antigravity/formv2.ts`

| Area | `spec/form.ts` (v1) Limitation | `docs/knowledge/antigravity/formv2.ts` Redesign | Business Impact |
|---|---|---|---|
| **Controlled Choices** | No `enum` / `multi_enum` / `rating` at all | Added `enum`, `multi_enum` (with immutable option `id` + rename-safe `label` + semantic color), and `rating` | Eliminates free-text typos in 80% of ERP/CRM workflows (priority, GST slabs, inspection verdicts, NPS, APAR scores). |
| **Financial & Exact Math** | `currency: bigint` (no ISO currency code, no scale); `float: number` (IEEE-754 drift) | Split cleanly into `integer` (`Int64`), `float` (`Float64`), **`decimal`** (exact unscaled `Int64` + `scale`), **`money`** (`amountMinor` + `scale` + `currency` + frozen `baseCurrencySnapshot`), and **`percent`** (exact basis points `Int64`) | Zero floating-point drift (`0.1 + 0.2`) in GST invoices, multi-currency FX settlements, BOM costs, interest calculations, and Companies Act trial balances. |
| **Units of Measure** | Naked numbers (`float` / `integer`) | Added **`quantity`** (`amount: DecimalValue`, `unit`, `dimension`) | Prevents unit-confusion disasters (`°C` vs `°F` in pharma cold-chain, `kg` vs `MT` in freight, `mg` vs `mL` in labs, `kWh` vs `MW` in energy). |
| **Media & Lazy Peer-Chain Resolution** | `value: string \| Uint8Array` (right core idea: `string` = Primary storage Resource ID propagated across peers, `Uint8Array` = materialized bytes on fetch/capture — but lacked filename, MIME type, size, and integrity digest) | Preserved **`ResourcePayload = ResourceId (string) \| Uint8Array`** inside a lightweight **`ResourceRef`** envelope (`data: ResourceId \| Uint8Array`, optional retained `resourceId`, `contentHash`, `mimeType`, `sizeBytes`, `filename`) + media-specific metadata (`ImageValue`, `PdfValue`, `AudioValue`, `VideoValue`) | Preserves cheap peer-chain propagation of `ResourceId` and on-demand `Uint8Array` streaming from Primary Node to the requesting node, while enabling UIs to display file metadata and verify byte integrity over multi-hop peers before/after fetching. |
| **Cryptographic Signatures** | `signature: string \| Uint8Array` (raw image/text) | Rich **`SignatureValue`** supporting `ed25519_kosh_attestation`, `handwritten_ink_plus_hash`, `x509_dsc`, and `aadhaar_esign` bound to `signedPayloadHash` + `signerPrincipalId` | Legally enforceable under India's IT Act Sec 3/3A, GxP/21 CFR Part 11 pharma audits, and port customs handoffs. |
| **Security & Secrets** | `password: string` (plaintext hazard); no PII tags | Retired `password`; added envelope-encrypted **`secret`** (`XChaCha20-Poly1305` / `AES-256-GCM`) + universal `FieldPrivacyConfig` (`piiClassification`, `delegableToSubPrimary`, `maskPattern`) | Directly enforces DPDP Act 2023/2025, CERT-In guidelines, and Fractal Sub-Primary PII isolation (`#12`). |
| **Search** | `search: string` as a data field type | Retired `search` field type; added universal **`indexing: { btree, unique, fullTextSearch, vectorIndex }`** | Searchability is an index property on any text/rich-text/PDF/identifier field, not a column type. |
| **Temporal Modeling** | `month: bigint`, `week: bigint` (ambiguous ints); no timezone-aware `datetime`; no `duration`; untyped `range` | Replaced with **`date`** (`IsoDate`), **`time`** (`IsoTime`), **`datetime`** (`utcEpochMs` + `timezone` + `rfc3339`), **`timestamp`** (`millis`/`micros`/`nanos`), **`duration`** (ms), **`period`** (`month`/`week`/`quarter`/`fiscal_year` with Indian April FY support!), and typed **`range`** | Supports global scheduling across DST, exact SLA/detention tracking, Indian FY2026-27 accounting periods, and safe inclusive/exclusive intervals. |
| **Relations Offline** | `refer_one: PrimitiveField['value']` (no target form, no offline readability) | Typed **`refer_one`** / **`refer_many`** (strict or polymorphic `targetFormIds[]`, `snapshotMode: 'frozen_on_write' \| 'refresh_on_sync' \| 'live_only'`, `onDelete`) + **`lookup`** + **`rollup`** + **`principal`** | Offline workers see Customer/BoL details without syncing the entire database; historical invoices freeze product/tax snapshots immutably. |
| **AI & Dynamic Data** | No vector or JSON support | Added **`vector`** (`sqlite-vec` Float32 embeddings with `dimensions`, `metric`, `sourceFieldKeys`), **`json`** (schema-validated), and passive **`code`** (syntax-highlighted config/query/template snippets) | Makes local offline RAG, duplicate detection, Silicon Employee memory, and ITSM/manufacturing config records first-class while keeping executable Kosh scripts strictly separated in Git. |
| **Compositional Algebra** | `struct` + `list` only | Kept arbitrary-depth **`struct`** + **`list`** (upgraded with `uniqueByKeys`, `displayAs: 'table' \| 'cards' \| 'chips' \| 'checklist'`) and added **`union`** (discriminated tagged union) | Unlocks polymorphic business structures cleanly (e.g., `PaymentInstrument = UPI \| NEFT \| LC \| Card`, `TransportLeg = Ocean \| Road \| Air`). |
| **Schema Evolution** | No Protobuf field numbers or soft-archive flags | Added immutable **`fieldNumber`**, **`deprecated`**, **`immutableAfterCreate`**, and **`schemaEpoch`** | Guarantees offline peers replaying older op-logs never corrupt SQLite during rolling schema upgrades. |

---

## 4. Deep-Dive Rationale by Category (All 48 Field Types)

### Category 1 — Identity, Sequencing & Industry Codes (4 Types)
1. **`uuid` (`UuidFieldSpec`):** Immutable primary/correlation identity supporting UUIDv7 (time-sortable for B-Tree locality in SQLite) and ULID. Zero central coordination needed across air-gapped nodes.
2. **`auto_number` (`AutoNumberFieldSpec`):** Human-friendly business numbers (`INV-FY26-00042`, `PO/MUNDRA/0891`). Crucial Kosh innovation: explicit **`allocationStrategy`** separating `node_prefixed_monotonic` (100% offline-safe, zero collisions across disconnected devices) from `primary_monotonic` (gap-free statutory numbering assigned atomically when a record transitions `DRAFT → UPLOADED`, required for GST tax invoices).
3. **`identifier` (`IdentifierFieldSpec`):** First-class checksummed regulatory and industrial codes (`in_gstin`, `in_pan`, `in_hsn_sac`, `in_cin`, `in_ifsc`, `in_eway_bill`, `in_aadhaar_token`, `iso_6346_container`, `iso_iban`, `iso_swift_bic`, `iso_vin`, `iso_imo`, `gln_gtin`, `us_ein`, `eu_vat`, or `custom_regex`). Validating Mod-36 / ISO-6346 / Luhn check digits natively inside Rust prevents silent EDI/ICEGATE/GST filing rejections before data ever leaves the edge device.
4. **`barcode` (`BarcodeFieldSpec`):** Unifies v1's separate `barcode` and `qrcode` into a single symbology-aware capture type (`qr`, `ean13`, `upc_a`, `code128`, `gs1_128`, `data_matrix`, `pdf417`, `aztec`, `rfid_epc`) with optional **GS1 Application Identifier parsing** (automatically extracting GTIN, Batch/Lot, Expiry Date, and Serial Number — mandatory for pharmaceutical serialization, hospital pharmacies, and warehouse WMS).

### Category 2 — Text, Content & Source Code (4 Types)
5. **`text` (`TextFieldSpec`):** Short single-line UTF-8 string (names, titles, SKUs), B-Tree and FTS5 friendly.
6. **`long_text` (`LongTextFieldSpec`):** Multi-line plain text (inspection remarks, customer call notes, rejection reasons) rendered as textarea without markdown overhead.
7. **`rich_text` (`RichTextFieldSpec`):** Structured Markdown or ProseMirror JSON with an engine-maintained `plainTextCache` for offline SQLite FTS5 search. Essential for SOP manuals, tender clauses, clinical notes, legal redlines, and CRM email templates.
8. **`code` (`CodeFieldSpec`):** Strictly **non-executable** formatted text snippet (`sql`, `yaml`, `toml`, `xml`, `json`, `html_template`, `gcode`, `regex`, `shell`, `markdown`, `plain`) with monospace rendering, exact whitespace/indentation preservation, disabled spellcheck/smart-quotes, and optional passive `validateSyntax`. Designed exclusively for business records whose *data* is formal syntax — such as ITSM/SecOps firewall or Kubernetes configs, diagnostic SQL in incident tickets, CNC G-code or PLC recipes on manufacturing work orders, EDI/XML mappings, and customer invoice HTML print templates.
   > **UX Guardrail (Preventing Confusion with Kosh Scripts):** Because Kosh's executable Form Hooks, Org Scripts, and Custom SES UI modules are managed separately in the org's embedded `.git` repository (Screens 8, 9, 12, 13), **the Kosh UI MUST display clear inline messaging around `code` fields** — in the Form Builder palette tooltip, Field Inspector banner, and Record Editor header — stating explicitly: *"Stores passive, non-executable code/config data only. To write executable logic or custom views, use Form Hooks or Org Scripts."*

### Category 3 — Numbers, Exact Decimals, Money & Physical Quantities (6 Types)
9. **`integer` (`IntegerFieldSpec`):** Signed 64-bit integer (`Int64` / SQLite `INTEGER`) for discrete counts (cartons, headcount, retry bounds, sequence numbers).
10. **`float` (`FloatFieldSpec`):** IEEE-754 double (`Float64` / SQLite `REAL`) strictly for continuous scientific/sensor measurements (GPS coordinates, telemetry readings, statistical scores) where binary floating-point approximation is acceptable.
11. **`decimal` (`DecimalFieldSpec`):** Exact fixed-point decimal (`unscaled: Int64` + `scale` + deterministic `roundingMode` e.g., `half_even` banker's rounding). Essential for FX rates (6 decimals), unit prices (4 decimals), chemical/pharma formulations, interest rates, and tax computations where IEEE-754 rounding errors are unacceptable.
12. **`money` (`MoneyFieldSpec`):** Exact minor-unit `amountMinor: Int64` + `scale` + ISO-4217 `currency` + optional frozen `baseCurrencySnapshot` (recording the FX rate and base-currency equivalent at transaction time). Solves multi-currency invoicing, cross-border ocean freight (USD/EUR settled in INR), and immutable audit trails under Companies Act Rule 3(1).
13. **`percent` (`PercentFieldSpec`):** Stored in exact **basis points** (`Int64`, where `10000n = 100.00%`, `1800n = 18.00%` GST, `25n = 0.25%` brokerage). Eliminates both `0.18` vs `18` ambiguity and floating-point drift in commission splits and tax calculations.
14. **`quantity` (`QuantityFieldSpec`):** Exact `DecimalValue` paired with a `unit` and `PhysicalDimension` (`mass`, `temperature`, `length`, `area`, `volume`, `energy`, `power`, `pressure`, `speed`, `count`, `custom`). Unlocks safe unit conversions in Manufacturing BOMs, Cold-Chain Logistics (`°C`/`°F`), Solar/Energy PSUs (`kWh`/`MWh`), Real Estate (`sqft`/`sqm`), and Agriculture (`kg`/`quintal`/`MT`).

### Category 4 — Booleans, Controlled Vocabularies & Scales (4 Types)
15. **`boolean` (`BooleanFieldSpec`):** True/false toggle (with optional tri-state unset for compliance checklists where "not yet answered" must never silently default to `false`).
16. **`enum` (`EnumFieldSpec`):** Single-select controlled vocabulary where SQLite stores immutable option `id` while UI displays `label` + semantic `color`. Renaming a label never requires a SQLite data migration; old options can be marked `deprecated` without breaking historical records.
17. **`multi_enum` (`MultiEnumFieldSpec`):** Multi-select controlled tags (certifications, hazard classes, product categories, skills, compliance flags) with `minSelected`/`maxSelected` constraints.
18. **`rating` (`RatingFieldSpec`):** Bounded numeric/half-step scale (`stars`, `numeric_scale`, `nps`) for vendor scorecards, CSAT/NPS surveys, quality grading, and Indian PSU APAR (1–10) appraisals.

### Category 5 — Temporal, Periods & Typed Intervals (7 Types)
19. **`date` (`DateFieldSpec`):** Timezone-free civil calendar date (`YYYY-MM-DD`) for DOB, invoice date, expiry date, and contract start/end — immune to timezone shift bugs where midnight IST becomes the previous day in UTC.
20. **`time` (`TimeFieldSpec`):** Wall-clock time of day (`HH:MM:SS`) for shift start/end, store opening hours, and daily dispatch cutoffs.
21. **`datetime` (`DateTimeFieldSpec`):** Stores BOTH `utcEpochMs` (for deterministic cross-region sorting & SQLite range queries) AND `timezone` (`IanaTimeZone`) + `rfc3339` so scheduled appointments, flight/vessel ETAs, and court hearings remain accurate across Daylight Saving Time rule changes.
22. **`timestamp` (`TimestampFieldSpec`):** Pure high-precision UTC instant (`millis | micros | nanos` as `Int64`) for IoT sensor events, gate scans, and cryptographic audit logs.
23. **`duration` (`DurationFieldSpec`):** Exact elapsed time in milliseconds (`Int64`) for SLA targets, truck detention hours, machine downtime, labor timesheets, and lease TTLs.
24. **`period` (`PeriodFieldSpec`):** Structured accounting/planning window (`month`, `week`, `quarter`, `fiscal_year`) with `startDate`/`endDate` and configurable `fiscalYearStartMonth` (defaulting to `4` for Indian April–March FYs like `FY2026-27`, or `1` for calendar FYs). Replaces v1's ambiguous `month: bigint` and `week: bigint`.
25. **`range` (`RangeFieldSpec`):** Explicitly typed interval (`min`, `max`, `lowerBound`, `upperBound` inclusive/exclusive) over `integer`, `float`, `decimal`, `date`, `time`, or `datetime`. Powers cold-chain acceptable temperature bands (`[2.0°C, 8.0°C]`), salary bands, leave date ranges, tender bid windows, and pricing tiers.

### Category 6 — Contact, Identity Handles & Geospatial (7 Types)
26. **`email` (`EmailFieldSpec`):** RFC-validated email with optional `allowedDomains` restriction (e.g., `.gov.in` / `.nic.in` for PSU workflows).
27. **`phone` (`PhoneFieldSpec`):** Strict E.164 phone number (`+91...`) + country code + extension + messaging `capabilities` (`voice | sms | whatsapp | telegram`) — directly bridging Kosh CRM and SMS/Telegram/WhatsApp bot webhooks.
28. **`url` (`UrlFieldSpec`):** Protocol-restricted URI (`https | http | mailto | kosh`) preventing `javascript:` injection inside SES UIs.
29. **`handle` (`HandleFieldSpec`):** Platform-typed username/handle (`kosh`, `telegram`, `whatsapp`, `slack`, `github`) — essential for Kosh's Telegram CRM blueprint (`#42`) and chat-ops workflows.
30. **`address` (`AddressFieldSpec`):** Structured global + India-ready postal address (`line1`, `line2`, `landmark`, `localityOrDistrict`, `city`, `stateOrProvince`, `postalCode`, `countryCode`, optional `geoPoint`). Unifies v1's redundant `zip?`/`pin?` into `postalCode` while adding Indian `landmark` and `localityOrDistrict`.
31. **`geo_point` (`GeoPointFieldSpec`):** GPS coordinate (`latitude`, `longitude`, optional `altitudeMeters`, `accuracyMeters`, `capturedAtEpochMs`) for proof-of-delivery, field attendance, cold-chain checkpoints, and utility pole/transformer tagging.
32. **`geo_shape` (`GeoShapeFieldSpec`):** RFC-7946 GeoJSON `LineString | Polygon | MultiPolygon` with cached `areaSqMeters` for warehouse geofences, agricultural farm plots, solar park parcels, delivery corridors, and mining/forestry zones.

### Category 7 — Lazy-Resolved Media Resources, Cryptography & Secrets (8 Types)

> **Peer-Chain Resource Propagation Model (`ResourceId | Uint8Array`):**
> All media/file fields preserve v1's core lazy-resolution pattern inside `ResourceRef`:
> 1. **Across the peer chain (sync / op-log):** `data` carries a lightweight `ResourceId` (`string`) resolvable within the Primary Node's storage — keeping BLE/P2P/Fractal hops tiny.
> 2. **On demand (UI display or hook/Wasm processing):** When the current node needs the actual content, the `Uint8Array` bytes propagate from the Primary Node down to the requesting node (verified against `contentHash` if present) and materialize in `data` (while optionally retaining `resourceId` for local caching/dedup). Newly captured edge media also starts as `Uint8Array` before Primary ingestion assigns its `ResourceId`.

33. **`file` (`FileFieldSpec`):** Generic `ResourceRef` (`data: ResourceId | Uint8Array`, `mimeType`, `sizeBytes`, `filename`, optional `contentHash`) with `allowedMimeTypes` and `maxSizeBytes`.
34. **`image` (`ImageFieldSpec`):** Photo/scan `ResourceRef` with dimensions, lazy `thumbnail?: ResourcePayload` (for fast grid previews before full-resolution fetch), `capturedAtEpochMs`, optional `geoPoint` watermark, and camera/scanner source restriction.
35. **`pdf` (`PdfFieldSpec`):** Document `ResourceRef` with `pageCount`, `digitallySigned` flag, and optional `extractedTextResource?: ResourceId` for offline SQLite FTS5 indexing of contracts, BoLs, lab COAs, and court filings.
36. **`audio` (`AudioFieldSpec`):** Voice notes and call recordings (`ResourceRef` + `durationMs` + optional local Whisper `transcriptText` for hands-free field workers).
37. **`video` (`VideoFieldSpec`):** Short inspection/damage-claim clips (`ResourceRef` + `durationMs` + lazy `poster?: ResourcePayload`) with explicit `maxSizeBytes` guardrails.
38. **`signature` (`SignatureFieldSpec`):** Cryptographically verifiable attestation (`ed25519_kosh_attestation`, `handwritten_ink_plus_hash`, `x509_dsc`, `aadhaar_esign`) binding `signerPrincipalId`, `signedAtEpochMs`, and `signedPayloadHash` (over the whole record or `attestedFieldKeys`) with optional wet-ink `inkResource?: ResourceRef`.
39. **`bytes` (`BytesFieldSpec`):** Raw bounded binary payload for IoT hardware frames, BLE GATT characteristics, cryptographic keys, or EDI binary packets.
40. **`secret` (`SecretFieldSpec`):** Replaces v1's plaintext `password`. Stores envelope-encrypted ciphertext (`XChaCha20-Poly1305` / `AES-256-GCM`) with `keyId`, `nonceBase64`, and `maskedPreview`, never indexed in FTS5/vectors, and blocked from Depth 1+ Sub-Primary delegation by default (`allowEdgeDecryption: false`).

### Category 8 — Principals, Offline-First Relations & Aggregations (5 Types)
41. **`principal` (`PrincipalFieldSpec`):** First-class reference to a Kosh cryptographic actor (`human | agent | bot`), filterable by `allowedActorTypes` and `allowedRoles`, with cached `displayNameSnapshot` and `ed25519PubSnapshot`. Native support for assigning records to human operators OR Silicon Employees, and designating a Responsible Human Officer.
42. **`refer_one` (`ReferOneFieldSpec`):** Strongly typed single foreign key supporting **both strict (`targetFormIds: ['form_customer']`) and polymorphic (`['form_lead', 'form_account', 'form_deal']`) relations**, plus Kosh's critical **`snapshotMode`**:
    - `frozen_on_write`: Copies `snapshotFieldKeys` immutably when written (mandatory for Books of Account: e.g., freezing a product's HSN code, unit price, and GST rate onto an invoice line!).
    - `refresh_on_sync`: Keeps an offline-readable cache so edge workers in dead zones still see the referenced BoL or Customer name, refreshed on sync.
    - `live_only`: Standard local SQLite join.
43. **`refer_many` (`ReferManyFieldSpec`):** Ordered many-to-many or one-to-many record references with the same offline snapshot guarantees and `minItems`/`maxItems` bounds.
44. **`lookup` (`LookupFieldSpec`):** Declaratively projects a field from a `refer_one` target into the current record (cached in SQLite for instant offline display and filtering).
45. **`rollup` (`RollupFieldSpec`):** Declarative deterministic aggregation (`count`, `sum`, `avg`, `min`, `max`, `any_true`, `all_true`) over a `refer_many` or `list` sub-table (e.g., `SUM(line_items.line_total)` for Invoice Total, `MAX(telemetry_readings.temp_c)` for Cold-Chain Peak Temp).

### Category 9 — Computed, AI-Native (`sqlite-vec`), Dynamic & UI Tokens (4 Types)
46. **`formula` (`FormulaFieldSpec`):** Pure deterministic `boa_ts` or `wasmtime_rust` expression with declared `resultType`, explicit `dependsOnFieldKeys` (for automatic DAG invalidation on edit), and `storageMode` (`stored_cached` materialized into SQLite for fast B-Tree indexing vs `virtual`). Fixes v1's untyped `formula: string`.
47. **`vector` (`VectorFieldSpec`):** Native float32 vector embedding backed by Kosh's statically linked **`sqlite-vec`** extension (`dimensions`, `metric: 'cosine' | 'l2' | 'dot'`, `modelId`, `sourceFieldKeys`). Enables 100% air-gapped semantic search, duplicate tender/lead detection, and Silicon Employee RAG directly inside each org's SQLite database.
48. **`json` (`JsonFieldSpec`):** Structured semi-dynamic JSON document (stored as SQLite `JSONB`) with optional JSON Schema Draft-2020-12 validation — ideal for raw ICEGATE/EDI envelopes, webhook payloads, IoT firmware configs, and extensible third-party metadata.
49. **`color` (`ColorFieldSpec`):** Hex/RGB/HSL color token for product variants (textiles/apparel/paints), fleet branding, calendar categories, and self-hosted UI theming.

### Category 10 — Arbitrary-Depth Compositional Containers (3 Types)
50. **`struct` (`StructFieldSpec`):** Recursive named group of fields (`FieldsContainer`) to arbitrary depth (e.g., `customs_declaration`, `patient_vitals`, `bank_account_details`, `packaging_specs`).
51. **`list` (`ListFieldSpec`):** Recursive repeating collection of any `FieldSpec` (primitives, structs, unions, or nested lists) with `minItems`, `maxItems`, `uniqueByKeys` (e.g., prevent duplicate SKU rows in a Purchase Order), `allowReorder`, and **`displayAs: 'table' | 'cards' | 'chips' | 'checklist'`**. Together, `list<struct>` is how Kosh natively models **ERP Master-Detail Sub-Tables** (Invoice Line Items, Multi-Level Manufacturing BOMs, Inspection Checklists, Work Order Tasks) inside a single atomic SQLite transaction & exclusive write lease!
52. **`union` (`UnionFieldSpec`):** Discriminated tagged union (`{ variant, payload }`) allowing a field to take one of several cleanly typed schemas. Massive expressive unlock for real-world business operations without nullable-column sprawl:
    - *Finance:* `PaymentInstrument = UPI | NEFT_RTGS | LetterOfCredit | Cheque | Card`
    - *Logistics:* `ShipmentLeg = OceanVesselLeg | RoadLinehaulLeg | AirCargoLeg | RailLeg`
    - *Healthcare:* `LabResult = NumericMeasurement | PositiveNegative | PathologyAttachment`
    - *CRM:* `OutreachChannel = TelegramMsg | WhatsAppMsg | PhoneCall | EmailThread`

*(Note: 49 non-container types + 3 recursive containers = 52 total typed building blocks, all strictly validated in `docs/knowledge/antigravity/formv2.ts` with zero circularity errors under `tsc --strict`.)*

---

## 5. What Was Deliberately Excluded (and Why)

Disciplined omission keeps the Kosh core fast, portable to Android/iOS, and easy for Silicon Employees to reason about:

- **No `search` field type:** Searchability is a cross-cutting index flag (`indexing.fullTextSearch` or `indexing.vectorIndex`), not a stored type.
- **No plaintext `password` field type:** Replaced by envelope-encrypted `secret` (authentication itself belongs to Kosh's Ed25519 identity layer, never user tables).
- **No separate `qrcode`, `dropdown`, `radio`, `checkbox`, `textarea`, `table`, or `checklist` storage types:** These are either symbology options (`barcode`), rendering hints (`ui`, `list.displayAs`), or already unified (`boolean`, `enum`, `long_text`). Keeping storage semantics decoupled from presentation widgets ensures clean `.textproto` schemas and lets custom SES TSX views render the same data in multiple ways.
- **No industry-specific hardcoded structs (e.g., `InvoiceLineItem`, `PatientVitals`, `BankAccount`):** Every one of those is effortlessly composed from `struct` + `list` + `money` + `quantity` + `identifier` + `union` and distributed as reusable Kosh Marketplace/Git schema templates rather than hardcoded engine primitives.
- **No user-authored `transition_ref` field type:** Back-references from a companion record to the status transition that created it belong in **engine-managed envelope provenance** (`FormRecordEnvelope.transitionOrigin`) rather than user-defined form fields — keeping every form plug-and-play attachable to any `StatusTransition` with zero schema boilerplate (see Section 7).

---

## 6. Cross-Cutting Field Governance & Unified Form v2 Architecture

A field in Kosh is never just `{ key, type, value }`. Every `FieldDefinition` in [`docs/knowledge/antigravity/formv2.ts`](./formv2.ts) carries five orthogonal governance layers that directly enforce Kosh's security, legal, and offline-first guarantees:

1. **Protobuf Tag Stability (`fieldNumber` + `deprecated`):** Immutable integer field tags allow renaming `label` or `key` and soft-archiving removed fields so disconnected edge devices replaying older op-logs never crash during rolling `schemaEpoch` upgrades.
2. **SQLite Storage & Indexing (`sqliteAffinity` + `indexing`):** Maps cleanly onto SQLite `TEXT`, `INTEGER`, `REAL`, `BLOB`, `JSONB`, and `VEC_F32` with declarative B-Tree, `UNIQUE`, `FTS5`, and `sqlite-vec` indexes (plus form-level `CompositeIndexSpec`).
3. **DPDP & Books-of-Account Privacy (`FieldPrivacyConfig`):** Classifies every field (`none | general_pii | sensitive_pii | financial_books | secret`) and explicitly governs **`delegableToSubPrimary`** — allowing the Rust control plane to strip non-delegable PII or secrets automatically when projecting a record lease down to Depth 1+ Sub-Primaries (`#12`).
4. **Role & Status-Scoped ACLs (`FieldAclConfig`):** Constrains read/write access by both Principal Role and active `StatusNode.statusId` (e.g., `sanctioned_inr` writable only by `Procurement Officer` while in `draft_rfp`, immutable in `vigilance_review`).
5. **Unified Status-State & Fractal Integration (`FormSchema` + `FormRecordEnvelope`):** Fully aligns with [`00-kosh-model-redesign.md`](../gemini-notebook/00-kosh-model-redesign.md):
   - `StatusNode` owns `state: 'DRAFT' | 'UPLOADED' | 'DOWNLOADED' | 'DISCARDED'` directly alongside `badgeColor`.
   - `nestedGraph` exists **exclusively** on `StatusNode`s where `state === 'DOWNLOADED'`.
   - Runtime `FormRecordEnvelope` stores `statusPath: string[]` (never a divorced `dataState` field) alongside `values: StructValue`, `schemaEpoch`, optional `lease`, and Ed25519 `lastOpSignature`.

---

## 7. Transition-Attached Forms & Engine-Managed Provenance (`transitionOrigin`)

A `StatusTransition` edge may optionally declare `attachedForm: TransitionAttachedFormConfig` (`formId`, `mode: 'required' | 'optional'`, `initialStatusId?`, `prefillFieldMap?`). When a user or Silicon Employee executes that transition, Kosh requires (or offers) filling the attached form and **atomically inside a single SQLite SAVEPOINT**:
1. Inserts the companion entry into the attached form (running its `before_record_insert` hooks),
2. Commits the parent record's `TransitionEvent` (running `before_status_change` hooks) carrying the **forward link** (`attachedRecordRef: RecordRefValue`) to the newly created companion entry, and
3. Populates the companion record's immutable **backward link** (`FormRecordEnvelope.transitionOrigin: TransitionEventRef`).

If any validation or hook calls `kosh.fail()`, both the transition and the companion record roll back atomically — zero orphaned companion records are ever persisted.

### Why Engine-Managed `FormRecordEnvelope.transitionOrigin` (Option 1)
Instead of adding a user-defined `transition_ref` field type onto attached forms, Kosh stores the reverse provenance directly on the companion record's system envelope (`FormRecordEnvelope.transitionOrigin?: TransitionEventRef`):

- **Zero Schema Boilerplate & Universal Reuse:** Any existing form (e.g., `Inspection_Signoff`, `Escalation_Approval`, `Customs_Clearance_Log`) can be attached to any `StatusTransition` across multiple parent forms without modifying the attached form's schema.
- **Cycle-Safe Identity:** References the exact runtime execution (`transitionEventId` + `opSeq` on the source record), cleanly disambiguating records that traverse the same workflow edge multiple times (e.g., re-inspections).
- **Tamper-Proof Immutability:** Written exclusively by the Rust control plane during the transition commit; user edits or hooks cannot spoof or delete provenance.
- **Offline & Fractal Self-Containment:** Embeds an offline-readable `snapshot` (`sourceFormName`, `sourceRecordTitle`, `fromStatusLabel`, `toStatusLabel`, `transitionLabel`, `actorName`) so the companion record remains fully contextual even on an air-gapped edge node or Fractal Sub-Primary that has not synced the parent form.
- **Fractal & Books-of-Account Guardrail:** When a transition executes offline on a `DOWNLOADED` lease, the companion record is bundled inside the same signed op-log batch and rolls up atomically with the parent's transition audit trail. If the attached form has `fractalLeasePolicy.isBooksOfAccountForm === true` (e.g., `General_Ledger_Entry`), the Status Graph validator enforces `allowOffline: false` on that edge at graph-authoring time.

### Dedicated UX Signals Specification (Automatic Visibility When Present)
Because `transitionOrigin` is an engine-managed envelope property rather than a regular user field, Kosh's UI applies dedicated presentation rules — **automatically visible whenever `transitionOrigin` is defined on a record, and completely hidden on standalone records**:

- **Screen 5 (Form Dashboard — Table Rows & Mobile Cards):** Renders a subtle clickable provenance pill beneath the record title (e.g., `via TRIP-2026-0891 · Gate-Out Clearance`) linking straight to the originating parent record and transition event.
- **Screen 10 (Companion Record Screen — Header & Audit Sidebar):** Displays a dedicated, read-only **"Originating Status Transition"** provenance banner right below the record header (visually distinct from editable form fields), showing:
  - Source form & record ID (`Pharma Linehaul Trip · TRIP-2026-0891`),
  - Executed edge (`Customs Inspection → In Transit · Gate-Out Clearance`),
  - Actor & timestamp, and a 1-click **"Open Source Record →"** navigation button.
  - Also pins the originating transition as the genesis entry in the Audit tab.
- **Screen 10 (Parent Record Screen — Audit / Transition Timeline):** Viewing any `TransitionEvent` that carries `attachedRecordRef` renders an inline expandable/clickable **"Attached Form Entry"** card so operators can inspect the companion form record directly from the transition history.
- **Screen 11 (Status Change Modal / Bottom Sheet):** When a selected edge has `attachedForm`, renders the attached form's fields inline (pre-filled via `prefillFieldMap`) right inside the transition flow before executing the single atomic commit.

---

## 8. Business Vertical Coverage Matrix

| Business Vertical | Key `formv2` Field Types Unlocked |
|---|---|
| **Finance, ERP & Indian Statutory Books** | `auto_number` (`primary_monotonic`), `money` (`baseCurrencySnapshot`), `decimal`, `percent` (bps), `identifier` (`in_gstin`, `in_pan`, `in_hsn_sac`, `in_ifsc`), `period` (April FY), `refer_one` (`frozen_on_write`), `list<struct>` (line items), `rollup`, `union` (payment instruments) |
| **Cold-Chain, Freight & Port Logistics** | `barcode` (GS1-128), `identifier` (`iso_6346_container`, `in_eway_bill`, `iso_imo`, `iso_vin`), `quantity` (`°C`, `kg`, `MT`), `range` (`[2.0°C, 8.0°C]`), `geo_point`, `geo_shape`, `duration` (detention), `image` (GPS watermarked), `signature` (Ed25519 handoff) |
| **Manufacturing, MES & Multi-Level BOM** | `list<struct>` (recursive BOM / routing steps), `quantity` (UoM conversion), `decimal`, `barcode` (DataMatrix/RFID), `formula` (cost rollup), `range` (QC tolerance bounds), `timestamp` (machine telemetry) |
| **CRM, Sales & Telegram/WhatsApp Ops** | `phone` (E.164 + WhatsApp/Telegram capability), `handle`, `email`, `refer_one` (polymorphic Lead/Account/Deal), `enum`/`multi_enum`, `money`, `principal` (Human + Silicon Sales Agent), `rich_text`, `audio` (call notes + transcript), `vector` (lead dedup/RAG) |
| **Pharma, Clinical & Healthcare (GxP)** | `barcode` (GS1 GTIN/Lot/Expiry), `signature` (21 CFR Part 11 / Ed25519 payload attestation), `quantity` (`mg`, `mL`, `°C`), `privacy` (`sensitive_pii`, `delegableToSubPrimary: false`), `pdf` (COA/lab reports), `union` (lab result variants) |
| **Indian PSUs, Tenders & Governance** | `identifier` (`in_cin`, `in_gstin`, `in_aadhaar_token`), `rating` (APAR 1–10), `signature` (`x509_dsc`, `aadhaar_esign`), `pdf` (FTS5 searchable tenders), `principal` (CVC/Vigilance/Finance roles), `secret` (air-gapped keys), `acl.writableInStatusIds` |
| **Field Service, Energy & Real Estate** | `geo_point`, `geo_shape` (parcels/geofences), `quantity` (`kWh`, `MW`, `sqft`, `acre`), `image`/`video` (lazy `ResourceRef`), `duration`, `datetime` (timezone-safe dispatch), `list` (`displayAs: 'checklist'`) |
| **ITSM, DevOps & Agentic AI Ops** | `vector` (`sqlite-vec` embeddings), `principal` (`agent` actors), `code` (non-executable config/SQL/YAML/G-code snippets), `json` (tool/EDI payloads), `formula` (pure Boa/Wasm expressions) |
