import React from 'react';
import { GitBranch, GitCommit, RotateCcw, X, ShieldCheck, FileCode } from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { ActorBadge } from './KoshBadges';

export const GitRollbackDrawer: React.FC = () => {
  const { gitDrawerOpen, setGitDrawerOpen, activeOrg, rollbackToCommit } = useKosh();

  if (!gitDrawerOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
      onClick={() => setGitDrawerOpen(false)}
    >
      <div
        className="w-full max-w-md h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Embedded Git History &amp; Instant Rollback
              </h3>
            </div>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              {activeOrg.shortId}/.git · branch:{activeOrg.gitBranch} · HEAD {activeOrg.gitHeadSha}
            </p>
          </div>
          <button
            onClick={() => setGitDrawerOpen(false)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 bg-blue-50/70 dark:bg-blue-950/30 border-b border-blue-200/70 dark:border-blue-900/60 text-[11px] text-blue-800 dark:text-blue-300 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            Every schema, status graph, hook, and UI view is Git-tracked locally. Rollbacks run 100% offline with zero data loss.
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {activeOrg.gitHistory.map((commit, idx) => (
            <div
              key={`${commit.sha}-${idx}`}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <GitCommit className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                    {commit.sha}
                  </span>
                  {idx === 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      HEAD
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    Epoch {commit.schemaEpoch}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-slate-500">{commit.timestamp}</span>
              </div>

              <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                {commit.message}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <ActorBadge type={commit.authorType} name={commit.authorName} />
                {idx > 0 && (
                  <button
                    onClick={() => rollbackToCommit(commit.sha)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Rollback Here</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                {commit.filesChanged.map((file) => (
                  <span
                    key={file}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                  >
                    <FileCode className="w-2.5 h-2.5" />
                    {file}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
