import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Code2,
  Columns2,
  Database,
  GitCommit,
  GripVertical,
  Layers,
  Plus,
  Shield,
  Trash2,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { FieldType, FormField } from '../types/kosh';
import {
  computeSqliteMigrationDiff,
  formToTextproto,
  parseTextprotoFields,
} from '../utils/textproto';
import { CommitModal } from '../components/CommitModal';

type BuilderMode = 'visual' | 'split' | 'code';

const FIELD_PALETTE: Array<{ group: string; items: Array<{ type: FieldType; label: string }> }> = [
  {
    group: 'Core Primitives (spec/form.ts)',
    items: [
      { type: 'text', label: 'Text String' },
      { type: 'integer', label: 'Integer' },
      { type: 'float', label: 'Float / Sensor' },
      { type: 'currency', label: 'Currency (INR/USD)' },
      { type: 'boolean', label: 'Boolean Toggle' },
      { type: 'enum', label: 'Enum Dropdown' },
      { type: 'datetime', label: 'DateTime (ISO)' },
      { type: 'email', label: 'Email' },
      { type: 'tel', label: 'Phone / Tel' },
    ],
  },
  {
    group: 'Field Ops & Media',
    items: [
      { type: 'geojson', label: 'GeoJSON / GPS' },
      { type: 'barcode', label: 'Barcode / Seal' },
      { type: 'qrcode', label: 'QR Code Scan' },
      { type: 'photo', label: 'Photo Proof' },
      { type: 'signature', label: 'Ed25519 Signature' },
      { type: 'pdf', label: 'PDF Document' },
    ],
  },
  {
    group: 'Relational & Ledger',
    items: [
      { type: 'relation', label: 'Form Relation Ref' },
      { type: 'ledger_ref', label: 'Ledger Account Ref' },
      { type: 'json', label: 'Structured JSON' },
      { type: 'computed', label: 'Computed Formula' },
    ],
  },
];

export const Screen07EditForm: React.FC = () => {
  const { activeForm, isMobile, isTablet, commitFormSchema } = useKosh();
  const [mode, setMode] = useState<BuilderMode>('split');
  const [mobileTab, setMobileTab] = useState<'fields' | 'palette' | 'inspector' | 'code'>('fields');
  const [fields, setFields] = useState<FormField[]>(activeForm?.fields ?? []);
  const [selectedFieldId, setSelectedFieldId] = useState<string>(activeForm?.fields[0]?.id ?? '');
  const [codeText, setCodeText] = useState<string>('');
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [commitOpen, setCommitOpen] = useState(false);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [draggedPaletteItem, setDraggedPaletteItem] = useState<{ type: FieldType; label: string } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ idx: number; position: 'before' | 'after' } | null>(null);

  useEffect(() => {
    if (activeForm) {
      setFields(activeForm.fields);
      setSelectedFieldId(activeForm.fields[0]?.id ?? '');
      setCodeText(formToTextproto(activeForm));
      setParseErrors([]);
    }
  }, [activeForm]);

  const syncVisualToCode = (nextFields: FormField[]) => {
    setFields(nextFields);
    if (activeForm) {
      setCodeText(formToTextproto({ ...activeForm, fields: nextFields }));
      setParseErrors([]);
    }
  };

  const handleCodeEdit = (nextText: string) => {
    setCodeText(nextText);
    const res = parseTextprotoFields(nextText, fields);
    setParseErrors(res.errors);
    if (res.errors.length === 0) {
      setFields(res.fields);
    }
  };

  const migration = useMemo(() => {
    if (!activeForm) return { statements: [], summary: '', hasBreakingChanges: false };
    return computeSqliteMigrationDiff(activeForm.fields, fields, activeForm.technicalId);
  }, [activeForm, fields]);

  if (!activeForm) {
    return <div className="p-6 text-sm text-slate-500">No form selected.</div>;
  }

  const selectedField = fields.find((f) => f.id === selectedFieldId) ?? fields[0];

  const addField = (type: FieldType, label: string, insertAt?: number) => {
    const id = `${type}_${fields.length + 1}`;
    const newField: FormField = {
      id,
      label: `${label} ${fields.length + 1}`,
      type,
      required: false,
      enumOptions: type === 'enum' ? ['Option_A', 'Option_B'] : undefined,
    };
    const next = [...fields];
    if (insertAt !== undefined && insertAt >= 0 && insertAt <= next.length) {
      next.splice(insertAt, 0, newField);
    } else {
      next.push(newField);
    }
    syncVisualToCode(next);
    setSelectedFieldId(id);
  };

  const reorderField = (fromIdx: number, targetIdx: number, position: 'before' | 'after') => {
    if (fromIdx < 0 || fromIdx >= fields.length || targetIdx < 0 || targetIdx >= fields.length) {
      return;
    }
    let insertAt = position === 'after' ? targetIdx + 1 : targetIdx;
    if (fromIdx < insertAt) {
      insertAt -= 1;
    }
    if (insertAt === fromIdx) return;
    const next = [...fields];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(insertAt, 0, moved);
    syncVisualToCode(next);
  };

  const clearDragState = () => {
    setDraggedIdx(null);
    setDraggedPaletteItem(null);
    setDropTarget(null);
  };

  const updateField = (id: string, patch: Partial<FormField>) => {
    const next = fields.map((f) => (f.id === id ? { ...f, ...patch } : f));
    syncVisualToCode(next);
    if (patch.id && patch.id !== id) setSelectedFieldId(patch.id);
  };

  const moveField = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= fields.length) return;
    const next = [...fields];
    [next[idx], next[target]] = [next[target], next[idx]];
    syncVisualToCode(next);
  };

  const removeField = (id: string) => {
    const next = fields.filter((f) => f.id !== id);
    syncVisualToCode(next);
    if (selectedFieldId === id) setSelectedFieldId(next[0]?.id ?? '');
  };

  return (
    <div className="h-full flex flex-col">
      {/* Studio Toolbar */}
      <div className={`${isMobile ? 'px-3.5 py-2.5' : 'px-5 py-3'} bg-white dark:bg-[#111114] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2.5 shrink-0`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h1 className={`${isMobile ? 'text-sm' : 'text-base'} font-semibold text-slate-900 dark:text-white truncate`}>
              Form Builder · {activeForm.name}
            </h1>
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              Epoch v{activeForm.schemaEpoch}
            </span>
          </div>
          {!isMobile && (
            <p className="text-[11px] text-slate-500">
              Visual canvas and raw Protobuf <code className="font-mono">.textproto</code> stay synchronized in real time. Commits auto-generate SQLite DDL migrations.
            </p>
          )}
        </div>

        <div className={`flex items-center gap-2 ${isMobile ? 'w-full justify-between' : 'flex-wrap'}`}>
          {!isMobile && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-0.5">
              <button
                onClick={() => setMode('visual')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                  mode === 'visual' ? 'bg-white dark:bg-slate-800 shadow-xs text-slate-900 dark:text-white' : 'text-slate-500'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Visual
              </button>
              <button
                onClick={() => setMode('split')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                  mode === 'split' ? 'bg-white dark:bg-slate-800 shadow-xs text-slate-900 dark:text-white' : 'text-slate-500'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                Split
              </button>
              <button
                onClick={() => setMode('code')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                  mode === 'code' ? 'bg-white dark:bg-slate-800 shadow-xs text-slate-900 dark:text-white' : 'text-slate-500'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                textproto
              </button>
            </div>
          )}

          <button
            disabled={parseErrors.length > 0}
            onClick={() => setCommitOpen(true)}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 ${isMobile ? 'w-full' : ''}`}
          >
            <GitCommit className="w-3.5 h-3.5" />
            <span>Commit &amp; Migrate ({fields.length} cols)</span>
          </button>
        </div>

        {/* Mobile 4-Tab Studio Switcher */}
        {isMobile && (
          <div className="w-full grid grid-cols-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-0.5 text-[11px]">
            {(
              [
                ['fields', `Fields (${fields.length})`],
                ['palette', '+ Add'],
                ['inspector', 'Inspect'],
                ['code', 'textproto'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setMobileTab(id)}
                className={`py-1.5 rounded-md font-medium ${
                  mobileTab === id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3-Pane Studio Body (Tabbed on Mobile, Adaptive 2-Pane on Tablet, 3-Pane on Desktop) */}
      <div className={`flex-1 flex ${isMobile ? 'flex-col' : isTablet ? 'flex-row' : 'flex-col lg:flex-row'} min-h-0 overflow-hidden`}>
        {/* Left Pane: Field Palette */}
        {(isMobile ? mobileTab === 'palette' : mode === 'visual' || (!isTablet && mode !== 'code')) && (
          <aside
            className={`${
              isMobile
                ? 'flex-1 w-full'
                : isTablet
                  ? 'w-48 border-r'
                  : 'w-full lg:w-56 border-b lg:border-b-0 lg:border-r'
            } shrink-0 bg-white dark:bg-[#111114] border-slate-200 dark:border-slate-800 p-3 overflow-y-auto space-y-4`}
          >
            {FIELD_PALETTE.map((grp) => (
              <div key={grp.group} className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {grp.group}
                </div>
                <div className={`grid gap-1.5 ${isMobile ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {grp.items.map((item) => (
                    <button
                      key={item.type}
                      draggable
                      data-testid={`palette-item-${item.type}`}
                      onDragStart={(e) => {
                        setDraggedPaletteItem(item);
                        setDraggedIdx(null);
                        e.dataTransfer?.setData('application/x-kosh-palette', JSON.stringify(item));
                        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onDragEnd={clearDragState}
                      onClick={() => {
                        addField(item.type, item.label);
                        if (isMobile) setMobileTab('inspector');
                      }}
                      className="flex items-center justify-between px-2.5 py-2 sm:py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 text-left text-xs transition-colors cursor-grab active:cursor-grabbing"
                      title={`Click or drag to insert ${item.label}`}
                    >
                      <span className="truncate text-slate-700 dark:text-slate-200">{item.label}</span>
                      <Plus className="w-3 h-3 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </aside>
        )}

        {/* Center Pane: Visual Canvas and/or textproto Editor */}
        {(isMobile ? mobileTab === 'fields' || mobileTab === 'code' : true) && (
        <div className="flex-1 flex flex-col md:flex-row min-w-0 min-h-0 overflow-hidden">
          {(isMobile ? mobileTab === 'fields' : mode !== 'code') && (
            <div className={`flex-1 overflow-y-auto ${isMobile ? 'p-3' : 'p-4'} space-y-2.5 bg-slate-50/70 dark:bg-[#09090B]`}>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 pb-1">
                <span>SQLite Table: rec_{activeForm.technicalId.toLowerCase()}</span>
                <span>{fields.length} columns · drag cards to reorder</span>
              </div>

              {fields.map((field, idx) => {
                const selected = selectedField?.id === field.id;
                const isDragging = draggedIdx === idx;
                const showDropBefore = dropTarget?.idx === idx && dropTarget.position === 'before' && draggedIdx !== idx;
                const showDropAfter = dropTarget?.idx === idx && dropTarget.position === 'after' && draggedIdx !== idx;

                return (
                  <div
                    key={`${field.id}-${idx}`}
                    draggable
                    data-testid={`field-card-${field.id}`}
                    data-field-index={idx}
                    onDragStart={(e) => {
                      setDraggedIdx(idx);
                      setDraggedPaletteItem(null);
                      e.dataTransfer?.setData('application/x-kosh-field-idx', String(idx));
                      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      const rect = e.currentTarget.getBoundingClientRect();
                      const pos: 'before' | 'after' =
                        rect.height > 0
                          ? e.clientY - rect.top > rect.height / 2
                            ? 'after'
                            : 'before'
                          : draggedIdx !== null && draggedIdx < idx
                            ? 'after'
                            : 'before';
                      setDropTarget({ idx, position: pos });
                      if (e.dataTransfer) {
                        e.dataTransfer.dropEffect = draggedPaletteItem ? 'copy' : 'move';
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setDropTarget((curr) => (curr?.idx === idx ? null : curr));
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const pos: 'before' | 'after' =
                        dropTarget?.idx === idx
                          ? dropTarget.position
                          : draggedIdx !== null && draggedIdx < idx
                            ? 'after'
                            : 'before';

                      const rawIdx = e.dataTransfer?.getData('application/x-kosh-field-idx');
                      const fromIdx = draggedIdx !== null ? draggedIdx : rawIdx ? Number(rawIdx) : null;
                      const rawPalette = e.dataTransfer?.getData('application/x-kosh-palette');
                      const paletteItem =
                        draggedPaletteItem ??
                        (rawPalette ? (JSON.parse(rawPalette) as { type: FieldType; label: string }) : null);

                      if (paletteItem) {
                        const insertAt = pos === 'after' ? idx + 1 : idx;
                        addField(paletteItem.type, paletteItem.label, insertAt);
                      } else if (fromIdx !== null && !Number.isNaN(fromIdx)) {
                        reorderField(fromIdx, idx, pos);
                      }
                      clearDragState();
                    }}
                    onDragEnd={clearDragState}
                    onClick={() => setSelectedFieldId(field.id)}
                    className={`relative cursor-pointer rounded-xl border bg-white dark:bg-[#111114] p-3 flex items-center justify-between gap-2.5 transition-all ${
                      isDragging
                        ? 'opacity-45 scale-[0.99] border-dashed border-blue-400'
                        : selected
                          ? 'border-blue-500 ring-2 ring-blue-500/15'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    {showDropBefore && (
                      <div
                        data-testid={`drop-indicator-before-${field.id}`}
                        className="absolute -top-1.5 left-2 right-2 h-0.5 rounded-full bg-blue-500 shadow-xs pointer-events-none"
                      />
                    )}
                    {showDropAfter && (
                      <div
                        data-testid={`drop-indicator-after-${field.id}`}
                        className="absolute -bottom-1.5 left-2 right-2 h-0.5 rounded-full bg-blue-500 shadow-xs pointer-events-none"
                      />
                    )}

                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        data-testid={`drag-handle-${field.id}`}
                        className="text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400 cursor-grab active:cursor-grabbing shrink-0"
                        title="Drag to reorder field"
                        aria-label={`Drag to reorder ${field.label}`}
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {field.label}
                          </span>
                          <span className="px-1.5 py-0.2 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400">
                            {field.type}
                          </span>
                          {field.required && (
                            <span className="text-[10px] font-mono text-rose-600 dark:text-rose-400">
                              REQUIRED
                            </span>
                          )}
                          {field.unique && (
                            <span className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                              UNIQUE
                            </span>
                          )}
                          {field.pii && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-mono px-1 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                              <Shield className="w-2.5 h-2.5" />
                              PII
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          id: {field.id}
                          {field.relationTarget ? ` → ${field.relationTarget}` : ''}
                          {field.readOnlySnapshot ? ' · readOnlySnapshot' : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => moveField(idx, -1)}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => moveField(idx, 1)}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => removeField(field.id)}
                        className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-500"
                        title="Remove Field"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(isMobile ? mobileTab === 'code' : mode !== 'visual') && (
            <div className="flex-1 flex flex-col bg-slate-950 text-slate-100 border-t md:border-t-0 md:border-l border-slate-800 min-h-[340px]">
              <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-slate-300 truncate min-w-0">
                  forms/{activeForm.technicalId.toLowerCase()}.textproto
                </span>
                {parseErrors.length === 0 ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 whitespace-nowrap shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Valid Protobuf
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-400 whitespace-nowrap shrink-0">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {parseErrors.length} error(s)
                  </span>
                )}
              </div>
              <textarea
                aria-label="Form textproto editor"
                data-testid="textproto-editor"
                value={codeText}
                onChange={(e) => handleCodeEdit(e.target.value)}
                spellCheck={false}
                className="flex-1 w-full p-3.5 bg-slate-950 text-emerald-200 font-mono text-xs leading-relaxed resize-none focus:outline-none"
              />
              {parseErrors.length > 0 && (
                <div className="px-3 py-2 bg-rose-950/60 border-t border-rose-800 text-[11px] font-mono text-rose-300 space-y-0.5">
                  {parseErrors.map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {/* Right Pane: Field Inspector + Live SQLite Diff Preview */}
        {(isMobile ? mobileTab === 'inspector' : mode === 'visual' || (!isTablet && mode !== 'code')) && selectedField && (
          <aside
            className={`${
              isMobile
                ? 'flex-1 w-full'
                : isTablet
                  ? 'w-64 border-l'
                  : 'w-full lg:w-72 border-t lg:border-t-0 lg:border-l'
            } shrink-0 bg-white dark:bg-[#111114] border-slate-200 dark:border-slate-800 p-4 overflow-y-auto space-y-4`}
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 pb-2 border-b border-slate-100 dark:border-slate-800">
              Field Inspector
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Field ID (SQLite Column)</label>
                <input
                  value={selectedField.id}
                  onChange={(e) =>
                    updateField(selectedField.id, { id: e.target.value.replace(/[^a-zA-Z0-9_]/g, '_') })
                  }
                  className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Display Label</label>
                <input
                  value={selectedField.label}
                  onChange={(e) => updateField(selectedField.id, { label: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Validation Regex</label>
                <input
                  value={selectedField.validationRegex ?? ''}
                  onChange={(e) =>
                    updateField(selectedField.id, { validationRegex: e.target.value || undefined })
                  }
                  placeholder="e.g. ^[A-Z0-9-]{6,18}$"
                  className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="space-y-1.5 pt-1">
                <ToggleRow
                  label="Required (NOT NULL)"
                  checked={selectedField.required}
                  onChange={(v) => updateField(selectedField.id, { required: v })}
                />
                <ToggleRow
                  label="Unique Index"
                  checked={Boolean(selectedField.unique)}
                  onChange={(v) => updateField(selectedField.id, { unique: v })}
                />
                <ToggleRow
                  label="Read-Only Snapshot (Offline Ref)"
                  checked={Boolean(selectedField.readOnlySnapshot)}
                  onChange={(v) => updateField(selectedField.id, { readOnlySnapshot: v })}
                />
                <ToggleRow
                  label="PII / DPDPA Sensitive Field"
                  checked={Boolean(selectedField.pii)}
                  onChange={(v) => updateField(selectedField.id, { pii: v })}
                />
              </div>

              {/* Live SQLite Migration Diff Preview */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <Database className="w-3.5 h-3.5 text-blue-600" />
                  <span>Live SQLite DDL Preview</span>
                </div>
                <pre className="p-2.5 rounded-lg bg-slate-950 text-emerald-300 font-mono text-[10px] whitespace-pre-wrap break-words overflow-x-auto max-h-36">
                  {migration.statements.join('\n')}
                </pre>
              </div>
            </div>
          </aside>
        )}
      </div>

      <CommitModal
        open={commitOpen}
        title="Commit Schema & Apply SQLite Migration"
        defaultMessage={`feat(schema): migrate ${activeForm.technicalId} (${migration.summary})`}
        filesAffected={[
          `forms/${activeForm.technicalId.toLowerCase()}.textproto`,
          `migrations/epoch_${activeForm.schemaEpoch + 1}.sql`,
        ]}
        sqlDiff={migration.statements}
        hasBreakingChanges={migration.hasBreakingChanges}
        onClose={() => setCommitOpen(false)}
        onConfirm={(msg) => commitFormSchema(activeForm.id, fields, msg)}
      />
    </div>
  );
};

const ToggleRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({
  label,
  checked,
  onChange,
}) => (
  <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
    <span className="text-[11px] text-slate-700 dark:text-slate-300">{label}</span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="accent-blue-600"
    />
  </label>
);
