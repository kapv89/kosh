//! Agents are users (build spec Part 16). M9 builds them; M0 fixes the seams so nothing needs a
//! schema change later: `_users.kind`, the `agent_id` audit column, and this trait.

/// Where an agent's inference comes from, selected per org in node config.
pub trait InferenceProvider: Send + Sync {
    fn complete(&self, prompt: &str) -> Result<String, InferenceError>;
}

#[derive(Debug)]
pub enum InferenceError {
    /// M9. Neither provider is implemented yet.
    NotImplemented,
}

/// A cloud model endpoint (Track A).
pub struct Cloud {
    pub endpoint: String,
}

/// A local intranet model server, for air-gapped deployments.
pub struct Local {
    pub ollama_url: String,
}

impl InferenceProvider for Cloud {
    fn complete(&self, _prompt: &str) -> Result<String, InferenceError> {
        Err(InferenceError::NotImplemented)
    }
}

impl InferenceProvider for Local {
    fn complete(&self, _prompt: &str) -> Result<String, InferenceError> {
        Err(InferenceError::NotImplemented)
    }
}
