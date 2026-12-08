export type NodeRole = 'PRIMARY' | 'WORKER' | 'SUB-PRIMARY' | 'REPLICA';

export type TransportModeId =
  | 'mode1_p2p'
  | 'mode2_ble'
  | 'mode3_lan'
  | 'mode4_cloud'
  | 'offline';

/**
 * DataState is a metadata property of a StatusNode (just like badge color),
 * NOT an independent axis on a record. It signifies physical data locality.
 */
export type DataState = 'DRAFT' | 'UPLOADED' | 'DOWNLOADED' | 'DISCARDED';

export type ActorType = 'human' | 'agent' | 'bot';

export type ViewportMode = 'desktop' | 'tablet' | 'mobile';

export type ScreenId =
  | 'org_list'           // Screen 1
  | 'org_overview'       // Screen 2
  | 'org_acl'            // Screen 3
  | 'module'             // Screen 4
  | 'form_dashboard'     // Screen 5
  | 'status_graph'       // Screen 6
  | 'edit_form'          // Screen 7
  | 'form_hooks'         // Screen 8
  | 'form_hook_editor'   // Screen 9
  | 'record'             // Screen 10
  | 'status_change'      // Screen 11
  | 'org_scripts'        // Screen 12
  | 'org_script_editor'; // Screen 13

export type FieldType =
  | 'text'
  | 'integer'
  | 'float'
  | 'currency'
  | 'boolean'
  | 'enum'
  | 'date'
  | 'time'
  | 'datetime'
  | 'email'
  | 'username'
  | 'tel'
  | 'url'
  | 'address'
  | 'geojson'
  | 'barcode'
  | 'qrcode'
  | 'photo'
  | 'signature'
  | 'file'
  | 'pdf'
  | 'relation'
  | 'ledger_ref'
  | 'json'
  | 'computed';

export interface FormField {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  unique?: boolean;
  validationRegex?: string;
  defaultValue?: string;
  enumOptions?: string[];
  relationTarget?: string;
  readOnlySnapshot?: boolean;
  roleVisibility?: string[];
  pii?: boolean;
  description?: string;
}

export interface NestedStatusGraph {
  depth: number;
  hubName: string;
  statuses: StatusNode[];
  transitions: StatusTransition[];
}

export interface StatusNode {
  id: string;
  label: string;
  color: 'slate' | 'blue' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'violet';
  /** Physical locality inherited by any record in this status */
  state: DataState;
  isInitial?: boolean;
  isTerminal?: boolean;
  editableRoles: string[];
  hookCount: number;
  x: number;
  y: number;
  /**
   * Recursive Level n+1 sub-status graph — strictly permitted ONLY when state === 'DOWNLOADED'.
   * Non-DOWNLOADED statuses are leaf nodes.
   */
  nestedGraph?: NestedStatusGraph;
}

export interface StatusTransition {
  id: string;
  from: string;
  to: string;
  label: string;
  allowedRoles: string[];
  requiredFields: string[];
  hooks: string[];
  allowOffline: boolean;
}

export type HookEvent =
  | 'before_record_insert'
  | 'after_record_insert'
  | 'before_status_change'
  | 'after_status_change'
  | 'on_lease_download'
  | 'on_lease_upload';

export interface FormHook {
  id: string;
  formId: string;
  name: string;
  filepath: string;
  event: HookEvent;
  runtime: 'boa_ts' | 'wasmtime_rust';
  scope: 'global_authoritative' | 'local_pure';
  order: number;
  active: boolean;
  avgMs: number;
  successRate: number;
  lastCommitSha: string;
  code: string;
  previousCode?: string;
  samplePayload: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actorName: string;
  actorType: ActorType;
  action: string;
  detail: string;
  signatureShort: string;
  commitOrOpSeq: string;
}

export interface PendingOp {
  seq: number;
  timestamp: string;
  opType: 'MUTATE_FIELD' | 'TRANSITION_STATUS' | 'CREATE_DRAFT';
  summary: string;
  bytes: number;
  signedBy: string;
}

export interface RecordItem {
  id: string;
  formId: string;
  title: string;
  /**
   * Hierarchical fractal status path, e.g.:
   *   ['scheduled'] (Level 0)
   *   ['customs_inspection', 'temp_audit', 'probe_reading'] (Level 0 -> Level 1 -> Level 2)
   * Physical DataState is ALWAYS derived from the StatusNode(s) in this path.
   */
  statusPath: string[];
  syncPending: boolean;
  syncRejected?: boolean;
  syncRejectedTrace?: string;
  /** Active lease holder when the deepest DOWNLOADED status in statusPath is held by a worker/sub-primary */
  leaseOwner?: string;
  leaseOwnerType?: ActorType;
  /** True if the active DOWNLOADED lease belongs to the current user/device */
  leaseHolderIsMe?: boolean;
  leaseTtlMinutes?: number;
  leaseTtlTotalMinutes?: number;
  originDevice: string;
  updatedAt: string;
  values: Record<string, string | number | boolean>;
  auditTrail: AuditEvent[];
  pendingOps: PendingOp[];
}

export interface FractalLeasePolicy {
  maxDelegationDepth: number;
  isBooksOfAccountForm: boolean;
  maxTtlSeconds: number;
  identityTrustMode: 'ORG_ROOT_ONLY' | 'LOCAL_PAIRING_ALLOWED';
  piiFieldsDelegable: boolean;
  requireParentKeyEscrow: boolean;
  requireUnconditionalAuditRollup: boolean;
  allowedTransports: TransportModeId[];
}

export interface FormDefinition {
  id: string;
  moduleId: string;
  name: string;
  technicalId: string;
  description: string;
  schemaEpoch: number;
  fields: FormField[];
  statuses: StatusNode[];
  transitions: StatusTransition[];
  fractalPolicy: FractalLeasePolicy;
  customViewScriptId?: string;
}

export interface ModuleDefinition {
  id: string;
  name: string;
  description: string;
  icon: 'truck' | 'ledger' | 'shield' | 'zap' | 'users' | 'message';
  formIds: string[];
}

export interface Principal {
  id: string;
  name: string;
  handle: string;
  type: ActorType;
  role: string;
  status: 'Active' | 'TTL Expiring' | 'Revoked';
  devicesCount: number;
  authTtlPolicy: string;
  llmRoute?: string;
  maxAutoRetries?: number;
  scopedBypasses?: { scope: string; enabled: boolean }[];
  responsibleOfficer?: string;
  ed25519Pub: string;
}

export interface EnrolledDevice {
  id: string;
  deviceName: string;
  ownerName: string;
  ownerType: ActorType;
  role: NodeRole;
  fingerprint: string;
  transport: TransportModeId;
  ttlRemainingPct: number;
  ttlLabel: string;
  lastSeen: string;
  leasedCount: number;
}

export interface OrgScript {
  id: string;
  name: string;
  filepath: string;
  category: 'cron' | 'adhoc' | 'webhook' | 'ui_module';
  triggerLabel: string;
  runtime: 'boa_ts' | 'wasmtime_rust' | 'ses_tsx';
  lastStatus: 'Success' | 'Failed' | 'HITL Paused';
  lastRun: string;
  branch: string;
  authorName: string;
  authorType: ActorType;
  retryAttempt?: number;
  maxRetries?: number;
  hitlError?: string;
  code: string;
  mainBranchCode: string;
  previewPreset?: 'dispatch_tower' | 'telegram_inbox' | 'psu_audit' | 'generic_dashboard';
}

export interface GitCommit {
  sha: string;
  branch: string;
  message: string;
  authorName: string;
  authorType: ActorType;
  timestamp: string;
  filesChanged: string[];
  schemaEpoch: number;
}

export interface PeerNode {
  id: string;
  name: string;
  role: NodeRole;
  transport: TransportModeId;
  latencyMs: number;
  lastAckSeq: number;
  status: 'Online' | 'Degraded' | 'Offline';
}

export interface TransportConfig {
  id: TransportModeId;
  priority: number;
  label: string;
  shortLabel: string;
  protocol: string;
  enabled: boolean;
  latencyMs: number;
}

export interface QuarantinedItem {
  id: string;
  recordId: string;
  formName: string;
  reason: string;
  timestamp: string;
  localEditsCount: number;
}

export interface Organization {
  id: string;
  shortId: string;
  name: string;
  subtitle: string;
  deviceRole: NodeRole;
  sqliteSizeMb: number;
  gitCommitCount: number;
  gitHeadSha: string;
  gitBranch: string;
  schemaEpoch: number;
  activeTransport: TransportModeId;
  lastSyncLabel: string;
  pendingOpsCount: number;
  authTtlPct: number;
  authTtlLabel: string;
  llmMode: string;
  modules: ModuleDefinition[];
  forms: FormDefinition[];
  hooks: FormHook[];
  records: RecordItem[];
  principals: Principal[];
  devices: EnrolledDevice[];
  orgScripts: OrgScript[];
  gitHistory: GitCommit[];
  peers: PeerNode[];
  transports: TransportConfig[];
  quarantinedItems: QuarantinedItem[];
}
