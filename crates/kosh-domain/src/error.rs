//! Domain errors. Each maps to exactly one RPC `ErrorCode`, which is the `$.outcomes` catalogue of
//! spec/ui/05-outcomes.md.

use kosh_proto::rpc::v1::ErrorCode;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FieldError {
    pub field_id: String,
    pub reason: String,
}

#[derive(Debug, thiserror::Error)]
pub enum DomainError {
    #[error("TransitionNotPermitted: {from:?} → {to:?} is not a permitted transition (permitted: {permitted:?})")]
    TransitionNotPermitted {
        from: String,
        to: String,
        permitted: Vec<String>,
    },

    #[error("InvalidInput: {}", .0.iter().map(|e| format!("{}: {}", e.field_id, e.reason)).collect::<Vec<_>>().join("; "))]
    InvalidInput(Vec<FieldError>),

    #[error("InvalidSchema: {}", .0.iter().map(|e| e.to_string()).collect::<Vec<_>>().join("; "))]
    InvalidSchema(Vec<kosh_schema::SchemaError>),

    #[error("NotFound: {0}")]
    NotFound(String),

    #[error("Conflict: {0}")]
    Conflict(String),

    #[error("PermissionDenied: {action} on {scope}")]
    PermissionDenied { action: String, scope: String },

    #[error("AlreadyExists: {0}")]
    AlreadyExists(String),

    /// Changing an existing form is a migration, generated and applied in two steps (Part 8).
    #[error("MigrationRequired: form {0} already exists; changing it generates a migration")]
    MigrationRequired(String),

    /// A change the data does not permit, naming the records in the way.
    #[error("Refused: {reason}{}", if record_ids.is_empty() { String::new() } else { format!(" [records: {}]", record_ids.iter().map(|r| r.to_string()).collect::<Vec<_>>().join(", ")) })]
    Refused {
        reason: String,
        record_ids: Vec<kosh_ids::Uuid7>,
    },

    /// The migration's ack policy is not yet satisfied (build spec 7.7).
    #[error("MigrationPending: migration {seq} awaits acknowledgement from {} node(s)", pending.len())]
    MigrationPending {
        seq: u64,
        pending: Vec<kosh_ids::NodeId>,
    },

    /// A hook refused: `kosh.fail`, or an uncaught exception. The message is user-facing.
    #[error("RejectedByHook: {0}")]
    RejectedByHook(String),

    #[error("HookLimitExceeded: {0}")]
    HookLimitExceeded(String),

    #[error("WasmFailed: {0}")]
    WasmFailed(String),

    #[error("CompileFailed: {path}: {}", diagnostics.iter().map(|d| d.to_string()).collect::<Vec<_>>().join("; "))]
    CompileFailed {
        path: String,
        diagnostics: Vec<kosh_hooks::compile::Diagnostic>,
    },

    #[error("Internal: {0}")]
    Internal(String),
}

impl DomainError {
    pub fn code(&self) -> ErrorCode {
        match self {
            Self::TransitionNotPermitted { .. } => ErrorCode::TransitionNotPermitted,
            Self::InvalidInput(_) | Self::InvalidSchema(_) => ErrorCode::InvalidInput,
            Self::NotFound(_) => ErrorCode::NotFound,
            Self::Conflict(_) | Self::AlreadyExists(_) | Self::MigrationRequired(_) => {
                ErrorCode::Conflict
            }
            Self::PermissionDenied { .. } => ErrorCode::PermissionDenied,
            Self::Refused { .. } => ErrorCode::Conflict,
            Self::MigrationPending { .. } => ErrorCode::MigrationPending,
            Self::RejectedByHook(_) => ErrorCode::RejectedByHook,
            Self::HookLimitExceeded(_) => ErrorCode::HookLimitExceeded,
            Self::WasmFailed(_) => ErrorCode::WasmFailed,
            Self::CompileFailed { .. } => ErrorCode::CompileFailed,
            Self::Internal(_) => ErrorCode::Internal,
        }
    }

    pub fn invalid(field_id: &str, reason: impl Into<String>) -> Self {
        Self::InvalidInput(vec![FieldError {
            field_id: field_id.into(),
            reason: reason.into(),
        }])
    }
}

impl From<kosh_store::StoreError> for DomainError {
    fn from(e: kosh_store::StoreError) -> Self {
        match e {
            kosh_store::StoreError::OrgNotFound(o) => Self::NotFound(format!("org {o}")),
            kosh_store::StoreError::AlreadyExists(o) => Self::AlreadyExists(format!("org {o}")),
            other => Self::Internal(other.to_string()),
        }
    }
}

impl From<kosh_git::GitError> for DomainError {
    fn from(e: kosh_git::GitError) -> Self {
        Self::Internal(format!("git: {e}"))
    }
}

impl From<kosh_proto::textproto::TextprotoError> for DomainError {
    fn from(e: kosh_proto::textproto::TextprotoError) -> Self {
        Self::InvalidSchema(vec![kosh_schema::SchemaError {
            path: "textproto".into(),
            message: e.to_string(),
        }])
    }
}

impl From<kosh_store::records::ListError> for DomainError {
    fn from(e: kosh_store::records::ListError) -> Self {
        match e {
            kosh_store::records::ListError::Filter(f) => Self::InvalidInput(vec![FieldError {
                field_id: "filter".into(),
                reason: f.to_string(),
            }]),
            kosh_store::records::ListError::Store(s) => s.into(),
        }
    }
}

impl From<std::io::Error> for DomainError {
    fn from(e: std::io::Error) -> Self {
        Self::Internal(format!("io: {e}"))
    }
}
