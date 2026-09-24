//! System tables (build spec 6.4), created once at org creation and versioned by
//! `_meta.store_version`. Every table the later milestones need exists from the start, so no
//! milestone needs a store migration: users and agents (`kind`), nodes, enrolments, leases, the op
//! log, the worker outbox, migrations and acks, the script cache, the audit log, trash and blobs.

pub const STORE_VERSION: u32 = 1;

pub const SYSTEM_TABLES: &str = r#"
CREATE TABLE _meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

-- The applied schema: the form definitions the DDL of this file currently implements. Updated in
-- the same transaction as the DDL, so it can never disagree with the tables. The authored schema
-- lives in the git repo; the two are reconciled by migrations (Part 8).
CREATE TABLE _forms (
  form_id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL,
  textproto TEXT NOT NULL,
  schema_commit TEXT NOT NULL,
  applied_at INTEGER NOT NULL
) STRICT;

CREATE TABLE _users (
  id BLOB PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('human','agent')),
  pubkey BLOB,
  status TEXT NOT NULL CHECK (status IN ('active','revoked')),
  created_at INTEGER NOT NULL,
  auth_ttl_seconds INTEGER NOT NULL DEFAULT 0,
  meta TEXT NOT NULL DEFAULT '{}'
) STRICT;

CREATE TABLE _roles (
  role_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  builtin INTEGER NOT NULL DEFAULT 0 CHECK (builtin IN (0,1))
) STRICT;

CREATE TABLE _role_grants (
  role_id TEXT NOT NULL REFERENCES _roles(role_id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  action TEXT NOT NULL,
  row_filter TEXT,
  PRIMARY KEY (role_id, scope, action)
) STRICT;

CREATE TABLE _user_roles (
  user_id BLOB NOT NULL REFERENCES _users(id),
  role_id TEXT NOT NULL REFERENCES _roles(role_id),
  PRIMARY KEY (user_id, role_id)
) STRICT;

CREATE TABLE _nodes (
  node_id BLOB PRIMARY KEY,
  pubkey BLOB NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('primary','worker','replica')),
  user_id BLOB,
  enrolled_at INTEGER NOT NULL,
  last_seen_at INTEGER,
  last_seen_schema_head TEXT,
  status TEXT NOT NULL CHECK (status IN ('active','revoked','wiped','evicted'))
) STRICT;

CREATE TABLE _enrolments (
  token_hash BLOB PRIMARY KEY,
  user_id BLOB NOT NULL REFERENCES _users(id),
  expires_at INTEGER NOT NULL,
  used_at INTEGER
) STRICT;

CREATE TABLE _leases (
  lease_id BLOB PRIMARY KEY,
  form_id TEXT NOT NULL,
  record_id BLOB NOT NULL,
  node_id BLOB NOT NULL,
  user_id BLOB NOT NULL,
  granted_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  revoked_reason TEXT
) STRICT;
-- Together with the single writer, this makes a double grant impossible (build spec 7.3).
CREATE UNIQUE INDEX ux__leases_active ON _leases (form_id, record_id) WHERE revoked_at IS NULL;

-- The op log (Part 13). Primary and replica only.
CREATE TABLE _ops (
  epoch INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  op BLOB NOT NULL,
  hash BLOB NOT NULL,
  quorum_confirmed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (epoch, seq)
) STRICT;

-- Worker only: queued mutations awaiting the primary (build spec 7.6).
CREATE TABLE _outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('upload_draft','upload_back','discard','renew_lease')),
  form_id TEXT NOT NULL,
  record_id BLOB NOT NULL,
  payload BLOB NOT NULL,
  created_at INTEGER NOT NULL,
  attempted_at INTEGER,
  refusal BLOB
) STRICT;

CREATE TABLE _migrations (
  seq INTEGER PRIMARY KEY,
  form_id TEXT NOT NULL,
  applied_at INTEGER,
  from_commit TEXT NOT NULL,
  to_commit TEXT NOT NULL,
  ack_policy_result TEXT,
  rollback_of TEXT
) STRICT;

CREATE TABLE _migration_acks (
  seq INTEGER NOT NULL,
  node_id BLOB NOT NULL,
  acked_at INTEGER,
  evicted_at INTEGER,
  PRIMARY KEY (seq, node_id)
) STRICT;

CREATE TABLE _script_cache (
  path TEXT NOT NULL,
  commit_sha TEXT NOT NULL,
  compiled_js TEXT NOT NULL,
  compiled_at INTEGER NOT NULL,
  PRIMARY KEY (path, commit_sha)
) STRICT;

-- Append-only (non-negotiable #8). The triggers make UPDATE and DELETE impossible.
CREATE TABLE _audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  user_id BLOB NOT NULL,
  node_id BLOB NOT NULL,
  agent_id BLOB,
  action TEXT NOT NULL,
  form_id TEXT,
  record_id BLOB,
  detail TEXT NOT NULL DEFAULT '{}',
  commit_sha TEXT
) STRICT;
CREATE TRIGGER _audit_no_update BEFORE UPDATE ON _audit BEGIN SELECT RAISE(ABORT, '_audit is append-only'); END;
CREATE TRIGGER _audit_no_delete BEFORE DELETE ON _audit BEGIN SELECT RAISE(ABORT, '_audit is append-only'); END;

CREATE TABLE _trash (
  form_id TEXT NOT NULL,
  record_id BLOB NOT NULL,
  discarded_at INTEGER NOT NULL,
  ttl_expires_at INTEGER NOT NULL,
  PRIMARY KEY (form_id, record_id)
) STRICT;

CREATE TABLE _blobs (
  hash BLOB PRIMARY KEY,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  refcount INTEGER NOT NULL DEFAULT 0
) STRICT;
"#;
