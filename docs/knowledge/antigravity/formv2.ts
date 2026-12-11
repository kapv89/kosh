/**
 * Project Kosh — Form & Field Type System Specification (v2)
 *
 * Architectural Foundations:
 * - Storage: 1:1 SQLite per org (WAL + FTS5 + statically linked `sqlite-vec`)
 * - Source of Truth: 1:1 Embedded `.git` repo per org (Protobuf `.textproto` schemas)
 * - Compute: Pure-Rust control plane (`boa_engine` TS hooks, `wasmtime` Rust HPC hooks, SES React TSX UI)
 * - Ownership: Unified Status-State Model (`DataState` is a metadata property of `StatusNode`)
 * - Topology: Recursive Fractal Lease-Scoped Sub-Primaries nested strictly inside `DOWNLOADED` statuses
 *
 * Wire Type Convention (TypeScript representation of Rust/Protobuf/SQLite primitives):
 * - `Int64`   (`bigint`)  -> Rust `i64` / Protobuf `sint64` / SQLite `INTEGER`
 * - `Float64` (`number`)  -> Rust `f64` / Protobuf `double` / SQLite `REAL`
 * - `Decimal` (fixed-point scaled `Int64` + `scale` or canonical string) -> exact financial/scientific math
 */

// ============================================================================
// 1. CANONICAL SCALAR & WIRE-SAFE BRANDED TYPES
// ============================================================================

/** Signed 64-bit integer (Rust i64 / Protobuf sint64 / SQLite INTEGER) */
export type Int64 = bigint;

/** IEEE-754 64-bit floating point (Rust f64 / Protobuf double / SQLite REAL) — NOT for money! */
export type Float64 = number;

/** ISO-8601 calendar date: YYYY-MM-DD */
export type IsoMonth =
  | '01' | '02' | '03' | '04' | '05' | '06'
  | '07' | '08' | '09' | '10' | '11' | '12';

export type IsoDay =
  | '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09'
  | '10' | '11' | '12' | '13' | '14' | '15' | '16' | '17' | '18' | '19'
  | '20' | '21' | '22' | '23' | '24' | '25' | '26' | '27' | '28' | '29'
  | '30' | '31';

export type IsoDate = `${number}-${IsoMonth}-${IsoDay}`;

/** ISO-8601 wall-clock time: HH:MM:SS or HH:MM:SS.sss */
export type IsoTime = `${number}:${number}:${number}` | `${number}:${number}:${number}.${number}`;

/** ISO-8601 year-month: YYYY-MM */
export type IsoYearMonth = `${number}-${IsoMonth}`;

/** ISO-8601 week: YYYY-Www */
export type IsoWeek = `${number}-W${number}`;

/** ISO-4217 3-letter currency code (e.g. 'INR', 'USD', 'EUR', 'AED', 'JPY') */
export type CurrencyCode = string;

/** IANA timezone identifier (e.g. 'Asia/Kolkata', 'UTC', 'America/New_York') */
export type IanaTimeZone = string;

/** Content-addressed cryptographic digest (e.g. 'blake2s:...' or 'sha256:...') */
export type ContentHash = `${'blake2s' | 'sha256'}:${string}`;

/** Ed25519 public key or signature representation */
export type Ed25519String = `ed25519:${string}`;

/** Exact arbitrary-precision decimal represented as unscaled Int64 * 10^(-scale) */
export interface DecimalValue {
  /** Unscaled integer significand (e.g. 12345n with scale 2 = 123.45) */
  unscaled: Int64;
  /** Number of digits after the decimal point (0..18) */
  scale: number;
  /** Optional canonical string cache for display & SQLite deterministic sorting */
  canonical?: string;
}

/**
 * Primary-storage resource identifier (e.g. 'res://<primary_node>/<id_or_hash>').
 * Propagates cheaply across the peer chain (including BLE / P2P / Fractal hops)
 * without moving heavy binary bytes until explicitly fetched for UI display or processing.
 */
export type ResourceId = string;

/**
 * Lazy-resolved resource payload:
 * - `ResourceId` (`string`): Lightweight reference propagated across the peer chain,
 *   resolvable within the Primary Node's storage on demand.
 * - `Uint8Array`: Materialized binary contents — either newly captured locally before upload,
 *   or streamed on demand from the Primary Node to the current node when needed for display/processing.
 */
export type ResourcePayload = ResourceId | Uint8Array;

/**
 * Lazy-resolved resource envelope pairing `data: ResourceId | Uint8Array` with lightweight
 * metadata so UIs and hooks can inspect filename, MIME type, and size before fetching bytes.
 */
export interface ResourceRef {
  /**
   * Unfetched Primary storage `ResourceId` (`string`) while propagating across peers,
   * or materialized `Uint8Array` contents when newly captured or fetched on demand.
   */
  data: ResourcePayload;
  /** Stable Primary `ResourceId` retained even after `data` is materialized to `Uint8Array` */
  resourceId?: ResourceId;
  /** Cryptographic digest verifying byte integrity when `Uint8Array` propagates across peers */
  contentHash?: ContentHash;
  /** MIME type (e.g. 'image/webp', 'application/pdf', 'audio/ogg') */
  mimeType: string;
  /** Exact payload size in bytes */
  sizeBytes: Int64;
  /** Original display filename */
  filename: string;
  /** Optional encrypted Data Encryption Key (DEK) envelope for sensitive attachments */
  encryptionKeyId?: string;
}

// ============================================================================
// 2. CATEGORY 1 — IDENTITY, SEQUENCING & INDUSTRY CODES
// ============================================================================

export interface UuidFieldSpec {
  type: 'uuid';
  version?: 'v7' | 'v4' | 'ulid';
  autoGenerate?: boolean;
  value: string;
}

export interface AutoNumberFieldSpec {
  type: 'auto_number';
  /** Template pattern, e.g. "INV-{FY}-{NODE}-{SEQ:5}" or "TRIP-{YYYY}-{SEQ:4}" */
  pattern: string;
  /**
   * Offline-first numbering strategy:
   * - 'node_prefixed_monotonic': Safe offline; embeds short node ID to prevent collisions
   * - 'primary_monotonic': Assigned authoritatively on transition to UPLOADED (gap-free for GST/statutory books)
   * - 'ulid_short': Cryptographically unique sortable short code
   */
  allocationStrategy: 'node_prefixed_monotonic' | 'primary_monotonic' | 'ulid_short';
  resetPolicy?: 'never' | 'yearly' | 'fiscal_year_in' | 'monthly';
  value: string;
}

export type IdentifierScheme =
  | 'custom_regex'
  | 'in_gstin'         // India GSTIN (15-char + checksum)
  | 'in_pan'           // India PAN (10-char)
  | 'in_hsn_sac'       // India HSN / SAC tariff code
  | 'in_cin'           // India Corporate Identity Number
  | 'in_ifsc'          // India Bank IFSC
  | 'in_eway_bill'     // India GST e-Way Bill (12-digit)
  | 'in_aadhaar_token' // DPDP-compliant tokenized / VID reference (never raw Aadhaar)
  | 'iso_6346_container' // Shipping container code + check digit
  | 'iso_iban'         // International Bank Account Number
  | 'iso_swift_bic'    // SWIFT/BIC code
  | 'iso_vin'          // Vehicle Identification Number (17-char)
  | 'iso_imo'          // Maritime vessel IMO number
  | 'gln_gtin'         // GS1 Global Trade/Location Number
  | 'us_ein'           // US Employer Identification Number
  | 'eu_vat';          // EU VAT number

export interface IdentifierFieldSpec {
  type: 'identifier';
  scheme: IdentifierScheme;
  /** Custom regex when scheme === 'custom_regex' */
  pattern?: string;
  /** Enforce built-in checksum/Mod-36/Luhn/ISO-6346 verification inside Rust control plane */
  verifyChecksum?: boolean;
  normalizeCase?: 'upper' | 'lower' | 'none';
  value: string;
}

export type BarcodeSymbology =
  | 'qr'
  | 'ean13'
  | 'upc_a'
  | 'code128'
  | 'gs1_128'
  | 'data_matrix'
  | 'pdf417'
  | 'aztec'
  | 'rfid_epc';

export interface BarcodeValue {
  raw: string;
  symbology: BarcodeSymbology;
  /** Optional GS1 parsed Application Identifiers (vital for Pharma/Cold-Chain: GTIN, Lot, Expiry) */
  gs1Parsed?: {
    gtin?: string;
    batchLot?: string;
    expiryDate?: IsoDate;
    serialNumber?: string;
  };
  scannedAtEpochMs?: Int64;
}

export interface BarcodeFieldSpec {
  type: 'barcode';
  allowedSymbologies?: BarcodeSymbology[];
  parseGs1?: boolean;
  allowManualEntry?: boolean;
  value: BarcodeValue;
}

// ============================================================================
// 3. CATEGORY 2 — TEXT, CONTENT & SOURCE CODE
// ============================================================================

export interface TextFieldSpec {
  type: 'text';
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  trimWhitespace?: boolean;
  value: string;
}

export interface LongTextFieldSpec {
  type: 'long_text';
  minLength?: number;
  maxLength?: number;
  value: string;
}

export interface RichTextFieldSpec {
  type: 'rich_text';
  format: 'markdown' | 'prosemirror_json';
  allowTables?: boolean;
  allowEmbeddedBlobs?: boolean;
  /** Plain-text projection automatically maintained for SQLite FTS5 indexing */
  value: {
    content: string;
    plainTextCache?: string;
  };
}

export type CodeLanguage =
  | 'sql'
  | 'yaml'
  | 'toml'
  | 'xml'
  | 'json'
  | 'html_template'
  | 'gcode'
  | 'regex'
  | 'shell'
  | 'markdown'
  | 'plain';

/**
 * Non-executable formatted code/config/template snippet stored as record data
 * (e.g. ITSM configs, diagnostic SQL, CNC G-code, XML/EDI snippets, invoice print templates).
 *
 * NOTE: Strictly passive data — NEVER executed by Kosh. Executable Form Hooks, Org Scripts,
 * and Custom SES UI modules are managed separately in the org's embedded `.git` repository.
 */
export interface CodeFieldSpec {
  type: 'code';
  language: CodeLanguage;
  /** Passive syntax validation only (e.g. YAML/JSON/XML parse check); never executes code */
  validateSyntax?: boolean;
  value: string;
}

// ============================================================================
// 4. CATEGORY 3 — NUMBERS, EXACT DECIMALS, MONEY & PHYSICAL QUANTITIES
// ============================================================================

export interface IntegerFieldSpec {
  type: 'integer';
  min?: Int64;
  max?: Int64;
  step?: Int64;
  value: Int64;
}

export interface FloatFieldSpec {
  type: 'float';
  min?: Float64;
  max?: Float64;
  precisionDigits?: number;
  value: Float64;
}

/** Exact fixed-point decimal (tax rates, FX rates, BOM ratios, unit pricing, dosing) */
export interface DecimalFieldSpec {
  type: 'decimal';
  /** Fixed decimal places (e.g. 2 for invoices, 4 for unit prices, 6 for FX) */
  scale: number;
  min?: DecimalValue;
  max?: DecimalValue;
  roundingMode?: 'half_even' | 'half_up' | 'floor' | 'ceil';
  value: DecimalValue;
}

export interface MoneyValue {
  /** Exact amount in minor units (e.g. paise/cents = 14850000n for INR 1,48,500.00 with scale 2) */
  amountMinor: Int64;
  /** Decimal scale matching ISO-4217 (2 for INR/USD, 0 for JPY, 3 for KWD/BHD) */
  scale: number;
  /** ISO-4217 currency code */
  currency: CurrencyCode;
  /** Optional frozen FX conversion snapshot into org base currency for Books of Account */
  baseCurrencySnapshot?: {
    baseCurrency: CurrencyCode;
    fxRate: DecimalValue;
    baseAmountMinor: Int64;
    asOfEpochMs: Int64;
  };
}

export interface MoneyFieldSpec {
  type: 'money';
  defaultCurrency: CurrencyCode;
  allowedCurrencies?: CurrencyCode[];
  allowNegative?: boolean;
  requireBaseCurrencySnapshot?: boolean;
  value: MoneyValue;
}

export interface PercentFieldSpec {
  type: 'percent';
  /** Stored in exact basis points (10000n = 100.00%, 1800n = 18.00% GST) to avoid float drift */
  minBps?: Int64;
  maxBps?: Int64;
  value: Int64;
}

export type PhysicalDimension =
  | 'mass'        // mg, g, kg, MT, lb
  | 'temperature' // C, F, K
  | 'length'      // mm, cm, m, km, ft, in
  | 'area'        // sqm, sqft, acre, hectare
  | 'volume'      // mL, L, m3, gal
  | 'energy'      // Wh, kWh, MWh, J
  | 'power'       // W, kW, MW
  | 'pressure'    // Pa, kPa, bar, psi
  | 'speed'       // km/h, m/s, knots
  | 'count'       // pcs, box, pallet, carton, vial
  | 'custom';

export interface QuantityValue {
  amount: DecimalValue;
  unit: string;
  dimension: PhysicalDimension;
}

export interface QuantityFieldSpec {
  type: 'quantity';
  dimension: PhysicalDimension;
  defaultUnit: string;
  allowedUnits: string[];
  value: QuantityValue;
}

// ============================================================================
// 5. CATEGORY 4 — BOOLEANS, CONTROLLED VOCABULARIES & SCALES
// ============================================================================

export interface BooleanFieldSpec {
  type: 'boolean';
  /** Allow tri-state (null/unset) vs strictly true/false */
  triState?: boolean;
  trueLabel?: string;
  falseLabel?: string;
  value: boolean;
}

export type SemanticColor = 'slate' | 'blue' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'violet';

export interface EnumOption {
  /** Immutable machine key stored in SQLite (safe to rename `label` without data migration!) */
  id: string;
  label: string;
  color?: SemanticColor;
  description?: string;
  deprecated?: boolean;
}

export interface EnumFieldSpec {
  type: 'enum';
  options: EnumOption[];
  allowCustomOther?: boolean;
  value: string;
}

export interface MultiEnumFieldSpec {
  type: 'multi_enum';
  options: EnumOption[];
  minSelected?: number;
  maxSelected?: number;
  value: string[];
}

export interface RatingFieldSpec {
  type: 'rating';
  min: number;
  max: number;
  step?: 0.5 | 1;
  style?: 'stars' | 'numeric_scale' | 'nps';
  value: number;
}

// ============================================================================
// 6. CATEGORY 5 — TEMPORAL, PERIODS & TYPED INTERVALS
// ============================================================================

export interface DateFieldSpec {
  type: 'date';
  minDate?: IsoDate;
  maxDate?: IsoDate;
  value: IsoDate;
}

export interface TimeFieldSpec {
  type: 'time';
  includeSeconds?: boolean;
  value: IsoTime;
}

export interface DateTimeValue {
  /** Exact UTC instant in epoch milliseconds for deterministic cross-region sorting */
  utcEpochMs: Int64;
  /** Civil wall-clock timezone preserved for DST-safe scheduling & local display */
  timezone: IanaTimeZone;
  /** Canonical RFC-3339 string with offset (e.g. '2026-12-08T14:30:00+05:30') */
  rfc3339: string;
}

export interface DateTimeFieldSpec {
  type: 'datetime';
  defaultTimezone?: IanaTimeZone;
  value: DateTimeValue;
}

/** High-precision UTC instant (epoch milliseconds or nanoseconds) for telemetry & audit events */
export interface TimestampFieldSpec {
  type: 'timestamp';
  precision: 'millis' | 'micros' | 'nanos';
  value: Int64;
}

/** Exact elapsed duration stored in milliseconds (SLAs, detention hours, shift lengths, TTLs) */
export interface DurationFieldSpec {
  type: 'duration';
  displayUnit?: 'seconds' | 'minutes' | 'hours' | 'days' | 'hms';
  minMs?: Int64;
  maxMs?: Int64;
  value: Int64;
}

export type PeriodGranularity = 'month' | 'week' | 'quarter' | 'fiscal_year';

export interface PeriodValue {
  granularity: PeriodGranularity;
  /** e.g. '2026-12', '2026-W49', '2026-Q3', 'FY2026-27' */
  code: string;
  startDate: IsoDate;
  endDate: IsoDate;
}

export interface PeriodFieldSpec {
  type: 'period';
  granularity: PeriodGranularity;
  /** Month index (1-12) starting the fiscal year (4 = April for India, 1 = Jan for calendar) */
  fiscalYearStartMonth?: number;
  value: PeriodValue;
}

export type RangeBoundValue = Int64 | Float64 | DecimalValue | IsoDate | IsoTime | DateTimeValue;

export interface RangeValue<T extends RangeBoundValue = RangeBoundValue> {
  min?: T;
  max?: T;
  lowerBound: 'inclusive' | 'exclusive';
  upperBound: 'inclusive' | 'exclusive';
}

export interface RangeFieldSpec {
  type: 'range';
  valueKind: 'integer' | 'float' | 'decimal' | 'date' | 'time' | 'datetime';
  value: RangeValue;
}

// ============================================================================
// 7. CATEGORY 6 — CONTACT, IDENTITY HANDLES & GEOSPATIAL
// ============================================================================

export interface EmailFieldSpec {
  type: 'email';
  allowedDomains?: string[];
  value: string;
}

export interface PhoneValue {
  /** Strict E.164 format (e.g. '+919825012345') */
  e164: string;
  countryCode: string;
  extension?: string;
  capabilities?: Array<'voice' | 'sms' | 'whatsapp' | 'telegram'>;
}

export interface PhoneFieldSpec {
  type: 'phone';
  defaultCountryCode?: string;
  value: PhoneValue;
}

export interface UrlFieldSpec {
  type: 'url';
  allowedProtocols?: Array<'https' | 'http' | 'mailto' | 'kosh'>;
  value: string;
}

export interface HandleFieldSpec {
  type: 'handle';
  platform?: 'kosh' | 'telegram' | 'whatsapp' | 'slack' | 'github' | 'generic';
  value: string;
}

export interface AddressValue {
  line1: string;
  line2?: string;
  landmark?: string;
  localityOrDistrict?: string;
  city: string;
  stateOrProvince: string;
  postalCode?: string; // Supports Indian PIN, US ZIP, UK postcode uniformly
  countryCode: string; // ISO 3166-1 alpha-2 (e.g. 'IN', 'US', 'DE')
  geoPoint?: GeoPointValue;
}

export interface AddressFieldSpec {
  type: 'address';
  defaultCountryCode?: string;
  requireGeoCoordinates?: boolean;
  value: AddressValue;
}

export interface GeoPointValue {
  latitude: Float64;
  longitude: Float64;
  altitudeMeters?: Float64;
  accuracyMeters?: Float64;
  capturedAtEpochMs?: Int64;
}

export interface GeoPointFieldSpec {
  type: 'geo_point';
  captureFromDeviceGps?: boolean;
  value: GeoPointValue;
}

export interface GeoShapeValue {
  type: 'LineString' | 'Polygon' | 'MultiPolygon';
  /** GeoJSON RFC-7946 coordinate rings [lng, lat] */
  coordinates: Float64[][] | Float64[][][] | Float64[][][][];
  areaSqMeters?: Float64;
}

export interface GeoShapeFieldSpec {
  type: 'geo_shape';
  allowedGeometryTypes?: Array<'LineString' | 'Polygon' | 'MultiPolygon'>;
  value: GeoShapeValue;
}

// ============================================================================
// 8. CATEGORY 7 — LAZY-RESOLVED MEDIA RESOURCES, CRYPTOGRAPHY & SECRETS
// ============================================================================

export interface FileFieldSpec {
  type: 'file';
  allowedMimeTypes?: string[];
  maxSizeBytes?: Int64;
  value: ResourceRef;
}

export interface ImageValue extends ResourceRef {
  widthPx?: number;
  heightPx?: number;
  /** Lazy thumbnail resource (propagated as ResourceId or materialized as Uint8Array) */
  thumbnail?: ResourcePayload;
  capturedAtEpochMs?: Int64;
  geoPoint?: GeoPointValue;
}

export interface ImageFieldSpec {
  type: 'image';
  captureSource?: Array<'camera' | 'gallery' | 'scanner'>;
  requireGpsWatermark?: boolean;
  maxSizeBytes?: Int64;
  value: ImageValue;
}

export interface PdfValue extends ResourceRef {
  pageCount?: number;
  /** Optional resource ID / bytes of extracted OCR text layer for offline SQLite FTS5 search */
  extractedTextResource?: ResourceId;
  digitallySigned?: boolean;
}

export interface PdfFieldSpec {
  type: 'pdf';
  maxSizeBytes?: Int64;
  enableTextExtraction?: boolean;
  value: PdfValue;
}

export interface AudioValue extends ResourceRef {
  durationMs: Int64;
  transcriptText?: string;
}

export interface AudioFieldSpec {
  type: 'audio';
  maxDurationMs?: Int64;
  allowVoiceRecording?: boolean;
  value: AudioValue;
}

export interface VideoValue extends ResourceRef {
  durationMs: Int64;
  widthPx?: number;
  heightPx?: number;
  poster?: ResourcePayload;
}

export interface VideoFieldSpec {
  type: 'video';
  maxDurationMs?: Int64;
  maxSizeBytes?: Int64;
  value: VideoValue;
}

export type SignatureMethod =
  | 'ed25519_kosh_attestation' // Native Kosh hardware/Ed25519 cryptographic signature
  | 'handwritten_ink_plus_hash' // Touch ink SVG/PNG bound to Ed25519 payload digest
  | 'x509_dsc'                  // Indian IT Act Class-3 Digital Signature Certificate
  | 'aadhaar_esign';            // Indian eSign ESP attestation

export interface SignatureValue {
  method: SignatureMethod;
  signerPrincipalId: string;
  signerName: string;
  signedAtEpochMs: Int64;
  /** Hash of the exact record snapshot being attested */
  signedPayloadHash: ContentHash;
  cryptographicSignature: Ed25519String | string;
  /** Optional visual wet-ink stroke resource (`ResourceId` on wire, `Uint8Array` when rendered) */
  inkResource?: ResourceRef;
}

export interface SignatureFieldSpec {
  type: 'signature';
  allowedMethods: SignatureMethod[];
  /** Specific field keys hashed into signedPayloadHash (empty = whole record) */
  attestedFieldKeys?: string[];
  value: SignatureValue;
}

export interface BytesFieldSpec {
  type: 'bytes';
  maxBytes?: number;
  encodingHint?: 'raw' | 'base64' | 'hex';
  value: Uint8Array;
}

/** Envelope-encrypted secret (API keys, webhook tokens, bank credentials — NEVER plaintext!) */
export interface SecretValue {
  keyId: string;
  algorithm: 'XChaCha20-Poly1305' | 'AES-256-GCM';
  ciphertextBase64: string;
  nonceBase64: string;
  /** Last 4 chars masked hint for UI verification (e.g. '••••••••9f2a') */
  maskedPreview?: string;
  rotatedAtEpochMs?: Int64;
}

export interface SecretFieldSpec {
  type: 'secret';
  /** Must remain false for Depth 1+ Sub-Primaries unless explicitly escrowed */
  allowEdgeDecryption?: boolean;
  value: SecretValue;
}

// ============================================================================
// 9. CATEGORY 8 — RELATIONAL, KOSH PRINCIPALS & OFFLINE SNAPSHOTS
// ============================================================================

export type ActorType = 'human' | 'agent' | 'bot';

export interface PrincipalRefValue {
  principalId: string;
  actorType: ActorType;
  displayNameSnapshot: string;
  ed25519PubSnapshot?: Ed25519String;
}

export interface PrincipalFieldSpec {
  type: 'principal';
  allowedActorTypes?: ActorType[];
  allowedRoles?: string[];
  allowMultiple?: boolean;
  value: PrincipalRefValue | PrincipalRefValue[];
}

export type ReferenceSnapshotMode =
  | 'frozen_on_write'   // Immutable snapshot (required for Books of Account / Invoices / Legal Orders)
  | 'refresh_on_sync'   // Cached offline for readability; refreshed when Primary syncs
  | 'live_only';        // Resolved strictly against local SQLite join

export type ReferenceDeleteBehavior =
  | 'restrict'
  | 'cascade'
  | 'set_null'
  | 'snapshot_preserve';

export interface RecordRefValue {
  targetFormId: string;
  targetRecordId: string;
  /** Offline-readable projection of selected fields from the referenced record */
  snapshot?: StructValue;
  snapshotAtEpochMs?: Int64;
}

export interface ReferOneFieldSpec {
  type: 'refer_one';
  /** One formId for strict FK, or multiple formIds for polymorphic CRM relations (Lead | Account | Deal) */
  targetFormIds: string[];
  displayFieldKeys: string[];
  snapshotFieldKeys?: string[];
  snapshotMode: ReferenceSnapshotMode;
  onDelete: ReferenceDeleteBehavior;
  /** Optional filter predicate restricting selectable target records */
  filterStatusIds?: string[];
  value: RecordRefValue;
}

export interface ReferManyFieldSpec {
  type: 'refer_many';
  targetFormIds: string[];
  displayFieldKeys: string[];
  snapshotFieldKeys?: string[];
  snapshotMode: ReferenceSnapshotMode;
  onDelete: ReferenceDeleteBehavior;
  minItems?: number;
  maxItems?: number;
  value: RecordRefValue[];
}

export type RollupAggregation = 'count' | 'sum' | 'avg' | 'min' | 'max' | 'any_true' | 'all_true';

export interface LookupFieldSpec {
  type: 'lookup';
  /** Local `refer_one` field key to traverse */
  viaReferenceFieldKey: string;
  /** Field key on the target form to project */
  targetFieldKey: string;
  /** Cached value kept in SQLite for offline reads */
  value: FieldValue;
}

export interface RollupFieldSpec {
  type: 'rollup';
  /** Local `refer_many` OR `list` field key (or reverse foreign-key formId.fieldKey) */
  sourceCollectionPath: string;
  /** Numeric/temporal field key to aggregate (optional for 'count') */
  targetFieldKey?: string;
  aggregation: RollupAggregation;
  value: Int64 | Float64 | DecimalValue | MoneyValue | boolean;
}

// ============================================================================
// 10. CATEGORY 9 — COMPUTED, AI-NATIVE (`sqlite-vec`), JSON & DESIGN TOKENS
// ============================================================================

export type FormulaResultType =
  | 'text'
  | 'integer'
  | 'float'
  | 'decimal'
  | 'money'
  | 'boolean'
  | 'date'
  | 'duration';

export interface FormulaFieldSpec {
  type: 'formula';
  /** Pure deterministic Boa TS or Wasm expression (zero network, zero side-effects) */
  expression: string;
  runtime: 'boa_ts' | 'wasmtime_rust';
  resultType: FormulaResultType;
  /** 'stored_cached' materializes into SQLite column for fast indexing & offline queries */
  storageMode: 'stored_cached' | 'virtual';
  dependsOnFieldKeys: string[];
  value: string | Int64 | Float64 | DecimalValue | MoneyValue | boolean | IsoDate;
}

/** First-class vector embedding backed by statically linked `sqlite-vec` for local AI & Silicon Employee RAG */
export interface VectorFieldSpec {
  type: 'vector';
  dimensions: number;
  metric: 'cosine' | 'l2' | 'dot';
  /** Embedding model identifier (e.g. 'nomic-embed-text-v1.5-local', 'text-embedding-3-small') */
  modelId: string;
  /** Source fields automatically concatenated & re-embedded on local mutation */
  sourceFieldKeys?: string[];
  value: Float32Array | Float64[];
}

export interface JsonFieldSpec {
  type: 'json';
  /** Optional JSON Schema Draft-2020-12 string for runtime validation */
  jsonSchema?: string;
  value: JsonValue;
}

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface ColorFieldSpec {
  type: 'color';
  format?: 'hex' | 'rgb' | 'hsl';
  value: string;
}

// ============================================================================
// 11. CATEGORY 10 — COMPOSITIONAL CONTAINERS (STRUCT, LIST, TAGGED UNION)
// ============================================================================

/** Non-recursive leaf field specs whose values do not depend on `FieldValue` */
export type ScalarFieldSpec =
  // Cat 1: Identity & Codes
  | UuidFieldSpec
  | AutoNumberFieldSpec
  | IdentifierFieldSpec
  | BarcodeFieldSpec
  // Cat 2: Text & Content
  | TextFieldSpec
  | LongTextFieldSpec
  | RichTextFieldSpec
  | CodeFieldSpec
  // Cat 3: Numbers, Precision & Measurement
  | IntegerFieldSpec
  | FloatFieldSpec
  | DecimalFieldSpec
  | MoneyFieldSpec
  | PercentFieldSpec
  | QuantityFieldSpec
  // Cat 4: Choices & Scales
  | BooleanFieldSpec
  | EnumFieldSpec
  | MultiEnumFieldSpec
  | RatingFieldSpec
  // Cat 5: Temporal & Scheduling
  | DateFieldSpec
  | TimeFieldSpec
  | DateTimeFieldSpec
  | TimestampFieldSpec
  | DurationFieldSpec
  | PeriodFieldSpec
  | RangeFieldSpec
  // Cat 6: Contact & Geospatial
  | EmailFieldSpec
  | PhoneFieldSpec
  | UrlFieldSpec
  | HandleFieldSpec
  | AddressFieldSpec
  | GeoPointFieldSpec
  | GeoShapeFieldSpec
  // Cat 7: Media, Crypto & Secrets
  | FileFieldSpec
  | ImageFieldSpec
  | PdfFieldSpec
  | AudioFieldSpec
  | VideoFieldSpec
  | SignatureFieldSpec
  | BytesFieldSpec
  | SecretFieldSpec
  // Cat 8 (non-recursive): Principals & Rollups
  | PrincipalFieldSpec
  | RollupFieldSpec
  // Cat 9: Computed, AI & Dynamic
  | FormulaFieldSpec
  | VectorFieldSpec
  | JsonFieldSpec
  | ColorFieldSpec;

/** Relational & projected field specs whose values may embed offline snapshots or arbitrary projected values */
export type RelationalFieldSpec =
  | ReferOneFieldSpec
  | ReferManyFieldSpec
  | LookupFieldSpec;

export type PrimitiveFieldSpec = ScalarFieldSpec | RelationalFieldSpec;

/** Non-container scalar value union */
export type ScalarFieldValue = ScalarFieldSpec['value'];

/** Arbitrary-depth recursive value type supporting nested structs, lists, references, and tagged unions */
export type FieldValue =
  | ScalarFieldValue
  | RecordRefValue
  | RecordRefValue[]
  | StructValue
  | TaggedUnionValue
  | FieldValue[]
  | null;

export interface StructValue {
  [key: string]: FieldValue;
}

export interface TaggedUnionValue {
  variant: string;
  payload: FieldValue;
}

/** Arbitrary-depth nested structured object (e.g. Customs Declaration block, Patient Vitals, Bank Details) */
export interface StructFieldSpec {
  type: 'struct';
  fields: FieldsContainer;
  collapsible?: boolean;
  value: StructValue;
}

/** Discriminated tagged union (e.g. PaymentInstrument = UPI | NEFT | LetterOfCredit | Card) */
export interface UnionVariantSpec {
  id: string;
  label: string;
  description?: string;
  schema: FieldSpec;
}

export interface UnionFieldSpec {
  type: 'union';
  discriminatorKey?: string;
  variants: UnionVariantSpec[];
  value: TaggedUnionValue;
}

/**
 * Typed repeating collection — powers ERP master-detail sub-tables (Invoice Line Items,
 * BOM Components, Inspection Checklists) as well as nested lists to arbitrary depth.
 */
export interface ListFieldSpec<T extends FieldSpec = FieldSpec> {
  type: 'list';
  itemType: T;
  minItems?: number;
  maxItems?: number;
  /** Enforce uniqueness on nested struct keys (e.g. ['sku_id'] on an Invoice Line Item list) */
  uniqueByKeys?: string[];
  allowReorder?: boolean;
  displayAs?: 'table' | 'cards' | 'chips' | 'checklist';
  value: FieldValue[];
}

export type AtomicFieldSpec = PrimitiveFieldSpec | StructFieldSpec | UnionFieldSpec;

export type FieldSpec = AtomicFieldSpec | ListFieldSpec;

// ============================================================================
// 12. FIELD DEFINITION METADATA (GOVERNANCE, PRIVACY, INDEXING, ACL & UI)
// ============================================================================

export type PiiClassification =
  | 'none'
  | 'general_pii'     // Name, email, phone, address (DPDP Act 2023)
  | 'sensitive_pii'   // Health, biometric, financial credentials, Aadhaar token
  | 'financial_books' // Companies Act Rule 3(1) immutable books of account
  | 'secret';         // Envelope-encrypted credential; never logged or indexed

export type SqliteAffinity = 'TEXT' | 'INTEGER' | 'REAL' | 'BLOB' | 'JSONB' | 'VEC_F32';

export interface FieldIndexingConfig {
  /** Create standard SQLite B-Tree index */
  btree?: boolean;
  /** Create SQLite UNIQUE index */
  unique?: boolean;
  /** Include in SQLite FTS5 full-text search virtual table (replaces v1 `search` field type!) */
  fullTextSearch?: boolean;
  /** Index in `sqlite-vec` (applicable to `vector` fields) */
  vectorIndex?: boolean;
}

export interface FieldPrivacyConfig {
  classification: PiiClassification;
  /** Whether this field can be projected down to Depth 1+ Fractal Sub-Primary leases */
  delegableToSubPrimary: boolean;
  /** Mask pattern in UI for unauthorized roles (e.g. 'XXXX-XXXX-1234') */
  maskPattern?: string;
  /** Redact field values from plaintext audit summaries */
  redactInAuditLog?: boolean;
}

export interface FieldAclConfig {
  readableByRoles?: string[];
  writableByRoles?: string[];
  /** Restrict mutability to specific StatusNode IDs */
  writableInStatusIds?: string[];
}

export interface FieldUiConfig {
  placeholder?: string;
  helpText?: string;
  section?: string;
  colSpan?: 1 | 2 | 3 | 4;
  hidden?: boolean;
  /** Deterministic expression controlling dynamic visibility */
  visibleWhenExpr?: string;
  /** Optional custom SES React widget path in `.git/ui/widgets/` */
  customWidgetPath?: string;
}

export interface FieldDefinition<TSpec extends FieldSpec = FieldSpec> {
  /** Stable SQLite column / JSON key (snake_case) */
  key: string;
  /** Immutable Protobuf field tag number (enables zero-breakage renames & offline op-log replay) */
  fieldNumber: number;
  label: string;
  description?: string;
  spec: TSpec;

  // Constraints & Lifecycle
  required?: boolean;
  immutableAfterCreate?: boolean;
  readOnly?: boolean;
  /** Soft-archived fields remain readable in SQLite for historical op-log replay */
  deprecated?: boolean;
  defaultValue?: FieldValue;

  // Cross-cutting engine metadata
  sqliteAffinity?: SqliteAffinity;
  indexing?: FieldIndexingConfig;
  privacy?: FieldPrivacyConfig;
  acl?: FieldAclConfig;
  ui?: FieldUiConfig;
}

export interface FieldNode {
  prev?: FieldNode;
  next?: FieldNode;
  field: FieldDefinition;
}

export interface FieldsContainer {
  fieldsByKey: Record<string, FieldNode>;
  /** Ordered field sequence preserving drag-and-drop canvas ordering */
  orderedKeys: string[];
  fieldsLinkedList: {
    head?: FieldNode;
    tail?: FieldNode;
  };
}

// ============================================================================
// 13. UNIFIED STATUS-STATE MODEL & RECURSIVE FRACTAL TOPOLOGY (`00-kosh-model-redesign`)
// ============================================================================

/**
 * Physical locality property inherited directly from a StatusNode (just like badge_color).
 * Records NEVER carry an independent state axis divorced from Status.
 */
export type DataState = 'DRAFT' | 'UPLOADED' | 'DOWNLOADED' | 'DISCARDED';

export interface NestedStatusGraph {
  depth: number;
  hubRoleLabel: string;
  statuses: StatusNode[];
  transitions: StatusTransition[];
}

export interface StatusNode {
  statusId: string;
  label: string;
  badgeColor: SemanticColor;
  /** Physical data locality inherited by every record currently in this status */
  state: DataState;
  isInitial?: boolean;
  isTerminal?: boolean;
  editableRoles: string[];
  /**
   * Recursive Level n+1 sub-status graph — strictly permitted ONLY when `state === 'DOWNLOADED'`.
   * Non-DOWNLOADED statuses are leaf nodes.
   */
  nestedGraph?: NestedStatusGraph;
}

/**
 * Optional companion form attached to a `StatusTransition` edge.
 * When the transition executes, the user/agent fills this attached form and Kosh
 * atomically creates a companion entry inside the same SQLite ACID SAVEPOINT.
 */
export interface TransitionAttachedFormConfig {
  /** Target form ID whose entry is created atomically with this transition */
  formId: string;
  /** 'required' blocks the transition until the attached form is filled; 'optional' permits skipping */
  mode: 'required' | 'optional';
  /** Optional initial status ID for the created companion record (defaults to the attached form's initial status) */
  initialStatusId?: string;
  /** Optional field pre-fill map: `{ [attachedFormFieldKey]: sourceFormFieldKey }` */
  prefillFieldMap?: Record<string, string>;
}

export interface StatusTransition {
  transitionId: string;
  fromStatusId: string;
  toStatusId: string;
  label: string;
  allowedRoles: string[];
  /** Field keys on the source form prompted & verified atomically on Screen 11 before committing the edge */
  requiredFieldKeys: string[];
  /** Optional companion form that must/may be filled during this transition */
  attachedForm?: TransitionAttachedFormConfig;
  /** Sandboxed Boa TS / Wasmtime Rust hook filepaths executed inside the same SQLite ACID tx */
  hookPaths: string[];
  allowOffline: boolean;
}

/**
 * Immutable, engine-managed provenance reference linking a companion record
 * back to the exact runtime StatusTransition execution that created it.
 *
 * Stored on `FormRecordEnvelope.transitionOrigin` (Option 1 — never a user-authored form field).
 * Includes an offline-readable `snapshot` so the companion record stays self-describing
 * across air-gapped edge nodes and Fractal Sub-Primaries.
 */
export interface TransitionEventRef {
  /** Globally unique UUIDv7/ULID of the runtime transition execution (disambiguates re-transitions/cycles) */
  transitionEventId: string;
  sourceFormId: string;
  sourceRecordId: string;
  /** Schema-level StatusTransition edge ID */
  transitionId: string;
  /** Fractal depth (0, 1, 2...) at which the transition executed */
  depth: number;
  fromStatusId: string;
  toStatusId: string;
  /** Exact op-log sequence number on the source record */
  opSeq: Int64;
  transitionedAtEpochMs: Int64;
  actorPrincipalId: string;
  /** Offline-readable snapshot surfaced automatically in Kosh UX provenance signals */
  snapshot: {
    sourceFormName: string;
    sourceRecordTitle: string;
    fromStatusLabel: string;
    toStatusLabel: string;
    transitionLabel: string;
    actorName: string;
  };
}

/**
 * Runtime execution record of a status transition on a parent record.
 * Maintains the forward link (`attachedRecordRef`) to the companion entry created
 * by `StatusTransition.attachedForm`, so reading a transition displays its attached record.
 */
export interface TransitionEvent {
  transitionEventId: string;
  transitionId: string;
  depth: number;
  fromStatusId: string;
  toStatusId: string;
  opSeq: Int64;
  transitionedAtEpochMs: Int64;
  actorPrincipalId: string;
  /** Forward reference to the companion entry created when `StatusTransition.attachedForm` was filled */
  attachedRecordRef?: RecordRefValue;
  signature: Ed25519String;
}

export interface StatusGraph {
  statuses: StatusNode[];
  transitions: StatusTransition[];
}

// ============================================================================
// 14. FRACTAL LEASE POLICY, HOOKS, VIEWS & COMPLETE FORM SCHEMA
// ============================================================================

export type TransportModeId = 'mode1_p2p' | 'mode2_ble' | 'mode3_lan' | 'mode4_cloud';

export interface FractalLeasePolicy {
  maxDelegationDepth: number;
  /** Companies Act Rule 3(1): Books of Account forms are locked to Depth 0 Primary */
  isBooksOfAccountForm: boolean;
  maxTtlSeconds: Int64;
  identityTrustMode: 'ORG_ROOT_ONLY' | 'LOCAL_PAIRING_ALLOWED';
  piiFieldsDelegable: boolean;
  requireParentKeyEscrow: boolean;
  requireUnconditionalAuditRollup: boolean;
  allowedTransports: TransportModeId[];
}

export type HookEvent =
  | 'before_record_insert'
  | 'after_record_insert'
  | 'before_status_change'
  | 'after_status_change'
  | 'on_lease_download'
  | 'on_lease_upload';

export interface FormHookRef {
  hookId: string;
  name: string;
  filepath: string;
  event: HookEvent;
  runtime: 'boa_ts' | 'wasmtime_rust';
  scope: 'global_authoritative' | 'local_pure';
  order: number;
  active: boolean;
}

export interface CompositeIndexSpec {
  name: string;
  fieldKeys: string[];
  unique?: boolean;
  whereClause?: string;
}

export interface FormViewSpec {
  viewId: string;
  label: string;
  kind: 'table' | 'kanban' | 'calendar' | 'map' | 'custom_ses_tsx';
  /** Visible column field keys for table/kanban cards */
  visibleFieldKeys?: string[];
  /** Custom SES React TSX script path in `.git/ui/views/` */
  sesScriptPath?: string;
}

export interface FormSchema {
  formId: string;
  technicalId: string;
  moduleId: string;
  displayName: string;
  description?: string;
  /** Monotonic schema epoch incremented on every committed `.textproto` migration */
  schemaEpoch: number;
  /** Field key(s) used to render a record's primary human title across search, lists & refs */
  titleFieldKeys: string[];

  fields: FieldsContainer;
  statusGraph: StatusGraph;
  fractalLeasePolicy: FractalLeasePolicy;
  hooks: FormHookRef[];
  indexes?: CompositeIndexSpec[];
  views?: FormViewSpec[];
}

/** Runtime record envelope persisted in local SQLite */
export interface FormRecordEnvelope {
  recordId: string;
  formId: string;
  schemaEpoch: number;
  /** Hierarchical fractal status path (e.g. ['customs_inspection', 'temp_audit', 'probe_reading']) */
  statusPath: string[];
  values: StructValue;
  syncPending: boolean;
  syncRejected?: boolean;
  lease?: {
    holderPrincipalId: string;
    holderDeviceId: string;
    expiresAtEpochMs: Int64;
    escrowKeyId?: string;
  };
  /**
   * Engine-managed, immutable provenance set automatically when this record was created
   * as the companion entry of a `StatusTransition` with `attachedForm`.
   * Surfaced via dedicated UX provenance signals whenever present (hidden otherwise).
   */
  transitionOrigin?: TransitionEventRef;
  /** Forward log of executed status transitions on this record (each carrying optional `attachedRecordRef`) */
  transitionHistory?: TransitionEvent[];
  createdAtEpochMs: Int64;
  updatedAtEpochMs: Int64;
  lastOpSeq: Int64;
  lastOpSignature: Ed25519String;
}
