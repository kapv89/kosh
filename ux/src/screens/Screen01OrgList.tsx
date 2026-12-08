import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Database,
  GitBranch,
  Plus,
  QrCode,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { RoleBadge, TransportPill } from '../components/KoshBadges';
import { NodeRole } from '../types/kosh';

export const Screen01OrgList: React.FC = () => {
  const { orgs, isMobile, isTablet, selectOrg, setQrEnrollMode, createOrganization } = useKosh();
  const [roleFilter, setRoleFilter] = useState<'ALL' | NodeRole>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [orgSubtitle, setOrgSubtitle] = useState('');
  const [deviceRole, setDeviceRole] = useState<NodeRole>('PRIMARY');
  const [aiPrompt, setAiPrompt] = useState('');

  const filtered = orgs.filter((o) => roleFilter === 'ALL' || o.deviceRole === roleFilter);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    createOrganization({
      name: orgName.trim(),
      subtitle: orgSubtitle.trim(),
      deviceRole,
      aiPrompt: aiPrompt.trim() || undefined,
    });
    setCreateOpen(false);
    setOrgName('');
    setOrgSubtitle('');
    setAiPrompt('');
  };

  return (
    <div className={`max-w-6xl mx-auto ${isMobile ? 'p-3.5 space-y-4' : 'p-6 space-y-6'}`}>
      {/* Hero Header */}
      <div className={`flex flex-col ${isMobile ? '' : 'md:flex-row md:items-end'} justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800`}>
        <div>
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800 mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            Screen 1 · Local Sovereign Workspace Launcher
          </div>
          <h1 className={`${isMobile ? 'text-lg' : 'text-2xl'} font-semibold tracking-tight text-slate-900 dark:text-white`}>
            Organizations on This Device
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Every organization runs as an isolated local SQLite + embedded Git repository with Ed25519 identity, exclusive write leases, and zero cloud dependency.
          </p>
        </div>

        <div className={`flex items-center gap-2 shrink-0 ${isMobile ? 'grid grid-cols-2 w-full' : ''}`}>
          <button
            onClick={() => setQrEnrollMode('scan')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">Scan QR</span>
          </button>
          <button
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 shadow-xs"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="truncate">{isMobile ? 'New Org' : 'Create New Organization'}</span>
          </button>
        </div>
      </div>

      {/* Role Filter Pills */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className={`flex items-center gap-1.5 ${isMobile ? 'overflow-x-auto pb-1 w-full flex-nowrap' : 'flex-wrap'}`}>
          {(['ALL', 'PRIMARY', 'SUB-PRIMARY', 'WORKER', 'REPLICA'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`px-2.5 py-1.5 text-xs font-mono rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                roleFilter === r
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {r === 'ALL' ? `All (${orgs.length})` : r}
            </button>
          ))}
        </div>

        {!isMobile && (
          <div className="text-xs font-mono text-slate-500">
            Storage Root: <span className="text-slate-700 dark:text-slate-300">~/.kosh/tenants/</span> · Noise_IK Ready
          </div>
        )}
      </div>

      {/* Organization Cards Grid */}
      <div
        className={`grid gap-4 ${
          isMobile ? 'grid-cols-1' : isTablet ? 'grid-cols-2' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {filtered.map((org) => {
          const hitlCount = org.orgScripts.filter((s) => s.lastStatus === 'HITL Paused').length;
          return (
            <div
              key={org.id}
              onClick={() => selectOrg(org.id, true)}
              className="group cursor-pointer rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-md transition-all p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate group-hover:text-blue-600 dark:group-hover:text-blue-400">
                        {org.name}
                      </h2>
                      <div className="text-[11px] font-mono text-slate-500 truncate">{org.shortId}</div>
                    </div>
                  </div>
                  <RoleBadge role={org.deviceRole} />
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {org.subtitle}
                </p>

                <div className="flex items-center justify-between flex-wrap gap-2">
                  <TransportPill mode={org.activeTransport} pendingCount={org.pendingOpsCount} compact />
                  {hitlCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-semibold rounded-full bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
                      <Sparkles className="w-3 h-3" />
                      {hitlCount} HITL Draft
                    </span>
                  )}
                </div>

                {/* Local SQLite + Git Metadata */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] font-mono tabular-nums">
                  <div>
                    <div className="text-slate-400 text-[10px]">SQLite</div>
                    <div className="text-slate-800 dark:text-slate-200 font-medium inline-flex items-center gap-1">
                      <Database className="w-3 h-3 text-slate-400" />
                      {org.sqliteSizeMb} MB
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10px]">Git HEAD</div>
                    <div className="text-slate-800 dark:text-slate-200 font-medium inline-flex items-center gap-1">
                      <GitBranch className="w-3 h-3 text-slate-400" />
                      {org.gitHeadSha}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10px]">Modules</div>
                    <div className="text-slate-800 dark:text-slate-200 font-medium">
                      {org.modules.length} mod · {org.forms.length} frm
                    </div>
                  </div>
                </div>

                {/* Auth TTL Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Auth Certificate TTL</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {org.authTtlLabel}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        org.authTtlPct < 20
                          ? 'bg-rose-500'
                          : org.authTtlPct < 50
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${org.authTtlPct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="text-slate-500 truncate">{org.lastSyncLabel}</span>
                <span className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 shrink-0">
                  Open <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create New Organization Modal (with Generative AI Onboarding) */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-semibold">Initialize New Sovereign Organization</h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Organization Name
                </label>
                <input
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="e.g. Deccan Bio-Agri Logistics"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Subtitle / Domain Scope
                  </label>
                  <input
                    value={orgSubtitle}
                    onChange={(e) => setOrgSubtitle(e.target.value)}
                    placeholder="Cold-chain & compliance node"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    This Device&apos;s Topology Role
                  </label>
                  <select
                    value={deviceRole}
                    onChange={(e) => setDeviceRole(e.target.value as NodeRole)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="PRIMARY">PRIMARY (Depth-0 Authoritative)</option>
                    <option value="SUB-PRIMARY">SUB-PRIMARY (Depth-1 Lease Hub)</option>
                    <option value="WORKER">WORKER (Edge Lease Node)</option>
                  </select>
                </div>
              </div>

              <div className="rounded-lg border border-violet-200 dark:border-violet-800/70 bg-violet-50/50 dark:bg-violet-950/20 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generative AI Onboarding (Optional)</span>
                </div>
                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Describe your workflow in plain English — e.g. 'Track inter-state pharma deliveries with cold-chain temperature telemetry, gate pass approvals, and double-entry freight billing.'"
                  className="w-full px-2.5 py-2 text-xs rounded-md border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-950 resize-none"
                />
                <div className="text-[11px] text-slate-500">
                  Scaffolds initial <code className="font-mono">.textproto</code> schema, status DAG, and genesis Git commit locally.
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Create Local Node
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
