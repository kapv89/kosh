import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  GitCommit,
  Play,
  RotateCcw,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { SandboxBadge } from '../components/KoshBadges';
import { lintSwcAst } from '../utils/textproto';
import { CommitModal } from '../components/CommitModal';

export const Screen09FormHookEditor: React.FC = () => {
  const { activeHook, activeForm, isMobile, isTablet, navigate, commitHookCode } = useKosh();
  const [code, setCode] = useState(activeHook?.code ?? '');
  const [sampleJson, setSampleJson] = useState(activeHook?.samplePayload ?? '{}');
  const [benchTab, setBenchTab] = useState<'test' | 'schema' | 'diff'>('test');
  const [compactPane, setCompactPane] = useState<'code' | 'bench'>('code');
  const [dryRunResult, setDryRunResult] = useState<{
    status: 'commit' | 'rollback' | 'ast_blocked';
    ms: number;
    logs: string[];
  } | null>(null);
  const [commitOpen, setCommitOpen] = useState(false);

  useEffect(() => {
    if (activeHook) {
      setCode(activeHook.code);
      setSampleJson(activeHook.samplePayload);
      setDryRunResult(null);
    }
  }, [activeHook]);

  const diagnostics = useMemo(() => lintSwcAst(code), [code]);

  if (!activeHook) {
    return (
      <div className="p-6 text-sm text-slate-500">
        No hook selected.{' '}
        <button onClick={() => navigate('form_hooks')} className="text-blue-600 underline">
          Return to Form Hooks
        </button>
      </div>
    );
  }

  const runDryTest = (forceFail = false) => {
    if (diagnostics.length > 0) {
      setDryRunResult({
        status: 'ast_blocked',
        ms: 0.4,
        logs: diagnostics.map((d) => `[swc AST] L${d.line}: ${d.code} — ${d.message}`),
      });
      return;
    }

    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(sampleJson);
    } catch {
      setDryRunResult({
        status: 'rollback',
        ms: 0.3,
        logs: ['[Sandbox] Sample Record JSON parse error — dry-run aborted before transaction.'],
      });
      return;
    }

    const values = (parsed.values as Record<string, unknown>) ?? parsed;
    const temp = Number(values.reefer_temp_c ?? 4.0);
    const shouldFail = forceFail || (!Number.isNaN(temp) && temp > 8.0);

    if (shouldFail) {
      setDryRunResult({
        status: 'rollback',
        ms: activeHook.runtime === 'wasmtime_rust' ? 0.5 : 1.7,
        logs: [
          `[SQLite] BEGIN TRANSACTION (SAVEPOINT sp_dryrun)`,
          `[${activeHook.runtime}] Invoking ${activeHook.filepath} (${activeHook.event})`,
          `[kosh.fail] Aborted: Cold-chain / compliance invariant violated (reefer_temp_c=${temp}°C > 8.0°C).`,
          `[SQLite] ROLLBACK TO SAVEPOINT sp_dryrun — 0 rows modified.`,
        ],
      });
    } else {
      setDryRunResult({
        status: 'commit',
        ms: activeHook.runtime === 'wasmtime_rust' ? 0.4 : 1.2,
        logs: [
          `[SQLite] BEGIN TRANSACTION (SAVEPOINT sp_dryrun)`,
          `[${activeHook.runtime}] Invoking ${activeHook.filepath} (${activeHook.event})`,
          `[kosh.log] Invariants satisfied for record ${String(parsed.id ?? 'TEST-REC')}.`,
          `[SQLite] DRY-RUN PASSED — WOULD COMMIT (transaction rolled back cleanly).`,
        ],
      });
    }
  };

  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100">
      {/* Top IDE Bar */}
      <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate('form_hooks')}
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-white truncate">{activeHook.name}</span>
              <SandboxBadge runtime={activeHook.runtime} />
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                {activeHook.event}
              </span>
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              {activeHook.filepath} · HEAD {activeHook.lastCommitSha}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {diagnostics.length === 0 ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              swc AST clean
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-rose-400">
              <ShieldAlert className="w-3.5 h-3.5" />
              {diagnostics.length} AST error(s)
            </span>
          )}
          <button
            onClick={() => {
              runDryTest(false);
              if (isMobile) setCompactPane('bench');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 text-white"
          >
            <Play className="w-3.5 h-3.5" />
            Dry-Run
          </button>
          <button
            disabled={diagnostics.length > 0}
            onClick={() => setCommitOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white"
          >
            <GitCommit className="w-3.5 h-3.5" />
            Commit
          </button>
        </div>

        {(isMobile || isTablet) && (
          <div className="w-full grid grid-cols-2 rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
            <button
              onClick={() => setCompactPane('code')}
              className={`py-1.5 rounded-md font-medium ${
                compactPane === 'code' ? 'bg-slate-800 text-white' : 'text-slate-400'
              }`}
            >
              Code Editor
            </button>
            <button
              onClick={() => setCompactPane('bench')}
              className={`py-1.5 rounded-md font-medium ${
                compactPane === 'bench' ? 'bg-slate-800 text-white' : 'text-slate-400'
              }`}
            >
              Sandbox Test Bench
            </button>
          </div>
        )}
      </div>

      {/* Main Split: Left Code Editor + Right Sandbox Test Bench */}
      <div className={`flex-1 flex ${isMobile || isTablet ? 'flex-col' : 'flex-col lg:flex-row'} min-h-0 overflow-hidden`}>
        {/* Left Code Editor */}
        {(!(isMobile || isTablet) || compactPane === 'code') && (
        <div className="flex-1 flex flex-col min-w-0 min-h-[280px]">
          <div className="px-3 py-1.5 bg-slate-900/70 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>Zero-Network Deterministic Sandbox Editor</span>
            <button
              onClick={() => {
                if (!code.includes('fetch(')) {
                  setCode((c) => `${c}\n// Unauthorized network call test:\nfetch('https://external-api.example/leak');\n`);
                }
              }}
              className="text-amber-300 hover:underline text-[10px]"
            >
              + Test AST Network Block
            </button>
          </div>
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            className="flex-1 w-full p-4 bg-slate-950 text-sky-100 font-mono text-xs leading-relaxed resize-none focus:outline-none"
          />

          {diagnostics.length > 0 && (
            <div className="border-t border-rose-800/80 bg-rose-950/50 p-3 space-y-1 max-h-36 overflow-y-auto">
              {diagnostics.map((d, i) => (
                <div key={i} className="text-[11px] font-mono text-rose-200 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>
                      L{d.line}:{d.column} {d.code}
                    </strong>{' '}
                    — {d.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        )}

        {/* Right Sandbox Test Bench */}
        {(!(isMobile || isTablet) || compactPane === 'bench') && (
        <aside
          className={`${
            isMobile || isTablet ? 'flex-1 w-full' : 'w-full lg:w-[400px] border-t lg:border-t-0 lg:border-l'
          } shrink-0 bg-slate-900 border-slate-800 flex flex-col min-h-0`}
        >
          <div className="flex border-b border-slate-800 text-xs">
            {(
              [
                ['test', 'Dry-Run Bench'],
                ['schema', 'Schema Ref'],
                ['diff', 'Git Diff'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setBenchTab(id)}
                className={`flex-1 py-2.5 font-medium border-b-2 transition-colors ${
                  benchTab === id
                    ? 'border-blue-500 text-white bg-slate-800/50'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {benchTab === 'test' && (
              <>
                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1.5">
                    <span>Sample Record JSON Payload</span>
                    <button
                      onClick={() => runDryTest(true)}
                      className="text-rose-400 hover:underline text-[10px]"
                    >
                      Simulate kosh.fail() Rollback
                    </button>
                  </div>
                  <textarea
                    rows={8}
                    value={sampleJson}
                    onChange={(e) => setSampleJson(e.target.value)}
                    spellCheck={false}
                    className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-emerald-300 font-mono text-[11px] resize-none focus:outline-none focus:border-blue-500"
                  />
                </div>

                {dryRunResult && (
                  <div
                    className={`rounded-lg border p-3 space-y-2 ${
                      dryRunResult.status === 'commit'
                        ? 'border-emerald-700 bg-emerald-950/40'
                        : 'border-rose-700 bg-rose-950/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono font-semibold">
                      <span
                        className={
                          dryRunResult.status === 'commit' ? 'text-emerald-300' : 'text-rose-300'
                        }
                      >
                        {dryRunResult.status === 'commit'
                          ? '✓ WOULD COMMIT'
                          : dryRunResult.status === 'ast_blocked'
                            ? '✕ BLOCKED BY SWC AST'
                            : '✕ ROLLED BACK VIA kosh.fail()'}
                      </span>
                      <span className="text-[10px] text-slate-400">{dryRunResult.ms} ms</span>
                    </div>
                    <div className="space-y-1 font-mono text-[11px] text-slate-200">
                      {dryRunResult.logs.map((line, idx) => (
                        <div key={idx} className="leading-snug">
                          {line}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!dryRunResult && (
                  <div className="rounded-lg border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400 space-y-1">
                    <Terminal className="w-4 h-4 mx-auto text-slate-500" />
                    <div>Click &ldquo;Dry-Run Test&rdquo; to verify hook execution inside an isolated SQLite savepoint.</div>
                  </div>
                )}
              </>
            )}

            {benchTab === 'schema' && activeForm && (
              <div className="space-y-2">
                <div className="text-[11px] font-mono text-slate-400">
                  Typed Fields for {activeForm.technicalId}
                </div>
                {activeForm.fields.map((f) => (
                  <div
                    key={f.id}
                    className="p-2 rounded bg-slate-950 border border-slate-800 flex items-center justify-between text-[11px] font-mono"
                  >
                    <span className="text-sky-300">record.values.{f.id}</span>
                    <span className="text-slate-400">{f.type}</span>
                  </div>
                ))}
              </div>
            )}

            {benchTab === 'diff' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>HEAD ({activeHook.lastCommitSha}) vs Working Buffer</span>
                  <button
                    onClick={() => setCode(activeHook.code)}
                    className="inline-flex items-center gap-1 text-amber-300 hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Revert
                  </button>
                </div>
                <pre className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto whitespace-pre-wrap">
                  {code === activeHook.code
                    ? 'Working buffer matches last signed Git commit.'
                    : `--- a/${activeHook.filepath}\n+++ b/${activeHook.filepath}\n@@ Modified locally (uncommitted) @@\n+${code.split('\n').slice(0, 6).join('\n+')}`}
                </pre>
              </div>
            )}
          </div>
        </aside>
        )}
      </div>

      <CommitModal
        open={commitOpen}
        title="Commit Sandboxed Hook to Embedded Git"
        defaultMessage={`feat(hooks): update ${activeHook.name} (${activeHook.event})`}
        filesAffected={[activeHook.filepath]}
        onClose={() => setCommitOpen(false)}
        onConfirm={(msg) => commitHookCode(activeHook.id, code, msg)}
      />
    </div>
  );
};
