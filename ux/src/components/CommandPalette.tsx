import React, { useMemo, useState } from 'react';
import {
  Search,
  Building2,
  FileSpreadsheet,
  GitBranch,
  Terminal,
  Shield,
  LayoutGrid,
  Webhook,
  Code2,
  X,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { ScreenId } from '../types/kosh';
import { resolveRecordStatus } from '../utils/statusGraph';

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  sublabel: string;
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    orgs,
    activeOrg,
    navigate,
    selectOrg,
    setGitDrawerOpen,
  } = useKosh();
  const [query, setQuery] = useState('');

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [];

    const screens: Array<{ id: ScreenId; label: string; sub: string; icon: React.ReactNode }> = [
      { id: 'org_list', label: 'Screen 1 · Organizations Launcher', sub: 'Switch or create sovereign orgs', icon: <Building2 className="w-4 h-4" /> },
      { id: 'org_overview', label: 'Screen 2 · Organization Overview', sub: 'KPIs, Peers, Transports, Fractal Custody', icon: <LayoutGrid className="w-4 h-4" /> },
      { id: 'org_acl', label: 'Screen 3 · ACL & Silicon Employees', sub: 'RBAC, Auth TTLs, AI Agent Guardrails', icon: <Shield className="w-4 h-4" /> },
      { id: 'module', label: 'Screen 4 · Module Forms View', sub: 'Forms & 2D state distribution', icon: <FileSpreadsheet className="w-4 h-4" /> },
      { id: 'form_dashboard', label: 'Screen 5 · Form Dashboard', sub: 'Table, Kanban & Custom SES Views', icon: <FileSpreadsheet className="w-4 h-4" /> },
      { id: 'status_graph', label: 'Screen 6 · Status Graph Designer', sub: 'DAG transitions & fractal sub-states', icon: <GitBranch className="w-4 h-4" /> },
      { id: 'edit_form', label: 'Screen 7 · Bidirectional Form Builder', sub: 'Visual + textproto + SQLite DDL diff', icon: <Code2 className="w-4 h-4" /> },
      { id: 'form_hooks', label: 'Screen 8 · Form Hooks Registry', sub: 'Boa TS & Wasmtime Rust lifecycle hooks', icon: <Webhook className="w-4 h-4" /> },
      { id: 'form_hook_editor', label: 'Screen 9 · Hook Code Editor & Test Bench', sub: 'Sandboxed AST lint + dry-run rollback', icon: <Terminal className="w-4 h-4" /> },
      { id: 'record', label: 'Screen 10 · Record Detail & Custody Stack', sub: '2D Ownership lease & Fractal Custody', icon: <FileSpreadsheet className="w-4 h-4" /> },
      { id: 'org_scripts', label: 'Screen 12 · Org Scripts & UI Modules', sub: 'Cron, Webhooks, Custom TSX Views', icon: <Terminal className="w-4 h-4" /> },
      { id: 'org_script_editor', label: 'Screen 13 · Live SES & HITL Studio', sub: 'Split-screen Live UI + Agent Steering', icon: <Code2 className="w-4 h-4" /> },
    ];

    for (const s of screens) {
      list.push({
        id: `scr_${s.id}`,
        group: 'Core Screens',
        label: s.label,
        sublabel: s.sub,
        icon: s.icon,
        action: () => navigate(s.id),
      });
    }

    for (const org of orgs) {
      list.push({
        id: `org_${org.id}`,
        group: 'Organizations',
        label: org.name,
        sublabel: `${org.deviceRole} · ${org.shortId} · Epoch ${org.schemaEpoch}`,
        icon: <Building2 className="w-4 h-4" />,
        action: () => selectOrg(org.id, true),
      });
    }

    for (const form of activeOrg.forms) {
      list.push({
        id: `form_${form.id}`,
        group: `Forms (${activeOrg.name})`,
        label: form.name,
        sublabel: `${form.technicalId}.textproto · Epoch ${form.schemaEpoch}`,
        icon: <FileSpreadsheet className="w-4 h-4" />,
        action: () => navigate('form_dashboard', { formId: form.id }),
      });
    }

    for (const rec of activeOrg.records) {
      const form = activeOrg.forms.find((f) => f.id === rec.formId);
      const resolved = form ? resolveRecordStatus(form, rec, activeOrg.name) : null;
      list.push({
        id: `rec_${rec.id}`,
        group: 'Records',
        label: `${rec.id} · ${rec.title}`,
        sublabel: resolved
          ? `${resolved.pathLabel} [${resolved.leafState}]`
          : rec.statusPath.join(' / '),
        icon: <FileSpreadsheet className="w-4 h-4" />,
        action: () => navigate('record', { recordId: rec.id }),
      });
    }

    for (const script of activeOrg.orgScripts) {
      list.push({
        id: `sc_${script.id}`,
        group: 'Org Scripts & UI Modules',
        label: script.name,
        sublabel: `${script.filepath} · ${script.branch}`,
        icon: <Terminal className="w-4 h-4" />,
        action: () => navigate('org_script_editor', { scriptId: script.id }),
      });
    }

    list.push({
      id: 'git_drawer',
      group: 'Git & Rollback',
      label: 'Open Embedded Git History & Instant Offline Rollback',
      sublabel: `HEAD ${activeOrg.gitHeadSha} on ${activeOrg.gitBranch}`,
      icon: <GitBranch className="w-4 h-4" />,
      action: () => setGitDrawerOpen(true),
    });

    return list;
  }, [activeOrg, navigate, orgs, selectOrg, setGitDrawerOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 18);
    return items
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          i.sublabel.toLowerCase().includes(q) ||
          i.group.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [items, query]);

  if (!commandPaletteOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 bg-slate-950/60 backdrop-blur-[2px] p-4"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any Kosh screen, organization, form, record, or Git commit..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            onClick={() => setCommandPaletteOpen(false)}
            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No matching Kosh entities in local SQLite index.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  item.action();
                  setCommandPaletteOpen(false);
                  setQuery('');
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
              >
                <span className="text-slate-400 dark:text-slate-500 shrink-0">{item.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.label}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">{item.sublabel}</div>
                </div>
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 shrink-0">
                  {item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
