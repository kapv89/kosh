import React, { useState } from 'react';
import { GitCommit as GitCommitIcon, X, Database, AlertTriangle, ShieldCheck } from 'lucide-react';

interface CommitModalProps {
  open: boolean;
  title: string;
  defaultMessage: string;
  filesAffected: string[];
  sqlDiff?: string[];
  hasBreakingChanges?: boolean;
  onClose: () => void;
  onConfirm: (message: string) => void;
}

export const CommitModal: React.FC<CommitModalProps> = ({
  open,
  title,
  defaultMessage,
  filesAffected,
  sqlDiff,
  hasBreakingChanges,
  onClose,
  onConfirm,
}) => {
  const [message, setMessage] = useState(defaultMessage);

  React.useEffect(() => {
    if (open) setMessage(defaultMessage);
  }, [open, defaultMessage]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <GitCommitIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-lg px-3 py-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Signed with Depth-0 Root Ed25519 key &amp; committed atomically to local <code className="font-mono">.git</code> + SQLite.
            </span>
          </div>

          {hasBreakingChanges && (
            <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Removed fields are soft-archived in SQLite so offline peers replaying historical op-logs never crash during schema epoch migration.
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Mandatory Git Commit Message
            </label>
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g. feat(schema): add mandatory seal_photo field"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Files Modified in Embedded Git
            </div>
            <div className="flex flex-wrap gap-1.5">
              {filesAffected.map((f) => (
                <span
                  key={f}
                  className="px-2 py-0.5 text-xs font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                >
                  {f}
                </span>
              ))}
            </div>
          </div>

          {sqlDiff && sqlDiff.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                <Database className="w-3.5 h-3.5" />
                <span>Generated SQLite DDL Migration</span>
              </div>
              <pre className="p-3 rounded-lg bg-slate-950 text-emerald-300 text-xs font-mono overflow-x-auto max-h-40 border border-slate-800">
                {sqlDiff.join('\n')}
              </pre>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            disabled={!message.trim()}
            onClick={() => {
              onConfirm(message.trim());
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <GitCommitIcon className="w-3.5 h-3.5" />
            <span>Sign &amp; Commit</span>
          </button>
        </div>
      </div>
    </div>
  );
};
