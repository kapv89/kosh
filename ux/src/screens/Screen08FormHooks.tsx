import React, { useState } from 'react';
import {
  Activity,
  Code2,
  GitCommit,
  Plus,
  ShieldCheck,
  Webhook,
  X,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { SandboxBadge } from '../components/KoshBadges';
import { HookEvent } from '../types/kosh';

const HOOK_EVENTS: HookEvent[] = [
  'before_record_insert',
  'after_record_insert',
  'before_status_change',
  'after_status_change',
  'on_lease_download',
  'on_lease_upload',
];

export const Screen08FormHooks: React.FC = () => {
  const { activeOrg, activeForm, isMobile, navigate, toggleHookActive, createHook } = useKosh();
  const [newOpen, setNewOpen] = useState(false);
  const [name, setName] = useState('');
  const [event, setEvent] = useState<HookEvent>('before_status_change');
  const [runtime, setRuntime] = useState<'boa_ts' | 'wasmtime_rust'>('boa_ts');

  if (!activeForm) {
    return <div className="p-6 text-sm text-slate-500">No form selected.</div>;
  }

  const formHooks = activeOrg.hooks.filter((h) => h.formId === activeForm.id);

  return (
    <div className={`max-w-7xl mx-auto ${isMobile ? 'p-3.5 space-y-4' : 'p-5 space-y-5'}`}>
      <div className={`flex flex-col ${isMobile ? '' : 'sm:flex-row sm:items-center'} justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800`}>
        <div>
          <div className="flex items-center gap-2">
            <Webhook className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h1 className={`${isMobile ? 'text-lg' : 'text-xl'} font-semibold tracking-tight text-slate-900 dark:text-white`}>
              Form Lifecycle Hooks · {activeForm.name}
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Deterministic zero-network TypeScript (Boa) &amp; Rust (Wasmtime HPC) hooks running inside SQLite ACID transactions. Any <code className="font-mono">kosh.fail()</code> rolls back atomically.
          </p>
        </div>

        <button
          onClick={() => setNewOpen(true)}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 ${isMobile ? 'w-full' : 'shrink-0'}`}
        >
          <Plus className="w-4 h-4" />
          New Lifecycle Hook
        </button>
      </div>

      {/* Grouped by Lifecycle Event */}
      <div className="space-y-4">
        {HOOK_EVENTS.map((ev) => {
          const hooks = formHooks.filter((h) => h.event === ev);
          return (
            <div
              key={ev}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {ev}
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {hooks.length} hook{hooks.length === 1 ? '' : 's'}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {ev.startsWith('before_') ? 'ACID Guard (Can Abort via kosh.fail)' : 'Post-Commit / Lease Telemetry'}
                </span>
              </div>

              {hooks.length === 0 ? (
                <div className="px-4 py-4 text-xs text-slate-400 flex items-center justify-between">
                  <span>No hooks attached to {ev}.</span>
                  <button
                    onClick={() => {
                      setEvent(ev);
                      setNewOpen(true);
                    }}
                    className="text-blue-600 dark:text-blue-400 hover:underline text-[11px]"
                  >
                    + Attach Hook
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {hooks.map((h) => (
                    <div
                      key={h.id}
                      className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                            #{h.order}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {h.name}
                          </span>
                          <SandboxBadge runtime={h.runtime} />
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                              h.scope === 'global_authoritative'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            }`}
                          >
                            {h.scope === 'global_authoritative' ? 'Global Authoritative' : 'Local-Pure (Edge Safe)'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-500 flex-wrap">
                          <span>{h.filepath}</span>
                          <span className="inline-flex items-center gap-1">
                            <Activity className="w-3 h-3 text-emerald-500" />
                            {h.avgMs}ms avg · {h.successRate}% pass
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <GitCommit className="w-3 h-3" />
                            {h.lastCommitSha}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => toggleHookActive(h.id)}
                          className={`px-2.5 py-1 text-[11px] font-mono rounded-full border ${
                            h.active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:border-slate-700'
                          }`}
                        >
                          {h.active ? 'ACTIVE' : 'DISABLED'}
                        </button>
                        <button
                          onClick={() => navigate('form_hook_editor', { hookId: h.id })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90"
                        >
                          <Code2 className="w-3.5 h-3.5" />
                          Edit Code
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Create Hook Modal */}
      {newOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-semibold">Create Sandboxed Lifecycle Hook</h3>
              </div>
              <button onClick={() => setNewOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Hook Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Enforce Cold-Chain Excursion Guard"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Lifecycle Trigger</label>
                <select
                  value={event}
                  onChange={(e) => setEvent(e.target.value as HookEvent)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {HOOK_EVENTS.map((ev) => (
                    <option key={ev} value={ev}>
                      {ev}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Execution Sandbox</label>
                <select
                  value={runtime}
                  onChange={(e) => setRuntime(e.target.value as 'boa_ts' | 'wasmtime_rust')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="boa_ts">TypeScript / Boa Sandbox (Zero-Network)</option>
                  <option value="wasmtime_rust">Rust / Wasmtime HPC (Sub-millisecond)</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setNewOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                disabled={!name.trim()}
                onClick={() => {
                  createHook(activeForm.id, name.trim(), event, runtime);
                  setNewOpen(false);
                }}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Create &amp; Open Editor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
