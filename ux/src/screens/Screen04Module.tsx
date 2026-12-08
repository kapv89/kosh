import React, { useState } from 'react';
import {
  FileSpreadsheet,
  GitGraph,
  Layers,
  Plus,
  ShieldCheck,
  Webhook,
  X,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { getMaxConfiguredGraphDepth, resolveRecordStatus } from '../utils/statusGraph';

export const Screen04Module: React.FC = () => {
  const { activeOrg, activeModule, isMobile, isTablet, navigate, createForm } = useKosh();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [techId, setTechId] = useState('');
  const [desc, setDesc] = useState('');

  if (!activeModule) {
    return <div className="p-6 text-sm text-slate-500">No module selected.</div>;
  }

  const forms = activeOrg.forms.filter((f) => f.moduleId === activeModule.id);

  return (
    <div className={`max-w-7xl mx-auto ${isMobile ? 'p-3.5 space-y-4' : 'p-5 space-y-5'}`}>
      <div className={`flex flex-col ${isMobile ? '' : 'sm:flex-row sm:items-center'} justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800`}>
        <div>
          <div className="text-[11px] font-mono text-slate-500">
            Screen 4 · Module Workspace · {activeOrg.name}
          </div>
          <h1 className={`${isMobile ? 'text-lg' : 'text-xl'} font-semibold tracking-tight text-slate-900 dark:text-white mt-0.5`}>
            {activeModule.name}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{activeModule.description}</p>
        </div>

        <button
          onClick={() => setCreateOpen(true)}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 ${isMobile ? 'w-full' : 'shrink-0'}`}
        >
          <Plus className="w-4 h-4" />
          <span>Create Form Schema</span>
        </button>
      </div>

      {/* Form Cards Grid */}
      <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : isTablet ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 lg:grid-cols-2'}`}>
        {forms.map((form) => {
          const recs = activeOrg.records.filter((r) => r.formId === form.id);
          const hooks = activeOrg.hooks.filter((h) => h.formId === form.id);
          const resolvedList = recs.map((r) => resolveRecordStatus(form, r, activeOrg.name));
          const counts = {
            draft: resolvedList.filter((r) => r.rootState === 'DRAFT').length,
            uploaded: resolvedList.filter((r) => r.rootState === 'UPLOADED').length,
            mine: resolvedList.filter((r) => r.rootState === 'DOWNLOADED' && !r.isLockedByPeer).length,
            other: resolvedList.filter((r) => r.rootState === 'DOWNLOADED' && r.isLockedByPeer).length,
          };
          const maxNestedDepth = getMaxConfiguredGraphDepth(form.statuses);
          const total = Math.max(1, recs.length);

          return (
            <div
              key={form.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] p-4 flex flex-col justify-between gap-4 hover:border-blue-400/80 dark:hover:border-blue-700 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <button
                      onClick={() => navigate('form_dashboard', { formId: form.id })}
                      className="text-left text-base font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      {form.name}
                    </button>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className="font-mono text-[11px] text-slate-500">
                        {form.technicalId}.textproto
                      </span>
                      <span className="px-1.5 py-0.2 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        Epoch v{form.schemaEpoch}
                      </span>
                      {form.fractalPolicy.isBooksOfAccountForm && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.2 text-[10px] font-mono rounded bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          <ShieldCheck className="w-3 h-3" />
                          Books of Account (Depth 0 Only)
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div className="text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
                      {recs.length}
                    </div>
                    <div className="text-[10px] text-slate-400">records</div>
                  </div>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed">{form.description}</p>

                {/* Physical Locality Distribution (Inherited from StatusNode.state) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                    <span>Physical Locality (Inherited from Status)</span>
                    <span>
                      DRAFT:{counts.draft} · UP:{counts.uploaded} · DL:{counts.mine + counts.other}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                    {counts.draft > 0 && (
                      <div
                        className="bg-slate-400"
                        style={{ width: `${(counts.draft / total) * 100}%` }}
                        title={`draft: ${counts.draft}`}
                      />
                    )}
                    {counts.uploaded > 0 && (
                      <div
                        className="bg-sky-500"
                        style={{ width: `${(counts.uploaded / total) * 100}%` }}
                        title={`uploaded: ${counts.uploaded}`}
                      />
                    )}
                    {counts.mine > 0 && (
                      <div
                        className="bg-emerald-500"
                        style={{ width: `${(counts.mine / total) * 100}%` }}
                        title={`downloaded (mine): ${counts.mine}`}
                      />
                    )}
                    {counts.other > 0 && (
                      <div
                        className="bg-amber-500"
                        style={{ width: `${(counts.other / total) * 100}%` }}
                        title={`downloaded (other): ${counts.other}`}
                      />
                    )}
                  </div>
                </div>

                {/* Metadata Chips */}
                <div className="flex items-center gap-3 flex-wrap text-[11px] font-mono text-slate-500">
                  <span>{form.fields.length} fields</span>
                  <span>·</span>
                  <span>
                    {form.statuses.length} statuses / {form.transitions.length} edges
                  </span>
                  <span>·</span>
                  <span>{hooks.length} hooks</span>
                  <span>·</span>
                  <span>Fractal Nested Depth: L{maxNestedDepth} (cap L{form.fractalPolicy.maxDelegationDepth})</span>
                </div>
              </div>

              {/* Action Buttons to Screens 5, 6, 7, 8 */}
              <div className={`grid gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 ${isMobile ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
                <button
                  onClick={() => navigate('form_dashboard', { formId: form.id })}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Dashboard
                </button>
                <button
                  onClick={() => navigate('edit_form', { formId: form.id })}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Edit Form
                </button>
                <button
                  onClick={() => navigate('status_graph', { formId: form.id })}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <GitGraph className="w-3.5 h-3.5" />
                  Graph
                </button>
                <button
                  onClick={() => navigate('form_hooks', { formId: form.id })}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Webhook className="w-3.5 h-3.5" />
                  Hooks ({hooks.length})
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Form Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold">Create New Form Schema (.textproto)</h3>
              <button onClick={() => setCreateOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Display Name</label>
                <input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!techId) setTechId(e.target.value.trim().replace(/\s+/g, '_'));
                  }}
                  placeholder="e.g. Cold Storage Inspection"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Technical ID (SQLite Table &amp; textproto)</label>
                <input
                  value={techId}
                  onChange={(e) => setTechId(e.target.value)}
                  placeholder="Cold_Storage_Inspection"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea
                  rows={2}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Purpose and compliance scope for this schema."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setCreateOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                disabled={!name.trim() || !techId.trim()}
                onClick={() => {
                  createForm(
                    activeModule.id,
                    name.trim(),
                    techId.trim(),
                    desc.trim() || 'Sovereign form schema.',
                  );
                  setCreateOpen(false);
                }}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Create &amp; Open Builder
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
