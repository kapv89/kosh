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
  Info,
  Layers,
  Plus,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { CodeLanguage, FieldType, FormField, PiiClassification, ReferenceSnapshotMode } from '../types/kosh';
import {
  computeSqliteMigrationDiff,
  formToTextproto,
  parseTextprotoFields,
} from '../utils/textproto';
import { CommitModal } from '../components/CommitModal';

type BuilderMode = 'visual' | 'split' | 'code';

const FIELD_PALETTE: Array<{
  group: string;
  items: Array<{ type: FieldType; label: string; hint?: string }>;
}> = [
  {
    group: '1 · Identity & Codes',
    items: [
      { type: 'uuid', label: 'UUID / ULID' },
      { type: 'auto_number', label: 'Auto Number' },
      { type: 'identifier', label: 'Statutory ID (GSTIN/ISO)' },
      { type: 'barcode', label: 'Barcode / QR / GS1' },
    ],
  },
  {
    group: '2 · Text & Content',
    items: [
      { type: 'text', label: 'Short Text' },
      { type: 'long_text', label: 'Long Text' },
      { type: 'rich_text', label: 'Rich Text (Markdown)' },
      { type: 'code', label: 'Code Snippet', hint: 'DATA ONLY' },
    ],
  },
  {
    group: '3 · Precision & Units',
    items: [
      { type: 'integer', label: 'Integer (i64)' },
      { type: 'float', label: 'Float (f64 Sensor)' },
      { type: 'decimal', label: 'Exact Decimal' },
      { type: 'money', label: 'Money (ISO-4217)' },
      { type: 'percent', label: 'Percent (bps)' },
      { type: 'quantity', label: 'Quantity + UoM' },
    ],
  },
  {
    group: '4 · Choices & Scales',
    items: [
      { type: 'boolean', label: 'Boolean' },
      { type: 'enum', label: 'Single Select (Enum)' },
      { type: 'multi_enum', label: 'Multi Select' },
      { type: 'rating', label: 'Rating / APAR Scale' },
    ],
  },
  {
    group: '5 · Temporal & Intervals',
    items: [
      { type: 'date', label: 'Date (YYYY-MM-DD)' },
      { type: 'time', label: 'Wall Time' },
      { type: 'datetime', label: 'DateTime + TZ' },
      { type: 'timestamp', label: 'UTC Timestamp' },
      { type: 'duration', label: 'Duration (ms)' },
      { type: 'period', label: 'Fiscal / Cal Period' },
      { type: 'range', label: 'Typed Range' },
    ],
  },
  {
    group: '6 · Contact & Geospatial',
    items: [
      { type: 'email', label: 'Email' },
      { type: 'phone', label: 'Phone (E.164)' },
      { type: 'url', label: 'URL' },
      { type: 'handle', label: 'Platform Handle' },
      { type: 'address', label: 'Postal Address' },
      { type: 'geo_point', label: 'GPS GeoPoint' },
      { type: 'geo_shape', label: 'GeoJSON Geofence' },
    ],
  },
  {
    group: '7 · Lazy Media & Crypto',
    items: [
      { type: 'file', label: 'File (ResourceRef)' },
      { type: 'image', label: 'Image / Photo' },
      { type: 'pdf', label: 'PDF Document' },
      { type: 'audio', label: 'Audio / Voice Note' },
      { type: 'video', label: 'Video Clip' },
      { type: 'signature', label: 'Crypto Signature' },
      { type: 'bytes', label: 'Raw Bytes' },
      { type: 'secret', label: 'Encrypted Secret' },
    ],
  },
  {
    group: '8 · Principals & Relations',
    items: [
      { type: 'principal', label: 'Principal (Human/AI)' },
      { type: 'refer_one', label: 'Refer One (+Snapshot)' },
      { type: 'refer_many', label: 'Refer Many' },
      { type: 'lookup', label: 'Lookup Projection' },
      { type: 'rollup', label: 'Rollup Aggregate' },
    ],
  },
  {
    group: '9 · Computed & AI (vec)',
    items: [
      { type: 'formula', label: 'Pure Formula' },
      { type: 'vector', label: 'Vector (sqlite-vec)' },
      { type: 'json', label: 'Structured JSONB' },
      { type: 'color', label: 'Color Token' },
    ],
  },
  {
    group: '10 · Containers',
    items: [
      { type: 'struct', label: 'Nested Struct' },
      { type: 'list', label: 'Repeating List / Table' },
      { type: 'union', label: 'Tagged Union' },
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
  const [paletteQuery, setPaletteQuery] = useState('');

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
      enumOptions: type === 'enum' || type === 'multi_enum' ? ['Option_A', 'Option_B'] : undefined,
      codeLanguage: type === 'code' ? 'yaml' : undefined,
      snapshotMode: type === 'refer_one' || type === 'refer_many' || type === 'relation' ? 'refresh_on_sync' : undefined,
      piiClassification: type === 'secret' ? 'secret' : 'none',
      delegableToSubPrimary: type !== 'secret',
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
                  ? 'w-52 border-r'
                  : 'w-full lg:w-60 border-b lg:border-b-0 lg:border-r'
            } shrink-0 bg-white dark:bg-[#111114] border-slate-200 dark:border-slate-800 p-3 overflow-y-auto space-y-3`}
          >
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Filter 52 formv2 types..."
                className="w-full pl-7 pr-2.5 py-1.5 text-[11px] rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {FIELD_PALETTE.map((grp) => {
              const q = paletteQuery.trim().toLowerCase();
              const visibleItems = q
                ? grp.items.filter(
                    (it) =>
                      it.label.toLowerCase().includes(q) ||
                      it.type.toLowerCase().includes(q) ||
                      grp.group.toLowerCase().includes(q),
                  )
                : grp.items;
              if (visibleItems.length === 0) return null;

              return (
              <div key={grp.group} className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {grp.group}
                </div>
                <div className={`grid gap-1 ${isMobile ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {visibleItems.map((item) => (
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
                      className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 text-left text-[11px] transition-colors cursor-grab active:cursor-grabbing"
                      title={
                        item.type === 'code'
                          ? 'Stores passive, non-executable code/config data only. For executable logic, use Form Hooks or Org Scripts.'
                          : `Click or drag to insert ${item.label}`
                      }
                    >
                      <span className="truncate text-slate-700 dark:text-slate-200">{item.label}</span>
                      <span className="inline-flex items-center gap-1 shrink-0">
                        {item.hint && (
                          <span className="px-1 py-0.2 text-[8px] font-mono rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            {item.hint}
                          </span>
                        )}
                        <Plus className="w-3 h-3 text-slate-400" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              );
            })}
          </aside>
        )}

        {/* Center Pane: Visual Canvas and/or textproto Editor */}
        {(isMobile ? mobileTab === 'fields' || mobileTab === 'code' : true) && (
        <div className="flex-1 flex flex-col md:flex-row min-w-0 min-h-0 overflow-hidden">
          {(isMobile ? mobileTab === 'fields' : mode !== 'code') && (
            <div className={`flex-1 overflow-y-auto ${isMobile ? 'p-3' : 'p-4'} space-y-2.5 bg-slate-50/70 dark:bg-[#09090B]`}>
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 pb-1">
                <span className="truncate min-w-0">
                  SQLite Table: rec_{activeForm.technicalId.toLowerCase()}
                </span>
                <span className="shrink-0 whitespace-nowrap">
                  {fields.length} cols · drag to reorder
                </span>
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
            <div className="flex-1 min-w-0 flex flex-col bg-slate-950 text-slate-100 border-t md:border-t-0 md:border-l border-slate-800 min-h-[340px]">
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

              {/* Explicit UX Guardrail for Passive `code` Field (Antigravity Knowledge Spec) */}
              {selectedField.type === 'code' && (
                <div
                  data-testid="code-field-guardrail"
                  className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 text-[11px] text-amber-900 dark:text-amber-200 space-y-2"
                >
                  <div className="flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Passive Data Only (Never Executed):</strong> Stores formatted config, SQL, XML, G-code, or template text. For executable logic or custom views, use <strong>Form Hooks (S8)</strong> or <strong>Org Scripts (S12)</strong>.
                    </span>
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-amber-800 dark:text-amber-300 mb-1">
                      Syntax Language
                    </label>
                    <select
                      value={selectedField.codeLanguage ?? 'yaml'}
                      onChange={(e) =>
                        updateField(selectedField.id, { codeLanguage: e.target.value as CodeLanguage })
                      }
                      className="w-full px-2 py-1 text-[11px] font-mono rounded border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="sql">sql</option>
                      <option value="yaml">yaml</option>
                      <option value="toml">toml</option>
                      <option value="xml">xml</option>
                      <option value="json">json</option>
                      <option value="html_template">html_template</option>
                      <option value="gcode">gcode</option>
                      <option value="regex">regex</option>
                      <option value="shell">shell</option>
                      <option value="markdown">markdown</option>
                      <option value="plain">plain</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Reference Offline Snapshot Mode */}
              {(selectedField.type === 'refer_one' ||
                selectedField.type === 'refer_many' ||
                selectedField.type === 'relation') && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Offline Snapshot Mode
                  </label>
                  <select
                    value={selectedField.snapshotMode ?? 'refresh_on_sync'}
                    onChange={(e) =>
                      updateField(selectedField.id, {
                        snapshotMode: e.target.value as ReferenceSnapshotMode,
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="frozen_on_write">frozen_on_write (Books of Account)</option>
                    <option value="refresh_on_sync">refresh_on_sync (Offline Readable)</option>
                    <option value="live_only">live_only (Local SQLite Join)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Privacy / DPDP Classification
                </label>
                <select
                  value={selectedField.piiClassification ?? (selectedField.pii ? 'general_pii' : 'none')}
                  onChange={(e) => {
                    const cls = e.target.value as PiiClassification;
                    updateField(selectedField.id, {
                      piiClassification: cls,
                      pii: cls !== 'none',
                      delegableToSubPrimary: cls === 'none' || cls === 'general_pii',
                    });
                  }}
                  className="w-full px-2.5 py-1.5 font-mono text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="none">none (Standard Operational)</option>
                  <option value="general_pii">general_pii (DPDP Act)</option>
                  <option value="sensitive_pii">sensitive_pii (Restricted)</option>
                  <option value="financial_books">financial_books (Rule 3(1))</option>
                  <option value="secret">secret (Envelope-Encrypted)</option>
                </select>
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
                  label="SQLite FTS5 Full-Text Search"
                  checked={Boolean(selectedField.fullTextSearch)}
                  onChange={(v) => updateField(selectedField.id, { fullTextSearch: v })}
                />
                <ToggleRow
                  label="Delegable to Sub-Primary (L1+)"
                  checked={selectedField.delegableToSubPrimary !== false}
                  onChange={(v) => updateField(selectedField.id, { delegableToSubPrimary: v })}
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
