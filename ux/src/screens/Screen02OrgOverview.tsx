import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArchiveRestore,
  ArrowUpRight,
  Cpu,
  GitBranch,
  HardDrive,
  Layers,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { RoleBadge, TransportPill } from '../components/KoshBadges';
import { ModuleDefinition } from '../types/kosh';
import { resolveRecordStatus } from '../utils/statusGraph';

export const Screen02OrgOverview: React.FC = () => {
  const {
    activeOrg,
    isMobile,
    isTablet,
    navigate,
    setTransportMode,
    toggleTransportEnabled,
    syncAllPendingOps,
    setGitDrawerOpen,
    salvageQuarantinedItem,
    createModule,
  } = useKosh();

  const [newModOpen, setNewModOpen] = useState(false);
  const [modName, setModName] = useState('');
  const [modDesc, setModDesc] = useState('');
  const [modIcon, setModIcon] = useState<ModuleDefinition['icon']>('shield');

  const leasedMineCount = activeOrg.records.filter((r) => {
    const f = activeOrg.forms.find((fm) => fm.id === r.formId);
    if (!f) return false;
    const res = resolveRecordStatus(f, r, activeOrg.name);
    return (res.rootState === 'DOWNLOADED' || res.leafState === 'DOWNLOADED') && !res.isLockedByPeer;
  }).length;
  const pendingCount = activeOrg.records.filter((r) => r.syncPending).length;
  const hitlCount = activeOrg.orgScripts.filter((s) => s.lastStatus === 'HITL Paused').length;

  return (
    <div className={`max-w-7xl mx-auto ${isMobile ? 'p-3.5 space-y-4' : 'p-5 space-y-5'}`}>
      {/* Header Row */}
      <div className={`flex flex-col ${isMobile ? '' : 'sm:flex-row sm:items-center'} justify-between gap-3`}>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className={`${isMobile ? 'text-lg' : 'text-xl'} font-semibold tracking-tight text-slate-900 dark:text-white`}>
              {activeOrg.name}
            </h1>
            <RoleBadge role={activeOrg.deviceRole} />
            <span className="text-xs font-mono text-slate-500">{activeOrg.shortId}</span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{activeOrg.subtitle}</p>
        </div>

        <div className={`flex items-center gap-2 ${isMobile ? 'grid grid-cols-2 w-full' : 'flex-wrap'}`}>
          <button
            onClick={() => setGitDrawerOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <GitBranch className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="truncate">Git ({activeOrg.gitHeadSha})</span>
          </button>
          <button
            onClick={() => setNewModOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>New Module</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className={`grid gap-3 ${isMobile ? 'grid-cols-2' : isTablet ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-2 lg:grid-cols-4'}`}>
        <KpiCard
          label="Total Records"
          value={String(activeOrg.records.length)}
          sub={`${leasedMineCount} leased by this node · ${activeOrg.forms.length} schemas`}
          icon={<Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
        />
        <KpiCard
          label="Pending Sync Ops"
          value={String(activeOrg.pendingOpsCount)}
          sub={`${pendingCount} record(s) marked sync_pending`}
          icon={<Activity className="w-4 h-4 text-amber-500" />}
          accent={activeOrg.pendingOpsCount > 0 ? 'amber' : 'emerald'}
        />
        <KpiCard
          label="Enrolled Devices & Peers"
          value={`${activeOrg.peers.filter((p) => p.status === 'Online').length}/${activeOrg.peers.length}`}
          sub={`${activeOrg.principals.length} principals · ${activeOrg.devices.length} certs`}
          icon={<Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
        />
        <KpiCard
          label="Schema Epoch / Git"
          value={`Epoch v${activeOrg.schemaEpoch}`}
          sub={`${activeOrg.gitCommitCount} commits · ${activeOrg.sqliteSizeMb} MB SQLite`}
          icon={<HardDrive className="w-4 h-4 text-violet-600 dark:text-violet-400" />}
        />
      </div>

      {/* HITL Banner if an Agent Draft is waiting */}
      {hitlCount > 0 && (
        <div className="rounded-xl border border-violet-200 dark:border-violet-800/80 bg-violet-50/70 dark:bg-violet-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-violet-900 dark:text-violet-200">
                {hitlCount} Silicon Employee Draft Paused for Human-in-the-Loop (HITL) Steering
              </div>
              <div className="text-[11px] text-violet-700 dark:text-violet-300 mt-0.5">
                Agent branch tripped <code className="font-mono">swc</code> AST security gate. Inspect live SES preview, steer via natural language, or approve &amp; merge.
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              const target = activeOrg.orgScripts.find((s) => s.lastStatus === 'HITL Paused');
              if (target) navigate('org_script_editor', { scriptId: target.id });
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-700 shrink-0"
          >
            Open HITL Studio <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className={`grid grid-cols-1 ${isMobile ? '' : 'lg:grid-cols-12'} gap-5`}>
        {/* Left 7 cols: Modules Grid + Fractal Custody & Quarantine */}
        <div className={`${isMobile ? '' : 'lg:col-span-7'} space-y-5`}>
          {/* Installed Modules */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Installed Modules ({activeOrg.modules.length})
              </h2>
              <span className="text-[11px] font-mono text-slate-400">Depth-0 Authoritative</span>
            </div>
            <div className={`p-3.5 sm:p-4 grid gap-3 ${isMobile ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
              {activeOrg.modules.map((mod) => {
                const modForms = activeOrg.forms.filter((f) => f.moduleId === mod.id);
                const modRecs = activeOrg.records.filter((r) => modForms.some((f) => f.id === r.formId));
                return (
                  <div
                    key={mod.id}
                    onClick={() => navigate('module', { moduleId: mod.id })}
                    className="group cursor-pointer rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 hover:border-blue-400 dark:hover:border-blue-600 p-3.5 space-y-2 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400">
                        {mod.name}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500" />
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2">{mod.description}</p>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[11px] font-mono text-slate-500 tabular-nums">
                      <span>{modForms.length} form(s)</span>
                      <span>{modRecs.length} record(s)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Fractal Sub-Primary Custody & Quarantined Draft Archive */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Fractal Custody Topology &amp; Quarantined Draft Archive
                </h2>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Depth 0 Authoring Only
              </span>
            </div>

            <div className="p-4 space-y-3">
              {/* Mini Fractal Tree Visual (Nested strictly inside DOWNLOADED statuses) */}
              <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3 font-mono text-xs space-y-1.5 overflow-x-auto">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-blue-600 dark:text-blue-400 font-semibold">
                    Level 0 · {activeOrg.name} (Root Status Graph)
                  </span>
                  <span className="text-[10px] text-slate-500">state = StatusNode metadata</span>
                </div>
                <div className="pl-3 border-l-2 border-amber-400/70 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-amber-700 dark:text-amber-300">
                    <span>↳ Customs_Inspection [state: DOWNLOADED] ◄── Lease Boundary</span>
                  </div>
                  <div className="pl-4 border-l-2 border-violet-400/70 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-violet-700 dark:text-violet-300">
                      <span>↳ Level 1 Nested Graph · Temp_Audit [state: DOWNLOADED]</span>
                    </div>
                    <div className="pl-4 border-l-2 border-emerald-400/70 flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-300">
                      <span>↳ Level 2 Nested Graph · Probe_Reading [state: UPLOADED]</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quarantined Items */}
              {activeOrg.quarantinedItems.length === 0 ? (
                <div className="text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2">
                  Zero quarantined offline drafts. All Sub-Primary leases returned cleanly before TTL expiry.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Quarantined Offline Edits ({activeOrg.quarantinedItems.length}) — Zero Silent Data Loss</span>
                  </div>
                  {activeOrg.quarantinedItems.map((q) => (
                    <div
                      key={q.id}
                      className="rounded-lg border border-amber-200 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs font-mono font-semibold text-slate-900 dark:text-white">
                          {q.recordId} · <span className="text-slate-500">{q.formName}</span>
                        </div>
                        <div className="text-[11px] text-amber-900 dark:text-amber-200">{q.reason}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {q.timestamp} · {q.localEditsCount} signed field edit(s) preserved
                        </div>
                      </div>
                      <button
                        onClick={() => salvageQuarantinedItem(q.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700 shrink-0"
                      >
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        Salvage to Draft
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 5 cols: Transport Priority Panel + Connected Peers */}
        <div className={`${isMobile ? '' : 'lg:col-span-5'} space-y-5`}>
          {/* Privacy-Ordered Transport Priority Panel */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Sovereign Transport Priority
                </h2>
              </div>
              <button
                onClick={syncAllPendingOps}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className="w-3 h-3" />
                Flush Op-Log
              </button>
            </div>
            <div className="p-3 space-y-2">
              {activeOrg.transports.map((t) => {
                const isActive = activeOrg.activeTransport === t.id;
                return (
                  <div
                    key={t.id}
                    className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                      isActive
                        ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <button
                      onClick={() => setTransportMode(t.id)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                          P{t.priority}
                        </span>
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {t.label}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 mt-1 truncate">
                        {t.protocol} · {t.latencyMs}ms
                      </div>
                    </button>

                    <button
                      onClick={() => toggleTransportEnabled(t.id)}
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-full border shrink-0 ${
                        t.enabled
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:border-slate-700'
                      }`}
                    >
                      {t.enabled ? 'ENABLED' : 'OFF'}
                    </button>
                  </div>
                );
              })}

              <div className="pt-1 flex items-center justify-between text-[11px] text-slate-500 px-1">
                <span className="inline-flex items-center gap-1">
                  <Cpu className="w-3.5 h-3.5" />
                  AI Runtime:
                </span>
                <span className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[220px]">
                  {activeOrg.llmMode}
                </span>
              </div>
            </div>
          </div>

          {/* Connected Peers Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Connected Peers &amp; Domain Op ACKs
              </h2>
              <button
                onClick={() => navigate('org_acl')}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
              >
                Manage ACL →
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {activeOrg.peers.map((peer) => (
                <div key={peer.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          peer.status === 'Online'
                            ? 'bg-emerald-500'
                            : peer.status === 'Degraded'
                              ? 'bg-amber-500'
                              : 'bg-slate-400'
                        }`}
                      />
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {peer.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <RoleBadge role={peer.role} />
                      <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                        ACK seq #{peer.lastAckSeq}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <TransportPill mode={peer.transport} compact />
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5 tabular-nums">
                      {peer.status === 'Offline' ? 'unreachable' : `${peer.latencyMs}ms`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Create Module Modal */}
      {newModOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold">Create New Module</h3>
              <button onClick={() => setNewModOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Module Name</label>
                <input
                  value={modName}
                  onChange={(e) => setModName(e.target.value)}
                  placeholder="e.g. Quality & Cold-Chain Audits"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea
                  rows={2}
                  value={modDesc}
                  onChange={(e) => setModDesc(e.target.value)}
                  placeholder="Operational forms and workflows grouped under this domain."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Icon</label>
                <select
                  value={modIcon}
                  onChange={(e) => setModIcon(e.target.value as ModuleDefinition['icon'])}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="truck">Freight / Truck</option>
                  <option value="ledger">Financial Ledger</option>
                  <option value="shield">Compliance / Shield</option>
                  <option value="zap">Energy / Telemetry</option>
                  <option value="users">HR / Operations</option>
                  <option value="message">CRM / Messaging</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setNewModOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                disabled={!modName.trim()}
                onClick={() => {
                  createModule(modName.trim(), modDesc.trim() || 'Custom sovereign module.', modIcon);
                  setModName('');
                  setModDesc('');
                  setNewModOpen(false);
                }}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Commit Module
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const KpiCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  accent?: 'amber' | 'emerald';
}> = ({ label, value, sub, icon, accent }) => (
  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] p-4 space-y-1.5">
    <div className="flex items-center justify-between text-xs text-slate-500">
      <span>{label}</span>
      {icon}
    </div>
    <div
      className={`text-2xl font-semibold tracking-tight font-mono tabular-nums ${
        accent === 'amber'
          ? 'text-amber-600 dark:text-amber-400'
          : accent === 'emerald'
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-slate-900 dark:text-white'
      }`}
    >
      {value}
    </div>
    <div className="text-[11px] text-slate-500 truncate">{sub}</div>
  </div>
);
