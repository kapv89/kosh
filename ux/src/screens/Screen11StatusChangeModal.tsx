import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Webhook,
  X,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { LocalityPill, StatusPathBreadcrumb } from '../components/KoshBadges';
import { getAvailableTransitions, resolveRecordStatus } from '../utils/statusGraph';

export const Screen11StatusChangeModal: React.FC = () => {
  const {
    activeOrg,
    isMobile,
    statusChangeRecordId,
    statusChangeTargetStatus,
    statusChangeTargetDepth,
    closeStatusChange,
    transitionRecordStatus,
  } = useKosh();

  const record = activeOrg.records.find((r) => r.id === statusChangeRecordId);
  const form = activeOrg.forms.find((f) => f.id === record?.formId);

  const resolved = useMemo(
    () => (record && form ? resolveRecordStatus(form, record, activeOrg.name) : null),
    [activeOrg.name, form, record],
  );

  const options = useMemo(
    () => (record && form ? getAvailableTransitions(form, record, activeOrg.name) : []),
    [activeOrg.name, form, record],
  );

  const [selectedKey, setSelectedKey] = useState<string>('');
  const [extraValues, setExtraValues] = useState<Record<string, string>>({});
  const [simulateFail, setSimulateFail] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (statusChangeRecordId && options.length > 0) {
      const preferred =
        options.find(
          (o) =>
            o.toNode.id === statusChangeTargetStatus &&
            (statusChangeTargetDepth === null || o.depth === statusChangeTargetDepth),
        ) ??
        options.find((o) => !o.blockedReason) ??
        options[0];
      setSelectedKey(preferred ? `${preferred.depth}:${preferred.toNode.id}` : '');
      setExtraValues({});
      setSimulateFail(false);
      setErrorMsg(null);
    }
  }, [statusChangeRecordId, statusChangeTargetDepth, statusChangeTargetStatus, options.length]);

  if (!statusChangeRecordId || !record || !form || !resolved) return null;

  const selectedOption = options.find((o) => `${o.depth}:${o.toNode.id}` === selectedKey) ?? options[0];
  const reqFields = (selectedOption?.edge.requiredFields ?? [])
    .map((id) => form.fields.find((f) => f.id === id))
    .filter((f): f is NonNullable<typeof f> => Boolean(f));

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOption) return;
    const res = transitionRecordStatus(
      record.id,
      selectedOption.depth,
      selectedOption.toNode.id,
      extraValues,
      simulateFail,
    );
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Transition failed.');
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex ${
        isMobile ? 'items-end justify-center p-0' : 'items-end sm:items-center justify-center p-0 sm:p-4'
      } bg-slate-950/60 backdrop-blur-[2px]`}
      onClick={closeStatusChange}
    >
      <form
        onSubmit={handleConfirm}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          isMobile ? 'rounded-t-2xl max-h-[88vh]' : 'sm:max-w-lg rounded-t-2xl sm:rounded-xl max-h-[90vh]'
        } border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col`}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <div className="text-[10px] font-mono text-slate-400">
              Screen 11 · Atomic Status &amp; Locality Transition · {record.id}
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Execute Directed Workflow Edge
            </h3>
          </div>
          <button
            type="button"
            onClick={closeStatusChange}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Current Fractal Status Path */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
              Current Fractal Status Path
            </div>
            <StatusPathBreadcrumb
              segments={resolved.segments}
              lockedByPeer={resolved.isLockedByPeer}
            />
          </div>

          {/* Select Edge Across Active Nested Tiers */}
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Select Directed Edge (Triggers Physical Data Movement)
            </label>
            {options.length === 0 ? (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
                No outgoing transitions available.
              </div>
            ) : (
              <div className="space-y-1.5">
                {options.map((opt) => {
                  const key = `${opt.depth}:${opt.toNode.id}`;
                  const active = selectedKey === key;
                  return (
                    <button
                      type="button"
                      key={key}
                      onClick={() => {
                        setSelectedKey(key);
                        setErrorMsg(null);
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors space-y-1 ${
                        active
                          ? opt.blockedReason
                            ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40'
                            : 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-mono text-[10px] text-slate-500">
                          Level {opt.depth} · {opt.hubName}
                        </span>
                        {opt.blockedReason && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-mono font-semibold rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            <Lock className="w-2.5 h-2.5" />
                            EXIT BLOCKED
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap font-medium text-slate-900 dark:text-white">
                        <span>{opt.fromNode.label}</span>
                        <LocalityPill state={opt.fromNode.state} />
                        <ArrowRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>{opt.toNode.label}</span>
                        <LocalityPill state={opt.toNode.state} />
                      </div>
                      <div className="text-[11px] text-slate-500">{opt.localityEffect}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Rule #2 Guardrail Alert when trying to exit a DOWNLOADED status with active nested DOWNLOADED lease */}
          {selectedOption?.blockedReason && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">Nested Roll-Up Invariant Enforced</div>
                <div className="font-mono text-[11px] leading-relaxed">
                  {selectedOption.blockedReason}
                </div>
              </div>
            </div>
          )}

          {/* Dynamic Transition-Required Fields */}
          {selectedOption && !selectedOption.blockedReason && reqFields.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Transition-Required Fields ({reqFields.length})
              </div>
              {reqFields.map((field) => {
                const existing = record.values[field.id];
                return (
                  <div key={field.id}>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {field.label} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      value={extraValues[field.id] ?? (existing !== undefined ? String(existing) : '')}
                      onChange={(e) =>
                        setExtraValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                      }
                      placeholder={`Required for ${selectedOption.edge.label}`}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* Atomic ACID Hook Preview Box */}
          {selectedOption && !selectedOption.blockedReason && (
            <div className="rounded-lg border border-blue-200 dark:border-blue-800/80 bg-blue-50/50 dark:bg-blue-950/30 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-blue-900 dark:text-blue-200">
                  <Webhook className="w-3.5 h-3.5" />
                  Atomic ACID Transaction &amp; Hook Chain
                </span>
                <span className="text-[10px] font-mono text-blue-700 dark:text-blue-300">
                  {selectedOption.edge.allowOffline ? 'Offline-Safe' : 'Primary Required'}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                {selectedOption.edge.hooks.length > 0 ? (
                  <span>
                    Executes{' '}
                    <code className="font-mono text-blue-700 dark:text-blue-300">
                      {selectedOption.edge.hooks.join(', ')}
                    </code>{' '}
                    inside SQLite SAVEPOINT. Any <code className="font-mono">kosh.fail()</code> rolls back atomically.
                  </span>
                ) : (
                  <span>Protected by SQLite ACID transaction &amp; Ed25519 op-log signature.</span>
                )}
              </div>

              <label className="flex items-center justify-between pt-2 border-t border-blue-200/70 dark:border-blue-800/60 cursor-pointer">
                <span className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                  Simulate Hook Failure (Test <code className="font-mono">kosh.fail()</code> Rollback)
                </span>
                <input
                  type="checkbox"
                  checked={simulateFail}
                  onChange={(e) => {
                    setSimulateFail(e.target.checked);
                    setErrorMsg(null);
                  }}
                  className="accent-rose-600"
                />
              </label>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 p-3 flex items-start gap-2 text-xs text-rose-900 dark:text-rose-200">
              <AlertOctagon className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="font-mono text-[11px] leading-relaxed">{errorMsg}</div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            All-or-Nothing Commit
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeStatusChange}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedOption || Boolean(selectedOption.blockedReason)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Confirm Transition
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
