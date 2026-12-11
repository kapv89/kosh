import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Clock,
  Code2,
  CornerDownRight,
  Download,
  ExternalLink,
  FileText,
  GitGraph,
  HardDriveDownload,
  Layers,
  Lock,
  Save,
  Shield,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import {
  ActorBadge,
  LocalityPill,
  StatusLocalityBadge,
  StatusPathBreadcrumb,
  TTLCountdown,
} from '../components/KoshBadges';
import { getAvailableTransitions, resolveRecordStatus } from '../utils/statusGraph';

export const Screen10Record: React.FC = () => {
  const {
    activeOrg,
    activeForm,
    activeRecord,
    isMobile,
    isTablet,
    navigate,
    saveRecordFieldValues,
    openStatusChange,
  } = useKosh();

  const [formValues, setFormValues] = useState<Record<string, string | number | boolean>>({});
  const [sideTab, setSideTab] = useState<'custody' | 'audit' | 'graph' | 'oplog'>('custody');
  const [dirty, setDirty] = useState(false);
  const [fetchedResources, setFetchedResources] = useState<Record<string, boolean>>({});

  const form = activeOrg.forms.find((f) => f.id === activeRecord?.formId) ?? activeForm;

  useEffect(() => {
    if (activeRecord) {
      setFormValues(activeRecord.values);
      setDirty(false);
      setFetchedResources({});
    }
  }, [activeRecord]);

  const resolved = useMemo(() => {
    if (!form || !activeRecord) return null;
    return resolveRecordStatus(form, activeRecord, activeOrg.name);
  }, [activeOrg.name, activeRecord, form]);

  const availableTransitions = useMemo(() => {
    if (!form || !activeRecord) return [];
    return getAvailableTransitions(form, activeRecord, activeOrg.name);
  }, [activeOrg.name, activeRecord, form]);

  if (!activeRecord || !form || !resolved) {
    return (
      <div className="p-6 text-sm text-slate-500">
        No record selected.{' '}
        <button onClick={() => navigate('form_dashboard')} className="text-blue-600 underline">
          Back to Form Dashboard
        </button>
      </div>
    );
  }

  const isEditable = resolved.isEditableOnThisDevice;
  const primaryTransition = availableTransitions.find((t) => !t.blockedReason);

  const handleFieldChange = (fieldId: string, val: string | number | boolean) => {
    setFormValues((prev) => ({ ...prev, [fieldId]: val }));
    setDirty(true);
  };

  const handleSave = () => {
    saveRecordFieldValues(activeRecord.id, formValues);
    setDirty(false);
  };

  return (
    <div className={`max-w-7xl mx-auto ${isMobile ? 'p-3.5 space-y-3.5' : 'p-5 space-y-4'}`}>
      {/* Sticky Record Header */}
      <div
        className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] ${
          isMobile ? 'p-3.5' : 'p-4'
        } space-y-3`}
      >
        <div
          className={`flex flex-col ${
            isMobile || isTablet ? '' : 'lg:flex-row lg:items-center'
          } justify-between gap-3`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <button
              onClick={() => navigate('form_dashboard', { formId: form.id })}
              className="mt-0.5 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
              title="Back to Form Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400">
                  {activeRecord.id}
                </span>
                <StatusLocalityBadge
                  label={resolved.rootNode.label}
                  color={resolved.rootNode.color}
                  state={resolved.rootState}
                  lockedByPeer={resolved.isLockedByPeer}
                  syncPending={activeRecord.syncPending}
                  syncRejected={activeRecord.syncRejected}
                />
              </div>

              {/* Fractal Status Path Breadcrumb when nested inside a DOWNLOADED status */}
              {resolved.segments.length > 1 && (
                <div>
                  <StatusPathBreadcrumb
                    segments={resolved.segments}
                    lockedByPeer={resolved.isLockedByPeer}
                  />
                </div>
              )}

              <h1 className="text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                {activeRecord.title}
              </h1>
              <div className="text-[11px] font-mono text-slate-500">
                {form.technicalId} · Origin: {activeRecord.originDevice} · Updated {activeRecord.updatedAt}
              </div>
            </div>
          </div>

          {/* Workflow Transition & Local Save Controls (No decoupled state toggles!) */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {isEditable && (
              <button
                disabled={!dirty}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
              >
                <Save className="w-3.5 h-3.5" />
                Save Local SQLite
              </button>
            )}

            {primaryTransition && !resolved.isLockedByPeer && (
              <button
                onClick={() =>
                  openStatusChange(
                    activeRecord.id,
                    primaryTransition.toNode.id,
                    primaryTransition.depth,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                title={primaryTransition.localityEffect}
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>
                  {primaryTransition.depth > 0 ? `L${primaryTransition.depth}: ` : ''}
                  {primaryTransition.edge.label}
                </span>
              </button>
            )}

            {availableTransitions.length > 0 && !resolved.isLockedByPeer && (
              <button
                onClick={() => openStatusChange(activeRecord.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Change Status ({availableTransitions.length})
              </button>
            )}
          </div>
        </div>

        {/* Locality Banners Derived Strictly from StatusNode.state */}
        {resolved.isLockedByPeer && (
          <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                <strong>Read-Only (Status &ldquo;{resolved.rootNode.label}&rdquo; has state: DOWNLOADED):</strong>{' '}
                Exclusive write lease is currently held by <strong>{activeRecord.leaseOwner}</strong>. Fields unlock once the peer transitions the record back to an <code className="font-mono">UPLOADED</code> status.
              </span>
            </div>
            {activeRecord.leaseTtlMinutes !== undefined && (
              <TTLCountdown
                minutesRemaining={activeRecord.leaseTtlMinutes}
                totalMinutes={activeRecord.leaseTtlTotalMinutes ?? 240}
              />
            )}
          </div>
        )}

        {resolved.rootState === 'DOWNLOADED' && !resolved.isLockedByPeer && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
            <span>
              <strong>Active Local Write Lease (inherited from &ldquo;{resolved.rootNode.label}&rdquo; [DOWNLOADED]):</strong>{' '}
              Mutations commit to local SQLite offline. Transition to an <code className="font-mono">UPLOADED</code> status to sync &amp; release.
            </span>
            {activeRecord.leaseTtlMinutes !== undefined && (
              <TTLCountdown
                minutesRemaining={activeRecord.leaseTtlMinutes}
                totalMinutes={activeRecord.leaseTtlTotalMinutes ?? 240}
              />
            )}
          </div>
        )}

        {resolved.rootState === 'UPLOADED' && (
          <div className="rounded-lg border border-sky-200 dark:border-sky-800/80 bg-sky-50/60 dark:bg-sky-950/30 px-3.5 py-2 text-xs text-sky-900 dark:text-sky-200">
            <strong>Primary-Resident Snapshot (inherited from &ldquo;{resolved.rootNode.label}&rdquo; [UPLOADED]):</strong>{' '}
            Resides on {activeOrg.name}. To edit offline or claim an exclusive lease, transition this record into a <code className="font-mono">DOWNLOADED</code> status.
          </div>
        )}

        {activeRecord.syncRejected && (
          <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Authoritative Hook Rejected Queued Op (<code className="font-mono">sync_rejected</code>)
              </div>
              <div className="font-mono text-[11px] mt-1 text-rose-700 dark:text-rose-300">
                {activeRecord.syncRejectedTrace}
              </div>
              <div className="text-[11px] mt-1">
                Correct the field values below, save locally, and re-run the outgoing status transition.
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Engine-Managed Provenance Banner (Option 1: FormRecordEnvelope.transitionOrigin) */}
      {activeRecord.transitionOrigin && (
        <div
          data-testid="transition-origin-banner"
          className="rounded-xl border border-violet-300 dark:border-violet-800/80 bg-violet-50/75 dark:bg-violet-950/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 p-1.5 rounded-lg bg-violet-100 dark:bg-violet-900/60 text-violet-700 dark:text-violet-300 shrink-0">
              <CornerDownRight className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-violet-200/80 dark:bg-violet-900 text-violet-900 dark:text-violet-200">
                  Originating Status Transition · transitionOrigin
                </span>
                <span className="text-[10px] font-mono text-violet-700/80 dark:text-violet-300/80">
                  Engine-managed envelope provenance · op#{activeRecord.transitionOrigin.opSeq}
                </span>
              </div>
              <div className="text-xs text-slate-900 dark:text-slate-100 leading-snug">
                Created atomically during{' '}
                <strong>{activeRecord.transitionOrigin.snapshot.transitionLabel}</strong> on{' '}
                <span className="font-semibold">
                  {activeRecord.transitionOrigin.snapshot.sourceFormName}
                </span>{' '}
                <code className="font-mono text-violet-700 dark:text-violet-300 font-semibold">
                  {activeRecord.transitionOrigin.sourceRecordId}
                </code>{' '}
                <span className="text-slate-500 dark:text-slate-400">
                  ({activeRecord.transitionOrigin.snapshot.fromStatusLabel} →{' '}
                  {activeRecord.transitionOrigin.snapshot.toStatusLabel} · L
                  {activeRecord.transitionOrigin.depth})
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                {activeRecord.transitionOrigin.snapshot.sourceRecordTitle} · by{' '}
                {activeRecord.transitionOrigin.actorName} ·{' '}
                {activeRecord.transitionOrigin.transitionedAt}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              navigate('record', {
                formId: activeRecord.transitionOrigin!.sourceFormId,
                recordId: activeRecord.transitionOrigin!.sourceRecordId,
              })
            }
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-700 shrink-0"
          >
            <span>Open Source Record</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 2-Column Body */}
      <div className={`grid grid-cols-1 ${isMobile || isTablet ? '' : 'lg:grid-cols-12'} gap-4`}>
        {/* Left 7 Cols: Dynamic Schema Fields */}
        <div
          className={`${
            isMobile || isTablet ? '' : 'lg:col-span-7'
          } rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] ${
            isMobile ? 'p-3.5' : 'p-5'
          } space-y-4`}
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Schema Fields ({form.fields.length}) · Epoch v{form.schemaEpoch}
            </h2>
            <span className="text-[11px] font-mono text-slate-400">
              {isEditable ? `UNLOCKED (${resolved.leafState})` : `READ-ONLY (${resolved.rootState})`}
            </span>
          </div>

          <div className={`grid grid-cols-1 ${isMobile ? '' : 'sm:grid-cols-2'} gap-4`}>
            {form.fields.map((field) => {
              const val = formValues[field.id] ?? '';
              const fieldDisabled = !isEditable || Boolean(field.readOnlySnapshot);
              const isResourceField =
                field.type === 'file' ||
                field.type === 'image' ||
                field.type === 'photo' ||
                field.type === 'pdf' ||
                field.type === 'audio' ||
                field.type === 'video';
              const isNumericField =
                field.type === 'integer' ||
                field.type === 'float' ||
                field.type === 'decimal' ||
                field.type === 'money' ||
                field.type === 'currency' ||
                field.type === 'percent' ||
                field.type === 'quantity' ||
                field.type === 'rating';
              const isFullWidth =
                field.type === 'address' ||
                field.type === 'json' ||
                field.type === 'code' ||
                field.type === 'long_text' ||
                field.type === 'rich_text' ||
                isResourceField;
              const isMaterialized = Boolean(fetchedResources[field.id]);
              const isPii =
                Boolean(field.pii) ||
                (field.piiClassification !== undefined && field.piiClassification !== 'none');

              return (
                <div
                  key={field.id}
                  className={isFullWidth ? 'sm:col-span-2' : ''}
                >
                  <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    <span className="truncate">
                      {field.label}
                      {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {field.type}
                      {field.unitOfMeasure ? ` (${field.unitOfMeasure})` : ''}
                      {isPii ? ' · PII' : ''}
                      {field.fullTextSearch ? ' · FTS5' : ''}
                      {field.snapshotMode
                        ? ` · ${field.snapshotMode}`
                        : field.readOnlySnapshot
                        ? ' · snap'
                        : ''}
                    </span>
                  </label>

                  {field.type === 'boolean' ? (
                    <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-xs">
                      <input
                        type="checkbox"
                        disabled={fieldDisabled}
                        checked={Boolean(val)}
                        onChange={(e) => handleFieldChange(field.id, e.target.checked)}
                        className="accent-blue-600"
                      />
                      <span>{Boolean(val) ? 'True / Verified' : 'False / Unverified'}</span>
                    </label>
                  ) : field.type === 'enum' && field.enumOptions ? (
                    <select
                      disabled={fieldDisabled}
                      value={String(val)}
                      onChange={(e) => handleFieldChange(field.id, e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:bg-slate-100 dark:disabled:bg-slate-900/70 disabled:text-slate-500"
                    >
                      {field.enumOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'code' ? (
                    <div className="rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
                      <div
                        data-testid="record-code-passive-notice"
                        className="flex items-center justify-between gap-2 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800/70 text-[10px] text-amber-900 dark:text-amber-200"
                      >
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Code2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>
                            Passive Data Snippet ({field.codeLanguage ?? 'plain'}) · Never executed
                            by Kosh — use Form Hooks (S8) or Org Scripts (S12) for executable logic.
                          </span>
                        </span>
                        <span className="font-mono font-semibold uppercase px-1.5 py-0.5 rounded bg-amber-200/70 dark:bg-amber-900/80 shrink-0">
                          DATA ONLY
                        </span>
                      </div>
                      <textarea
                        rows={4}
                        disabled={fieldDisabled}
                        value={String(val)}
                        onChange={(e) => handleFieldChange(field.id, e.target.value)}
                        className="w-full px-3 py-2 text-[11px] font-mono bg-slate-950 text-emerald-300 disabled:opacity-80 focus:outline-none"
                      />
                    </div>
                  ) : isResourceField ? (
                    <div
                      data-testid={`lazy-resource-${field.id}`}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 p-3 space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 font-semibold">
                                {isMaterialized
                                  ? 'Uint8Array Materialized · BLAKE2s Verified'
                                  : 'ResourceId (Peer Chain · Lazy)'}
                              </span>
                            </div>
                            <div className="font-mono text-[11px] text-slate-700 dark:text-slate-200 truncate mt-0.5">
                              {String(val) || '(No ResourceId attached)'}
                            </div>
                          </div>
                        </div>

                        {String(val).trim() !== '' && (
                          <button
                            type="button"
                            onClick={() =>
                              setFetchedResources((prev) => ({
                                ...prev,
                                [field.id]: !prev[field.id],
                              }))
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg shrink-0 ${
                              isMaterialized
                                ? 'border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : 'bg-blue-600 text-white hover:bg-blue-700'
                            }`}
                          >
                            {isMaterialized ? (
                              <>
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Evict Local Bytes</span>
                              </>
                            ) : (
                              <>
                                <HardDriveDownload className="w-3.5 h-3.5" />
                                <span>Fetch Uint8Array from Primary</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {isMaterialized && (
                        <div
                          data-testid={`lazy-resource-loaded-${field.id}`}
                          className="rounded-md border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-2 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2 flex-wrap"
                        >
                          <span className="inline-flex items-center gap-1.5 font-mono">
                            <Download className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Streamed Uint8Array(142,816 B) from Primary · BLAKE2s: 9f4a..7c2e
                            </span>
                          </span>
                          <span className="text-[10px] font-mono opacity-80">
                            Cached in local SQLite blob store
                          </span>
                        </div>
                      )}

                      {!fieldDisabled && (
                        <input
                          type="text"
                          value={String(val)}
                          onChange={(e) => handleFieldChange(field.id, e.target.value)}
                          placeholder="res://primary-node/blobs/..."
                          className="w-full px-2.5 py-1.5 text-[11px] font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      )}
                    </div>
                  ) : field.type === 'secret' ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/30 text-xs font-mono text-rose-800 dark:text-rose-200">
                      <span className="inline-flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>XChaCha20-Poly1305 · ••••••••••••</span>
                      </span>
                      <span className="text-[10px] text-rose-600 dark:text-rose-400">
                        Envelope-encrypted
                      </span>
                    </div>
                  ) : field.type === 'long_text' || field.type === 'rich_text' ? (
                    <textarea
                      rows={3}
                      disabled={fieldDisabled}
                      value={String(val)}
                      onChange={(e) => handleFieldChange(field.id, e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:bg-slate-100 dark:disabled:bg-slate-900/70 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  ) : (
                    <input
                      disabled={fieldDisabled}
                      type={isNumericField ? 'number' : 'text'}
                      step={
                        field.type === 'money' ||
                        field.type === 'decimal' ||
                        field.type === 'currency'
                          ? '0.01'
                          : field.type === 'float' ||
                            field.type === 'percent' ||
                            field.type === 'quantity'
                          ? '0.1'
                          : undefined
                      }
                      value={String(val)}
                      onChange={(e) =>
                        handleFieldChange(
                          field.id,
                          isNumericField ? Number(e.target.value) : e.target.value,
                        )
                      }
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:bg-slate-100 dark:disabled:bg-slate-900/70 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  )}
                  {field.description && (
                    <div className="text-[10px] text-slate-400 mt-1">{field.description}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 5 Cols: Fractal Status Path & Custody / Audit / Transitions / Raw Op-Log */}
        <div
          className={`${
            isMobile || isTablet ? '' : 'lg:col-span-5'
          } rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] overflow-hidden flex flex-col`}
        >
          <div className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium">
            {(
              [
                ['custody', 'Status Path', <Layers className="w-3.5 h-3.5" key="c" />],
                ['graph', `Edges (${availableTransitions.length})`, <GitGraph className="w-3.5 h-3.5" key="g" />],
                ['audit', 'Audit', <Clock className="w-3.5 h-3.5" key="a" />],
                ['oplog', `Ops (${activeRecord.pendingOps.length})`, <Terminal className="w-3.5 h-3.5" key="o" />],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                onClick={() => setSideTab(id)}
                className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition-colors ${
                  sideTab === id
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/40 dark:bg-blue-950/20'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {icon}
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          <div className="p-4 flex-1 overflow-y-auto space-y-4">
            {/* Tab 1: Nested Fractal Status Path (Derived Live from StatusNode Tree) */}
            {sideTab === 'custody' && (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Nested Fractal Custody Path
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Level n+1 sub-statuses nest strictly inside Level n statuses whose <code className="font-mono">state == DOWNLOADED</code>.
                  </p>
                  {resolved.segments.map((seg) => (
                    <div
                      key={`${seg.depth}-${seg.node.id}`}
                      style={{ marginLeft: seg.depth * 14 }}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                          Level {seg.depth} · {seg.node.label}
                        </span>
                        <LocalityPill
                          state={seg.node.state}
                          lockedByPeer={resolved.isLockedByPeer}
                        />
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        Authority: <strong>{seg.hubName}</strong>
                      </div>
                      {seg.node.state === 'DOWNLOADED' && (
                        <div className="text-[10px] font-mono text-violet-600 dark:text-violet-400">
                          ◄ Lease boundary · Nested Level {seg.depth + 1} work scoped inside this status
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* FractalLeasePolicy Summary */}
                <div className="rounded-lg border border-violet-200 dark:border-violet-800/70 bg-violet-50/40 dark:bg-violet-950/20 p-3 space-y-2 text-[11px]">
                  <div className="flex items-center gap-1.5 font-semibold text-violet-800 dark:text-violet-300">
                    <Shield className="w-3.5 h-3.5" />
                    <span>Enforced FractalLeasePolicy</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                    <div className="text-slate-500">maxDelegationDepth</div>
                    <div className="text-right font-semibold">{form.fractalPolicy.maxDelegationDepth}</div>
                    <div className="text-slate-500">isBooksOfAccountForm</div>
                    <div className="text-right font-semibold">
                      {String(form.fractalPolicy.isBooksOfAccountForm)}
                    </div>
                    <div className="text-slate-500">maxTtlSeconds</div>
                    <div className="text-right font-semibold">{form.fractalPolicy.maxTtlSeconds}s</div>
                    <div className="text-slate-500">identityTrustMode</div>
                    <div className="text-right font-semibold">{form.fractalPolicy.identityTrustMode}</div>
                    <div className="text-slate-500">piiFieldsDelegable</div>
                    <div className="text-right font-semibold">
                      {String(form.fractalPolicy.piiFieldsDelegable)}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Tab 2: Available Outgoing Transitions Across Nested Tiers */}
            {sideTab === 'graph' && (
              <div className="space-y-3 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Directed Transitions Across Active Tiers
                </div>
                {availableTransitions.length === 0 ? (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 text-slate-500 text-[11px]">
                    Current status is terminal — no outgoing transitions defined.
                  </div>
                ) : (
                  availableTransitions.map((opt) => (
                    <div
                      key={`${opt.depth}-${opt.edge.id}`}
                      className={`rounded-lg border p-3 space-y-1.5 ${
                        opt.blockedReason
                          ? 'border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono text-slate-400">
                            Level {opt.depth} · {opt.hubName}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1 flex-wrap mt-0.5">
                            <span>{opt.edge.label}</span>
                            <ArrowRight className="w-3 h-3 text-blue-500 shrink-0" />
                            <span className="font-mono text-blue-600 dark:text-blue-400">
                              {opt.toNode.label} [{opt.toNode.state}]
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() => openStatusChange(activeRecord.id, opt.toNode.id, opt.depth)}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded-md shrink-0 ${
                            opt.blockedReason
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-blue-600 text-white hover:bg-blue-700'
                          }`}
                        >
                          {opt.blockedReason ? 'Blocked' : 'Run'}
                        </button>
                      </div>
                      <div className="text-[10px] text-slate-500">{opt.localityEffect}</div>
                      {opt.edge.attachedForm && (
                        <div className="text-[10px] font-mono text-violet-700 dark:text-violet-300 pt-1 flex items-center gap-1.5">
                          <FileText className="w-3 h-3 shrink-0" />
                          <span>
                            Attached Companion Form:{' '}
                            {activeOrg.forms.find((f) => f.id === opt.edge.attachedForm?.formId)
                              ?.name ?? opt.edge.attachedForm.formId}{' '}
                            ({opt.edge.attachedForm.mode})
                          </span>
                        </div>
                      )}
                      {opt.blockedReason && (
                        <div className="text-[10px] font-mono text-amber-800 dark:text-amber-300 pt-1 border-t border-amber-200/70 dark:border-amber-800/50">
                          {opt.blockedReason}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 3: Cryptographic Ed25519 Audit Trail & Executed Transitions */}
            {sideTab === 'audit' && (
              <div className="space-y-3">
                {/* Pinned Provenance Summary for Companion Records */}
                {activeRecord.transitionOrigin && (
                  <div className="rounded-lg border border-violet-200 dark:border-violet-800/70 bg-violet-50/60 dark:bg-violet-950/30 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-violet-800 dark:text-violet-300 text-[11px] inline-flex items-center gap-1">
                        <CornerDownRight className="w-3.5 h-3.5" />
                        PROVENANCE · transitionOrigin
                      </span>
                      <span className="font-mono text-[10px] text-violet-600 dark:text-violet-400">
                        op#{activeRecord.transitionOrigin.opSeq}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-snug">
                      Spawned by <strong>{activeRecord.transitionOrigin.snapshot.transitionLabel}</strong> on{' '}
                      <code className="font-mono">{activeRecord.transitionOrigin.sourceRecordId}</code> (
                      {activeRecord.transitionOrigin.snapshot.fromStatusLabel} →{' '}
                      {activeRecord.transitionOrigin.snapshot.toStatusLabel}).
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        navigate('record', {
                          formId: activeRecord.transitionOrigin!.sourceFormId,
                          recordId: activeRecord.transitionOrigin!.sourceRecordId,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-700 dark:text-violet-300 hover:underline"
                    >
                      <span>Open {activeRecord.transitionOrigin.sourceRecordId}</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {/* Forward Executed Transitions & Attached Companion Form Entries */}
                {activeRecord.transitionHistory && activeRecord.transitionHistory.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Executed Transitions ({activeRecord.transitionHistory.length})
                    </div>
                    {activeRecord.transitionHistory.map((tx) => (
                      <div
                        key={tx.transitionEventId}
                        className="rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/40 dark:bg-blue-950/20 p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white text-[11px]">
                            {tx.transitionLabel} (L{tx.depth})
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            op#{tx.opSeq} · {tx.timestamp}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-blue-700 dark:text-blue-300">
                          {tx.fromStatusLabel} → {tx.toStatusLabel}
                        </div>

                        {tx.attachedRecordRef && (
                          <div
                            data-testid={`attached-record-link-${tx.attachedRecordRef.recordId}`}
                            className="rounded-md border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-950 p-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-[10px] font-mono uppercase tracking-wider text-violet-600 dark:text-violet-400">
                                Attached Form Entry · {tx.attachedRecordRef.formName}
                              </div>
                              <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {tx.attachedRecordRef.recordId}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {tx.attachedRecordRef.recordTitle}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                navigate('record', {
                                  formId: tx.attachedRecordRef!.formId,
                                  recordId: tx.attachedRecordRef!.recordId,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700 shrink-0"
                            >
                              <span>Open Companion</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1 border-t border-blue-100 dark:border-blue-900/50">
                          <ActorBadge type={tx.actorType} name={tx.actorName} />
                          <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                            {tx.signatureShort}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2.5">
                  {activeRecord.transitionHistory && activeRecord.transitionHistory.length > 0 && (
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 pt-1">
                      Cryptographic Audit Log
                    </div>
                  )}
                  {activeRecord.auditTrail.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900 dark:text-white text-[11px]">
                          {ev.action}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">{ev.timestamp}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">{ev.detail}</p>
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/80">
                        <ActorBadge type={ev.actorType} name={ev.actorName} />
                        <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                          {ev.signatureShort}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 4: Raw Signed Pending Op-Log */}
            {sideTab === 'oplog' && (
              <div className="space-y-2">
                {activeRecord.pendingOps.length === 0 ? (
                  <div className="p-4 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                    0 queued domain ops. Local SQLite is fully reconciled.
                  </div>
                ) : (
                  activeRecord.pendingOps.map((op) => (
                    <div
                      key={op.seq}
                      className="p-3 rounded-lg bg-slate-950 text-slate-100 border border-slate-800 font-mono text-[11px] space-y-1"
                    >
                      <div className="flex items-center justify-between text-amber-300">
                        <span>
                          seq#{op.seq} · {op.opType}
                        </span>
                        <span>{op.bytes} B</span>
                      </div>
                      <div className="text-slate-300">{op.summary}</div>
                      <div className="text-[10px] text-slate-500">
                        {op.timestamp} · Signed by {op.signedBy}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
