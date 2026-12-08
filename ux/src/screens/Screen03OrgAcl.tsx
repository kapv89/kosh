import React, { useState } from 'react';
import {
  KeyRound,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { ActorBadge, RoleBadge, TransportPill } from '../components/KoshBadges';

export const Screen03OrgAcl: React.FC = () => {
  const { activeOrg, isMobile, isTablet, setQrEnrollMode, updatePrincipal, revokeDevice } = useKosh();
  const [tab, setTab] = useState<'principals' | 'matrix' | 'devices'>('principals');
  const [selectedPrincipalId, setSelectedPrincipalId] = useState<string>(
    activeOrg.principals[0]?.id ?? '',
  );

  const selectedPrincipal =
    activeOrg.principals.find((p) => p.id === selectedPrincipalId) ?? activeOrg.principals[0];

  const [roleMatrix, setRoleMatrix] = useState<
    Record<string, { read: boolean; create: boolean; claimLease: boolean; schemaEdit: boolean; scriptDeploy: boolean }>
  >({
    'Org Admin': { read: true, create: true, claimLease: true, schemaEdit: true, scriptDeploy: true },
    'Field Dispatch Lead': { read: true, create: true, claimLease: true, schemaEdit: false, scriptDeploy: false },
    'Silicon Employee (Agent)': { read: true, create: true, claimLease: true, schemaEdit: false, scriptDeploy: false },
    'Auditor (Read-Only)': { read: true, create: false, claimLease: false, schemaEdit: false, scriptDeploy: false },
  });

  const toggleMatrixCell = (role: string, key: keyof (typeof roleMatrix)[string]) => {
    setRoleMatrix((prev) => ({
      ...prev,
      [role]: { ...prev[role], [key]: !prev[role][key] },
    }));
  };

  return (
    <div className={`max-w-7xl mx-auto ${isMobile ? 'p-3.5 space-y-4' : 'p-5 space-y-5'}`}>
      {/* Header */}
      <div className={`flex flex-col ${isMobile ? '' : 'sm:flex-row sm:items-center'} justify-between gap-3`}>
        <div>
          <h1 className={`${isMobile ? 'text-lg' : 'text-xl'} font-semibold tracking-tight text-slate-900 dark:text-white`}>
            ACL, Roles &amp; Silicon Employee Guardrails
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Ed25519 cryptographic principals, schema-level capability matrix, fail-closed Auth TTLs, and bounded AI autonomy.
          </p>
        </div>
        <button
          onClick={() => setQrEnrollMode('generate')}
          className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 ${isMobile ? 'w-full' : 'shrink-0'}`}
        >
          <QrCode className="w-3.5 h-3.5" />
          <span>Enroll Device via QR</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {(
          [
            ['principals', `Principals (${activeOrg.principals.length})`],
            ['matrix', 'RBAC Matrix'],
            ['devices', `Devices & TTLs (${activeOrg.devices.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3.5 py-2.5 sm:py-2 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
              tab === id
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Principals + Right Inspector */}
      {tab === 'principals' && (
        <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : isTablet ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1 lg:grid-cols-12'}`}>
          <div className={`${isMobile || isTablet ? '' : 'lg:col-span-7'} rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] overflow-hidden`}>
            {isMobile ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeOrg.principals.map((p) => {
                  const selected = selectedPrincipal?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPrincipalId(p.id)}
                      className={`w-full text-left p-3.5 space-y-2 transition-colors ${
                        selected ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{p.name}</div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">{p.handle}</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded-full shrink-0 ${
                            p.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : p.status === 'TTL Expiring'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <ActorBadge type={p.type} name={p.type === 'agent' ? 'Silicon Employee' : p.role} />
                        <span className="text-[10px] font-mono text-slate-500">{p.authTtlPolicy}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Principal</th>
                      <th className="px-4 py-2.5 font-semibold">Type</th>
                      <th className="px-4 py-2.5 font-semibold">Role</th>
                      <th className="px-4 py-2.5 font-semibold">Auth TTL</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {activeOrg.principals.map((p) => {
                      const selected = selectedPrincipal?.id === p.id;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedPrincipalId(p.id)}
                          className={`cursor-pointer transition-colors ${
                            selected
                              ? 'bg-blue-50/70 dark:bg-blue-950/30'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 dark:text-white">{p.name}</div>
                            <div className="text-[11px] font-mono text-slate-500">{p.handle}</div>
                          </td>
                          <td className="px-4 py-3">
                            <ActorBadge type={p.type} name={p.type === 'agent' ? 'Silicon Employee' : p.type} />
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">{p.role}</td>
                          <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">
                            {p.authTtlPolicy}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded-full ${
                                p.status === 'Active'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : p.status === 'TTL Expiring'
                                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right Inspector Panel */}
          {selectedPrincipal && (
            <div className={`${isMobile || isTablet ? '' : 'lg:col-span-5'} rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] p-4 space-y-4`}>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {selectedPrincipal.name}
                    </h3>
                    <ActorBadge type={selectedPrincipal.type} />
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {selectedPrincipal.ed25519Pub}
                  </div>
                </div>
                <KeyRound className="w-4 h-4 text-slate-400" />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 uppercase">Assigned Role</div>
                  <div className="font-medium mt-0.5">{selectedPrincipal.role}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 uppercase">Auth TTL Policy</div>
                  <div className="font-mono mt-0.5">{selectedPrincipal.authTtlPolicy}</div>
                </div>
              </div>

              {/* Silicon Employee Specific Guardrail Controls */}
              {selectedPrincipal.type === 'agent' ? (
                <div className="rounded-xl border border-violet-200 dark:border-violet-800/80 bg-violet-50/40 dark:bg-violet-950/20 p-3.5 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-800 dark:text-violet-300">
                    <Sparkles className="w-4 h-4" />
                    <span>Silicon Employee Autonomy Guardrails</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      LLM Execution Route
                    </label>
                    <select
                      value={selectedPrincipal.llmRoute ?? 'Hybrid Claude + Local Ollama'}
                      onChange={(e) =>
                        updatePrincipal(selectedPrincipal.id, { llmRoute: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-950"
                    >
                      <option value="Anthropic Claude 3.7 Sonnet (Managed)">Anthropic Claude 3.7 Sonnet (Managed)</option>
                      <option value="Air-Gapped Local Ollama (Qwen2.5-Coder 32B)">Air-Gapped Local Ollama (Qwen2.5-Coder 32B)</option>
                      <option value="Hybrid (Ollama Local First → Claude Escalation)">Hybrid (Ollama Local First → Claude Escalation)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-600 dark:text-slate-400">Max Auto-Retry Bound (before HITL Pause)</span>
                      <span className="font-mono font-semibold text-violet-700 dark:text-violet-300">
                        {selectedPrincipal.maxAutoRetries ?? 3} attempts
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={selectedPrincipal.maxAutoRetries ?? 3}
                      onChange={(e) =>
                        updatePrincipal(selectedPrincipal.id, { maxAutoRetries: Number(e.target.value) })
                      }
                      className="w-full accent-violet-600"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Scoped HITL Bypass Permissions (Strict Opt-In)
                    </div>
                    {(selectedPrincipal.scopedBypasses ?? []).map((b, idx) => (
                      <label
                        key={b.scope}
                        className="flex items-center justify-between p-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs cursor-pointer"
                      >
                        <span className="font-mono text-[11px]">{b.scope}</span>
                        <input
                          type="checkbox"
                          checked={b.enabled}
                          onChange={() => {
                            const next = (selectedPrincipal.scopedBypasses ?? []).map((item, i) =>
                              i === idx ? { ...item, enabled: !item.enabled } : item,
                            );
                            updatePrincipal(selectedPrincipal.id, { scopedBypasses: next });
                          }}
                          className="accent-violet-600"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-violet-200/60 dark:border-violet-800/50">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Responsible Human Officer:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {selectedPrincipal.responsibleOfficer ?? 'Aarav Mehta'}
                      </strong>
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Human Principal Cryptographic Controls</span>
                  </div>
                  <p className="text-slate-500 text-[11px] leading-relaxed">
                    Authorized for Depth-0 schema commits, exclusive write lease claims, and HITL co-signing of Silicon Employee branches.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Roles & Schema Matrix */}
      {tab === 'matrix' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Granular RBAC Matrix (Applied Across {activeOrg.forms.length} Form Schemas)
            </span>
            <span className="text-[11px] font-mono text-slate-500">Depth-0 signed ACL policy</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5 text-center">Read SQLite</th>
                  <th className="px-4 py-2.5 text-center">Create Draft</th>
                  <th className="px-4 py-2.5 text-center">Claim Write Lease</th>
                  <th className="px-4 py-2.5 text-center">Edit Schema / Graph</th>
                  <th className="px-4 py-2.5 text-center">Deploy Hooks / UI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {Object.entries(roleMatrix).map(([role, perms]) => (
                  <tr key={role} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{role}</td>
                    {(['read', 'create', 'claimLease', 'schemaEdit', 'scriptDeploy'] as const).map((k) => (
                      <td key={k} className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={perms[k]}
                          onChange={() => toggleMatrixCell(role, k)}
                          className="w-4 h-4 accent-blue-600 cursor-pointer"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Active Device Leases & TTLs */}
      {tab === 'devices' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] overflow-hidden">
          {isMobile ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeOrg.devices.map((dev) => (
                <div key={dev.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                        <Smartphone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{dev.deviceName}</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 truncate mt-0.5">{dev.fingerprint}</div>
                    </div>
                    <RoleBadge role={dev.role} />
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <ActorBadge type={dev.ownerType} name={dev.ownerName} />
                    <TransportPill mode={dev.transport} compact />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2 font-mono tabular-nums text-[11px]">
                      <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${dev.ttlRemainingPct < 20 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                          style={{ width: `${dev.ttlRemainingPct}%` }}
                        />
                      </div>
                      <span>{dev.ttlLabel}</span>
                    </div>
                    <button
                      onClick={() => revokeDevice(dev.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                      Revoke
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Device &amp; Fingerprint</th>
                  <th className="px-4 py-2.5">Owner</th>
                  <th className="px-4 py-2.5">Topology Role</th>
                  <th className="px-4 py-2.5">Transport</th>
                  <th className="px-4 py-2.5">Auth TTL</th>
                  <th className="px-4 py-2.5 text-right">Revoke</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeOrg.devices.map((dev) => (
                  <tr key={dev.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-white">
                        <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                        {dev.deviceName}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 mt-0.5">{dev.fingerprint}</div>
                    </td>
                    <td className="px-4 py-3">
                      <ActorBadge type={dev.ownerType} name={dev.ownerName} />
                    </td>
                    <td className="px-4 py-3">
                      <RoleBadge role={dev.role} />
                    </td>
                    <td className="px-4 py-3">
                      <TransportPill mode={dev.transport} compact />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              dev.ttlRemainingPct < 20 ? 'bg-rose-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${dev.ttlRemainingPct}%` }}
                          />
                        </div>
                        <span>{dev.ttlLabel}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => revokeDevice(dev.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="w-3 h-3" />
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/70 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
            <span>Revoked devices fail-closed immediately upon peer sync or Auth TTL expiration.</span>
          </div>
        </div>
      )}
    </div>
  );
};
