import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { DataState, StatusNode } from '../types/kosh';
import { LocalityPill } from './KoshBadges';

export interface BadgeColorOption {
  value: StatusNode['color'];
  label: string;
  swatchClass: string;
  hex: string;
}

export const BADGE_COLOR_OPTIONS: BadgeColorOption[] = [
  { value: 'slate', label: 'Slate', swatchClass: 'bg-slate-500 border-slate-600', hex: '#64748B' },
  { value: 'blue', label: 'Blue', swatchClass: 'bg-blue-500 border-blue-600', hex: '#3B82F6' },
  { value: 'indigo', label: 'Indigo', swatchClass: 'bg-indigo-500 border-indigo-600', hex: '#6366F1' },
  { value: 'amber', label: 'Amber', swatchClass: 'bg-amber-500 border-amber-600', hex: '#F59E0B' },
  { value: 'emerald', label: 'Emerald', swatchClass: 'bg-emerald-500 border-emerald-600', hex: '#10B981' },
  { value: 'violet', label: 'Violet', swatchClass: 'bg-violet-500 border-violet-600', hex: '#8B5CF6' },
  { value: 'rose', label: 'Rose', swatchClass: 'bg-rose-500 border-rose-600', hex: '#F43F5E' },
];

export const DataStateDropdown: React.FC<{
  value: DataState;
  depth: number;
  onChange: (next: DataState) => void;
}> = ({ value, depth, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const options: Array<{ value: DataState; shortDesc: string; description: string }> = [
    {
      value: 'DRAFT',
      shortDesc: 'Local device only',
      description: 'Local device origin only — never synced until transitioned.',
    },
    {
      value: 'UPLOADED',
      shortDesc: `Level-${depth} Primary`,
      description: `Resides on Level-${depth} Primary — multi-user actionable.`,
    },
    {
      value: 'DOWNLOADED',
      shortDesc: 'Exclusive lease',
      description: 'Exclusive worker lease — supports nested Level n+1 sub-graphs.',
    },
    {
      value: 'DISCARDED',
      shortDesc: 'Soft-delete archive',
      description: 'Terminal soft-delete archive preserved in audit log.',
    },
  ];

  const activeOpt = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Physical Data State"
        data-testid="state-dropdown-trigger"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-2.5 py-2 rounded-lg border border-blue-400 dark:border-blue-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white flex items-center justify-between gap-2 hover:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
      >
        <span className="flex items-center gap-2 min-w-0">
          <LocalityPill state={activeOpt.value} />
          <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
            {activeOpt.shortDesc}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Physical Data State options"
          data-testid="state-dropdown-menu"
          className="absolute left-0 right-0 mt-1 z-40 w-full max-w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1 overflow-hidden"
        >
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                data-testid={`state-option-${opt.value}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left flex items-start justify-between gap-2 transition-colors ${
                  selected
                    ? 'bg-blue-50/90 dark:bg-blue-950/50'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <LocalityPill state={opt.value} />
                  </div>
                  <div className="text-[11px] leading-snug text-slate-600 dark:text-slate-300 whitespace-normal break-words">
                    {opt.description}
                  </div>
                </div>
                {selected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const BadgeColorDropdown: React.FC<{
  value: StatusNode['color'];
  onChange: (next: StatusNode['color']) => void;
}> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeColor = BADGE_COLOR_OPTIONS.find((c) => c.value === value) ?? BADGE_COLOR_OPTIONS[1];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Badge Color"
        data-testid="badge-color-trigger"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white flex items-center justify-between gap-2 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            data-testid="badge-color-trigger-tile"
            style={{ backgroundColor: activeColor.hex }}
            className={`w-3.5 h-3.5 rounded-[4px] border shrink-0 ${activeColor.swatchClass}`}
            aria-hidden="true"
          />
          <span className="text-xs font-medium truncate">{activeColor.label}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Badge Color options"
          data-testid="badge-color-menu"
          className="absolute left-0 right-0 mt-1 z-40 w-full max-w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1 overflow-hidden"
        >
          {BADGE_COLOR_OPTIONS.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                data-testid={`badge-color-option-${opt.value}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                  selected
                    ? 'bg-blue-50/90 dark:bg-blue-950/50 text-blue-700 dark:text-blue-200 font-medium'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    data-testid={`badge-color-tile-${opt.value}`}
                    style={{ backgroundColor: opt.hex }}
                    className={`w-3.5 h-3.5 rounded-[4px] border shrink-0 shadow-2xs ${opt.swatchClass}`}
                    aria-hidden="true"
                  />
                  <span className="text-xs truncate">{opt.label}</span>
                </span>
                {selected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
