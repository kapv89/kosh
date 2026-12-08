import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  Check,
  CheckCircle2,
  GitBranch,
  GitCommit,
  GitMerge,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Thermometer,
  XCircle,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { ActorBadge, SandboxBadge } from '../components/KoshBadges';
import { lintSwcAst } from '../utils/textproto';
import { CommitModal } from '../components/CommitModal';
import { resolveRecordStatus } from '../utils/statusGraph';

export const Screen13OrgScriptStudio: React.FC = () => {
  const {
    activeOrg,
    activeScript,
    isMobile,
    isTablet,
    navigate,
    commitOrgScriptCode,
    steerHitlAgent,
    approveAndMergeHitl,
    rejectHitlBranch,
  } = useKosh();

  const [code, setCode] = useState(activeScript?.code ?? '');
  const [showDiff, setShowDiff] = useState(false);
  const [simulateCrash, setSimulateCrash] = useState(false);
  const [mobilePane, setMobilePane] = useState<'preview' | 'code'>('preview');
  const [steerPrompt, setSteerPrompt] = useState(
    'Replace window.fetch with kosh.query("Pharma_Linehaul_Trip") and highlight excursions > 8°C',
  );
  const [commitOpen, setCommitOpen] = useState(false);

  useEffect(() => {
    if (activeScript) {
      setCode(activeScript.code);
      setSimulateCrash(false);
    }
  }, [activeScript]);

  const diagnostics = useMemo(() => lintSwcAst(code), [code]);

  if (!activeScript) {
    return (
      <div className="p-6 text-sm text-slate-500">
        No script selected.{' '}
        <button onClick={() => navigate('org_scripts')} className="text-blue-600 underline">
          Return to Org Scripts
        </button>
      </div>
    );
  }

  const isAgentBranch = activeScript.branch !== 'main';
  const isHitlPaused = activeScript.lastStatus === 'HITL Paused';

  const handleSteer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!steerPrompt.trim()) return;
    steerHitlAgent(activeScript.id, steerPrompt.trim());
  };

  return (
    <div className="h-full flex flex-col">
      {/* Studio Top Bar */}
      <div className={`${isMobile ? 'px-3 py-2.5' : 'px-4 py-2.5'} bg-white dark:bg-[#111114] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2 shrink-0`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => navigate('org_scripts')}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {activeScript.name}
              </h1>
              {!isMobile && <SandboxBadge runtime={activeScript.runtime} />}
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-semibold rounded-full ${
                  isAgentBranch
                    ? 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <GitBranch className="w-3 h-3" />
                {activeScript.branch}
              </span>
            </div>
            <div className="text-[10px] font-mono text-slate-500 truncate">{activeScript.filepath}</div>
          </div>
        </div>

        <div className={`flex items-center gap-2 ${isMobile ? 'w-full justify-between' : 'flex-wrap'}`}>
          {!isMobile && <ActorBadge type={activeScript.authorType} name={activeScript.authorName} />}
          <button
            onClick={() => {
              setShowDiff((v) => !v);
              if (isMobile) setMobilePane('code');
            }}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border ${
              showDiff
                ? 'bg-blue-600 text-white border-blue-600'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
            }`}
          >
            {showDiff ? 'Code Editor' : 'Diff vs main'}
          </button>
          <button
            disabled={diagnostics.length > 0}
            onClick={() => setCommitOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
          >
            <GitCommit className="w-3.5 h-3.5" />
            Commit
          </button>
        </div>

        {isMobile && (
          <div className="w-full grid grid-cols-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-0.5 text-xs">
            <button
              onClick={() => setMobilePane('preview')}
              className={`py-1.5 rounded-md font-medium ${
                mobilePane === 'preview' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              Live SES &amp; HITL
            </button>
            <button
              onClick={() => setMobilePane('code')}
              className={`py-1.5 rounded-md font-medium ${
                mobilePane === 'code' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              Code &amp; AST ({diagnostics.length})
            </button>
          </div>
        )}
      </div>

      {/* Main SplitView: Tabbed on Mobile, Vertical Split on Tablet, Side-by-Side on Desktop */}
      <div className={`flex-1 flex ${isMobile || isTablet ? 'flex-col' : 'flex-col lg:flex-row'} min-h-0 overflow-hidden`}>
        {/* LEFT PANE: Live SES Sandbox Preview + Interactive HITL Control Bar */}
        {(!isMobile || mobilePane === 'preview') && (
        <div
          className={`flex-1 flex flex-col bg-slate-50 dark:bg-[#09090B] ${
            isTablet ? 'border-b max-h-[52%]' : isMobile ? '' : 'border-b lg:border-b-0 lg:border-r'
          } border-slate-200 dark:border-slate-800 min-w-0 overflow-y-auto`}
        >
          {/* Preview Header Bar */}
          <div className="px-4 py-2 bg-white dark:bg-[#111114] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs shrink-0">
            <span className="font-mono text-[11px] text-slate-500">
              Live SES Compartment Preview · &lt;ErrorBoundaryCard&gt; Protected
            </span>
            <button
              onClick={() => setSimulateCrash((v) => !v)}
              className={`px-2 py-0.5 text-[10px] font-mono rounded ${
                simulateCrash
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-rose-600 dark:text-rose-400'
              }`}
            >
              {simulateCrash ? 'Restore SES Preview' : 'Simulate Runtime Crash'}
            </button>
          </div>

          {/* Interactive Agent HITL Steering Banner */}
          {isAgentBranch && (
            <div className="m-4 mb-0 rounded-xl border border-violet-300 dark:border-violet-700 bg-violet-50/90 dark:bg-violet-950/40 p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-violet-900 dark:text-violet-200">
                      Interactive HITL Studio · Silicon Employee Branch ({activeScript.branch})
                    </div>
                    <div className="text-[11px] text-violet-700 dark:text-violet-300">
                      Auto-Retry Bound: <strong className="font-mono">{activeScript.retryAttempt ?? 2}/{activeScript.maxRetries ?? 3}</strong> ·{' '}
                      {isHitlPaused
                        ? 'Paused after AST security violation — awaiting human steering.'
                        : 'Clean AST compile verified — ready for human co-sign & merge.'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => rejectHitlBranch(activeScript.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                  <button
                    disabled={diagnostics.length > 0}
                    onClick={() => approveAndMergeHitl(activeScript.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    Approve &amp; Merge to main
                  </button>
                </div>
              </div>

              <form onSubmit={handleSteer} className={`flex ${isMobile ? 'flex-col' : 'items-center'} gap-2`}>
                <input
                  value={steerPrompt}
                  onChange={(e) => setSteerPrompt(e.target.value)}
                  placeholder="Steer Silicon Employee in natural language..."
                  className="flex-1 px-3 py-2 sm:py-1.5 text-xs rounded-lg border border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-700 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Steer Agent
                </button>
              </form>
            </div>
          )}

          {/* Live Rendered Sandbox Canvas */}
          <div className="p-4 flex-1">
            {simulateCrash ? (
              <div className="rounded-xl border-2 border-rose-400 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-rose-800 dark:text-rose-200">
                  <AlertOctagon className="w-5 h-5 text-rose-600" />
                  <span>&lt;ErrorBoundaryCard&gt; Caught Sandbox Runtime Exception</span>
                </div>
                <pre className="p-3 rounded-lg bg-slate-950 text-rose-300 font-mono text-xs overflow-x-auto">
                  {`ReferenceError: sensorArray is not defined\n  at ColdChainControlTower (ses-compartment://${activeScript.filepath}:24:18)\n  at KoshSESBoundary (host-shell)`}
                </pre>
                <p className="text-xs text-rose-800 dark:text-rose-200">
                  Host Kosh shell and local SQLite engine remain completely unaffected. Fix the TSX on the right or rollback immediately.
                </p>
                <button
                  onClick={() => setSimulateCrash(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Rollback Compartment to Last Working Commit ({activeOrg.gitHeadSha})
                </button>
              </div>
            ) : diagnostics.length > 0 ? (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
                  <ShieldAlert className="w-5 h-5 text-amber-600" />
                  <span>SES Compartment Blocked by swc AST Validator</span>
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  Execution halted prior to mount because the script references forbidden host globals (e.g. <code className="font-mono">window.fetch</code>). Use the <strong>Steer Agent</strong> bar above or edit the code on the right to switch to <code className="font-mono">kosh.query()</code>.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] p-4 space-y-4 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Live Mounted SES Component · {activeScript.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      Bound to local SQLite ({activeOrg.records.length} records) · 0ms network latency
                    </div>
                  </div>
                  <span className="px-2 py-0.5 text-[10px] font-mono rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    COMPARTMENT LIVE
                  </span>
                </div>

                {/* Live Interactive Preview Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeOrg.records.slice(0, 4).map((rec) => {
                    const form = activeOrg.forms.find((f) => f.id === rec.formId);
                    const res = form ? resolveRecordStatus(form, rec, activeOrg.name) : null;
                    const temp = Number(rec.values.reefer_temp_c ?? 4.1);
                    const high = !Number.isNaN(temp) && temp > 8;
                    return (
                      <div
                        key={rec.id}
                        className={`rounded-lg border p-3 space-y-1.5 ${
                          high
                            ? 'border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span className="font-semibold text-blue-600 dark:text-blue-400">{rec.id}</span>
                          <span className="text-slate-500 truncate">{res?.leafNode.label ?? rec.statusPath[0]}</span>
                        </div>
                        <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                          {rec.title}
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className={high ? 'text-rose-600 font-bold inline-flex items-center gap-1' : 'text-emerald-600 inline-flex items-center gap-1'}>
                            <Thermometer className="w-3 h-3" />
                            {Number.isNaN(temp) ? 'Nominal' : `${temp.toFixed(1)} °C`}
                          </span>
                          <span className="text-slate-400">{res?.rootState ?? 'UPLOADED'}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
        )}

        {/* RIGHT PANE: Dark Code Editor + Collapsible swc AST Linter Drawer */}
        {(!isMobile || mobilePane === 'code') && (
        <div
          className={`${
            isMobile ? 'flex-1 w-full' : isTablet ? 'flex-1 w-full' : 'w-full lg:w-[48%] shrink-0'
          } bg-slate-950 text-slate-100 flex flex-col min-h-[260px]`}
        >
          <div className="px-3.5 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-slate-300 truncate min-w-0">{activeScript.filepath}</span>
            {diagnostics.length === 0 ? (
              <span className="inline-flex items-center gap-1 text-emerald-400 whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                AST: 0 errors
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-rose-400 whitespace-nowrap shrink-0">
                <ShieldAlert className="w-3.5 h-3.5" />
                {diagnostics.length} AST error(s)
              </span>
            )}
          </div>

          {showDiff ? (
            <pre className="flex-1 p-4 overflow-auto font-mono text-xs leading-relaxed text-slate-200 bg-slate-950">
              <div className="text-slate-400 mb-2">
                --- main/{activeScript.filepath}
                {'\n'}+++ {activeScript.branch}/{activeScript.filepath}
              </div>
              {code.split('\n').map((line, i) => {
                const isErr = line.includes('window.fetch');
                const isFix = line.includes('HITL-Steered') || line.includes('kosh.query');
                return (
                  <div
                    key={i}
                    className={
                      isErr
                        ? 'bg-rose-950/70 text-rose-300 px-1'
                        : isFix
                          ? 'bg-emerald-950/60 text-emerald-300 px-1'
                          : 'px-1'
                    }
                  >
                    {isErr ? `- ${line}` : isFix ? `+ ${line}` : `  ${line}`}
                  </div>
                );
              })}
            </pre>
          ) : (
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="flex-1 w-full p-4 bg-slate-950 text-sky-100 font-mono text-xs leading-relaxed resize-none focus:outline-none"
            />
          )}

          {/* swc AST Linter & Console Drawer */}
          <div className="border-t border-slate-800 bg-slate-900/90 p-3 max-h-40 overflow-y-auto space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              swc AST Security Linter &amp; SES Console
            </div>
            {diagnostics.length === 0 ? (
              <div className="text-[11px] font-mono text-emerald-400">
                ✓ All imports and globals verified. Safe to mount in hardened SES Compartment.
              </div>
            ) : (
              diagnostics.map((d, i) => (
                <div key={i} className="text-[11px] font-mono text-rose-300 flex items-start gap-2">
                  <span className="text-rose-400 shrink-0">L{d.line}:{d.column}</span>
                  <span>
                    <strong className="text-rose-200">{d.code}</strong> — {d.message}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
        )}
      </div>

      <CommitModal
        open={commitOpen}
        title="Commit Script to Local Embedded Git"
        defaultMessage={`feat(scripts): update ${activeScript.name}`}
        filesAffected={[activeScript.filepath]}
        onClose={() => setCommitOpen(false)}
        onConfirm={(msg) => commitOrgScriptCode(activeScript.id, code, msg)}
      />
    </div>
  );
};
