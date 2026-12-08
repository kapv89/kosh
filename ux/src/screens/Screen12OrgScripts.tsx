import React, { useState } from 'react';
import {
  Clock,
  Code2,
  GitBranch,
  Play,
  Sparkles,
  Terminal,
  Webhook,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { ActorBadge, SandboxBadge } from '../components/KoshBadges';
import { OrgScript } from '../types/kosh';

export const Screen12OrgScripts: React.FC = () => {
  const { activeOrg, isMobile, navigate, runOrgScriptNow } = useKosh();
  const [category, setCategory] = useState<'all' | OrgScript['category']>('all');

  const filtered = activeOrg.orgScripts.filter(
    (s) => category === 'all' || s.category === category,
  );

  return (
    <div className={`max-w-7xl mx-auto ${isMobile ? 'p-3.5 space-y-4' : 'p-5 space-y-5'}`}>
      <div className={`flex flex-col ${isMobile ? '' : 'sm:flex-row sm:items-center'} justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800`}>
        <div>
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h1 className={`${isMobile ? 'text-lg' : 'text-xl'} font-semibold tracking-tight text-slate-900 dark:text-white`}>
              Organization Scripts &amp; Custom SES UI Modules
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Scheduled crons, ad-hoc utilities, sovereign bot webhooks, and self-hosted React TSX UI modules tracked in local <code className="font-mono">.git</code>.
          </p>
        </div>

        <button
          onClick={() => {
            if (activeOrg.orgScripts[0]) {
              navigate('org_script_editor', { scriptId: activeOrg.orgScripts[0].id });
            }
          }}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-700 ${isMobile ? 'w-full' : 'shrink-0'}`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Open Live SES &amp; HITL Studio (S13)
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className={`flex items-center gap-1.5 ${isMobile ? 'overflow-x-auto pb-1 flex-nowrap' : 'flex-wrap'}`}>
        {(
          [
            ['all', `All (${activeOrg.orgScripts.length})`],
            ['ui_module', 'Custom UI (.tsx)'],
            ['cron', 'Cron'],
            ['webhook', 'Webhooks'],
            ['adhoc', 'Ad-Hoc'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setCategory(id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
              category === id
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Scripts List */}
      <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
        {filtered.map((script) => {
          const isHitl = script.lastStatus === 'HITL Paused';
          return (
            <div
              key={script.id}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-3 bg-white dark:bg-[#111114] ${
                isHitl
                  ? 'border-violet-400 dark:border-violet-700 ring-1 ring-violet-500/20'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {script.name}
                      </h2>
                      <SandboxBadge runtime={script.runtime} />
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {script.filepath}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded-full shrink-0 ${
                      isHitl
                        ? 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300'
                        : script.lastStatus === 'Success'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {script.lastStatus}
                  </span>
                </div>

                {isHitl && script.hitlError && (
                  <div className="p-2.5 rounded-lg bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 text-[11px] font-mono text-violet-900 dark:text-violet-200">
                    <strong>HITL Paused (Retry {script.retryAttempt}/{script.maxRetries}):</strong>{' '}
                    {script.hitlError}
                  </div>
                )}

                <div className="flex items-center gap-3 flex-wrap text-[11px] text-slate-500 font-mono">
                  <span className="inline-flex items-center gap-1">
                    {script.category === 'webhook' ? (
                      <Webhook className="w-3 h-3" />
                    ) : (
                      <Clock className="w-3 h-3" />
                    )}
                    {script.triggerLabel}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <GitBranch className="w-3 h-3" />
                    {script.branch}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <ActorBadge type={script.authorType} name={script.authorName} />
                  <span className="text-[10px] font-mono text-slate-400">{script.lastRun}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {script.category !== 'ui_module' && (
                  <button
                    onClick={() => runOrgScriptNow(script.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Play className="w-3.5 h-3.5 text-emerald-600" />
                    Run Now
                  </button>
                )}
                <button
                  onClick={() => navigate('org_script_editor', { scriptId: script.id })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg ${
                    isHitl
                      ? 'bg-violet-600 text-white hover:bg-violet-700'
                      : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  {isHitl ? 'Review & Steer Agent' : 'Open in Studio'}
                </button>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="md:col-span-2 p-10 text-center text-xs text-slate-500 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
            No scripts in this category for {activeOrg.name}.
          </div>
        )}
      </div>
    </div>
  );
};
