//! Org scripts run ad hoc (build spec 5.3, 9.2): `scripts/<id>.textproto` names the TypeScript
//! file, which exports `run(input: Json): Json`. A run is one transaction, like a hook, with the
//! org-script limits (60 s by default).

use std::time::{Duration, Instant};

use kosh_hooks::{
    runtime::{invoke, Invocation, Limits},
    value::HValue,
};
use kosh_proto::{schema::v1::OrgScriptDefinition, textproto};

use crate::{audit, hooks, Actor, DomainError, Org};

#[derive(Debug, Clone)]
pub struct Run {
    pub output: serde_json::Value,
    pub logs: Vec<String>,
    pub duration_ms: u128,
}

pub fn definition(org: &Org, script_id: &str) -> Result<OrgScriptDefinition, DomainError> {
    let text = org
        .repo
        .read_file(None, &format!("scripts/{script_id}.textproto"))
        .map_err(|_| DomainError::NotFound(format!("org script {script_id}")))?;
    Ok(textproto::parse(&String::from_utf8_lossy(&text))?)
}

pub fn run(
    org: &Org,
    actor: &Actor,
    script_id: &str,
    input: &serde_json::Value,
) -> Result<Run, DomainError> {
    let def = definition(org, script_id)?;
    if !def.enabled {
        return Err(DomainError::Conflict(format!(
            "org script {script_id} is disabled"
        )));
    }
    let head = org.repo.head()?;
    let limits = org
        .config
        .hook_limits
        .as_ref()
        .filter(|l| l.script_wall_clock_ms > 0)
        .map(|l| Limits {
            wall_clock: Duration::from_millis(u64::from(l.script_wall_clock_ms)),
            ..Limits::SCRIPT
        })
        .unwrap_or(Limits::SCRIPT);
    let started = Instant::now();
    org.store.write(|tx| {
        let c = hooks::compiled(tx, org, &def.script_path)?;
        let mut host = hooks::DomainHost {
            tx,
            org,
            actor,
            logs: Vec::new(),
            context: format!("script:{script_id}"),
        };
        let input_text = input.to_string();
        let seed = kosh_ids::blake2s256(format!("{script_id}\0{head}\0{input_text}").as_bytes());
        let out = invoke(
            Invocation {
                js: c.js,
                function: "run".into(),
                arg: HValue::from_json(input),
                event: HValue::Null,
                now_ms: crate::now_ms(),
                seed: u32::from_le_bytes([seed[0], seed[1], seed[2], seed[3]]),
                role: "primary",
                limits,
            },
            &mut host,
        )
        .map_err(hooks::map_error)?;
        audit(
            tx,
            actor,
            "script.run",
            None,
            None,
            &format!("{{\"script_id\":{script_id:?},\"commit\":\"{head}\"}}"),
        )?;
        Ok(Run {
            output: out.to_json(),
            logs: host.logs,
            duration_ms: started.elapsed().as_millis(),
        })
    })
}
