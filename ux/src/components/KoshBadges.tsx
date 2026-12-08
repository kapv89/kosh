import React from 'react';
import {
  AlertTriangle,
  Bluetooth,
  Bot,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudOff,
  FileEdit,
  Globe,
  HardDrive,
  Lock,
  Radio,
  Sparkles,
  Trash2,
  Unlock,
  User,
  Wifi,
} from 'lucide-react';
import { ActorType, DataState, NodeRole, StatusNode, TransportModeId } from '../types/kosh';
import { ResolvedStatusSegment } from '../utils/statusGraph';

const COLOR_MAP: Record<StatusNode['color'], string> = {
  slate: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  blue: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  amber: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  violet: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
};

/**
 * Unified Status + Inherited Physical Locality Badge.
 * Status carries its DataState as a metadata property (like badge_color) —
 * never rendered as an independent editable state axis.
 */
export const StatusLocalityBadge: React.FC<{
  label: string;
  color?: StatusNode['color'];
  state: DataState;
  lockedByPeer?: boolean;
  syncPending?: boolean;
  syncRejected?: boolean;
  showLocalityTag?: boolean;
}> = ({
  label,
  color = 'blue',
  state,
  lockedByPeer = false,
  syncPending = false,
  syncRejected = false,
  showLocalityTag = true,
}) => {
  const localityIcon =
    state === 'DRAFT' ? (
      <FileEdit className="w-3 h-3 shrink-0 opacity-80" />
    ) : state === 'UPLOADED' ? (
      <Cloud className="w-3 h-3 shrink-0 opacity-80" />
    ) : state === 'DOWNLOADED' ? (
      lockedByPeer ? (
        <Lock className="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400" />
      ) : (
        <Unlock className="w-3 h-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
      )
    ) : (
      <Trash2 className="w-3 h-3 shrink-0 opacity-80" />
    );

  const localityTag =
    state === 'DOWNLOADED'
      ? lockedByPeer
        ? 'DOWNLOADED · PEER'
        : 'DOWNLOADED'
      : state;

  return (
    <span className="inline-flex items-center gap-1 flex-wrap">
      <span
        className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2 py-0.5 text-[11px] font-medium rounded-md border ${
          state === 'DRAFT' ? 'border-dashed' : ''
        } ${state === 'DISCARDED' ? 'line-through opacity-85' : ''} ${COLOR_MAP[color] ?? COLOR_MAP.blue}`}
        title={`Status "${label}" inherits physical locality: ${state}`}
      >
        {localityIcon}
        <span>{label}</span>
        {showLocalityTag && (
          <span className="text-[9px] font-mono uppercase tracking-wider opacity-75 border-l border-current/25 pl-1.5">
            {localityTag}
          </span>
        )}
        {syncPending && !syncRejected && (
          <span
            title="Offline mutations queued (sync_pending)"
            className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0"
          />
        )}
      </span>
      {syncRejected && (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded-full bg-rose-100 text-rose-700 border border-rose-300 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-700">
          <AlertTriangle className="w-2.5 h-2.5" />
          sync_rejected
        </span>
      )}
    </span>
  );
};

/**
 * Compact locality metadata tag used inside Status Graph Designer nodes and Status Path segments.
 */
export const LocalityPill: React.FC<{ state: DataState; lockedByPeer?: boolean }> = ({
  state,
  lockedByPeer = false,
}) => {
  const styles: Record<DataState, { cls: string; icon: React.ReactNode; label: string }> = {
    DRAFT: {
      cls: 'bg-slate-100 text-slate-600 border-slate-300 border-dashed dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600',
      icon: <FileEdit className="w-2.5 h-2.5" />,
      label: 'DRAFT',
    },
    UPLOADED: {
      cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
      icon: <Cloud className="w-2.5 h-2.5" />,
      label: 'UPLOADED',
    },
    DOWNLOADED: lockedByPeer
      ? {
          cls: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
          icon: <Lock className="w-2.5 h-2.5" />,
          label: 'DOWNLOADED',
        }
      : {
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
          icon: <Unlock className="w-2.5 h-2.5" />,
          label: 'DOWNLOADED',
        },
    DISCARDED: {
      cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
      icon: <Trash2 className="w-2.5 h-2.5" />,
      label: 'DISCARDED',
    },
  };
  const cfg = styles[state];
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-mono font-semibold rounded border whitespace-nowrap shrink-0 ${cfg.cls}`}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

/**
 * Renders a record's fractal hierarchy naturally as a status path:
 * e.g. Customs Inspection [DOWNLOADED] / Temp Audit [DOWNLOADED] / Probe Reading [UPLOADED]
 */
export const StatusPathBreadcrumb: React.FC<{
  segments: ResolvedStatusSegment[];
  lockedByPeer?: boolean;
  compact?: boolean;
}> = ({ segments, lockedByPeer = false, compact = false }) => (
  <div className="inline-flex items-center gap-1 flex-wrap">
    {segments.map((seg, idx) => (
      <React.Fragment key={`${seg.depth}-${seg.node.id}`}>
        {idx > 0 && <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />}
        <span
          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 border text-[10px] font-mono ${
            idx === segments.length - 1
              ? COLOR_MAP[seg.node.color]
              : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
          }`}
          title={`Level ${seg.depth} (${seg.hubName}) · state: ${seg.node.state}`}
        >
          {!compact && <span className="opacity-60">L{seg.depth}</span>}
          <span className="font-sans font-medium">{seg.node.label}</span>
          <span className="opacity-70 text-[9px]">[{seg.node.state}]</span>
          {seg.node.state === 'DOWNLOADED' && lockedByPeer && (
            <Lock className="w-2.5 h-2.5 text-amber-600" />
          )}
        </span>
      </React.Fragment>
    ))}
  </div>
);

export const StatusBadge: React.FC<{
  status: string;
  color?: StatusNode['color'];
}> = ({ status, color = 'blue' }) => (
  <span
    className={`inline-flex items-center whitespace-nowrap shrink-0 px-2 py-0.5 text-[11px] font-medium rounded-md border ${COLOR_MAP[color] ?? COLOR_MAP.blue}`}
  >
    {status.replace(/_/g, ' ')}
  </span>
);

export const RoleBadge: React.FC<{ role: NodeRole }> = ({ role }) => {
  const styles: Record<NodeRole, string> = {
    PRIMARY: 'bg-blue-600/10 text-blue-700 border-blue-500/30 dark:bg-blue-500/20 dark:text-blue-300',
    'SUB-PRIMARY': 'bg-violet-600/10 text-violet-700 border-violet-500/30 dark:bg-violet-500/20 dark:text-violet-300',
    WORKER: 'bg-emerald-600/10 text-emerald-700 border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300',
    REPLICA: 'bg-slate-600/10 text-slate-700 border-slate-500/30 dark:bg-slate-500/20 dark:text-slate-300',
  };
  return (
    <span className={`inline-flex items-center whitespace-nowrap shrink-0 px-1.5 py-0.5 text-[10px] font-mono font-semibold tracking-wide rounded border ${styles[role]}`}>
      {role}
    </span>
  );
};

export const ActorBadge: React.FC<{ type: ActorType; name?: string }> = ({ type, name }) => {
  if (type === 'agent') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800">
        <Sparkles className="w-3 h-3" />
        <span>{name ?? 'Silicon Employee'}</span>
      </span>
    );
  }
  if (type === 'bot') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
        <Bot className="w-3 h-3" />
        <span>{name ?? 'System Bot'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700">
      <User className="w-3 h-3" />
      <span>{name ?? 'Human'}</span>
    </span>
  );
};

export const TransportPill: React.FC<{
  mode: TransportModeId;
  pendingCount?: number;
  compact?: boolean;
}> = ({ mode, pendingCount = 0, compact }) => {
  const cfg: Record<
    TransportModeId,
    { label: string; short: string; cls: string; icon: React.ReactNode }
  > = {
    mode1_p2p: {
      label: 'Mode 1 · Local P2P',
      short: 'P2P',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
      icon: <Wifi className="w-3.5 h-3.5" />,
    },
    mode2_ble: {
      label: 'Mode 2 · BLE CoC',
      short: 'BLE',
      cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
      icon: <Bluetooth className="w-3.5 h-3.5" />,
    },
    mode3_lan: {
      label: 'Mode 3 · Intranet LAN',
      short: 'LAN',
      cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
      icon: <HardDrive className="w-3.5 h-3.5" />,
    },
    mode4_cloud: {
      label: 'Mode 4 · Cloud Blind Relay',
      short: 'Relay',
      cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
      icon: <Globe className="w-3.5 h-3.5" />,
    },
    offline: {
      label: 'Offline · Local SQLite',
      short: 'Offline',
      cls: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
      icon: <CloudOff className="w-3.5 h-3.5" />,
    },
  };

  const c = cfg[mode];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium rounded-md border ${c.cls}`}
    >
      {c.icon}
      <span>{compact ? c.short : c.label}</span>
      {pendingCount > 0 && (
        <span className="ml-0.5 px-1.5 py-0.2 text-[10px] font-mono font-semibold rounded-full bg-amber-500 text-white tabular-nums">
          {pendingCount}
        </span>
      )}
    </span>
  );
};

export const TTLCountdown: React.FC<{
  minutesRemaining?: number;
  totalMinutes?: number;
}> = ({ minutesRemaining = 180, totalMinutes = 240 }) => {
  const pct = Math.max(0, Math.min(100, Math.round((minutesRemaining / Math.max(1, totalMinutes)) * 100)));
  const hrs = Math.floor(minutesRemaining / 60);
  const mins = minutesRemaining % 60;
  const urgent = pct < 20;

  return (
    <div className="inline-flex items-center gap-2 text-xs font-mono tabular-nums">
      <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
        <div
          className={`h-full rounded-full ${urgent ? 'bg-rose-500' : pct < 45 ? 'bg-amber-500' : 'bg-emerald-500'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={urgent ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-slate-600 dark:text-slate-300'}>
        TTL {hrs}h {String(mins).padStart(2, '0')}m
      </span>
    </div>
  );
};

export const SandboxBadge: React.FC<{ runtime: 'boa_ts' | 'wasmtime_rust' | 'ses_tsx' }> = ({ runtime }) => {
  if (runtime === 'wasmtime_rust') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-orange-50 text-orange-700 border border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800">
        <Radio className="w-2.5 h-2.5" />
        Rust / Wasmtime HPC
      </span>
    );
  }
  if (runtime === 'ses_tsx') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800">
        <CheckCircle2 className="w-2.5 h-2.5" />
        SES React TSX
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
      <CheckCircle2 className="w-2.5 h-2.5" />
      TS / Boa Sandbox
    </span>
  );
};
