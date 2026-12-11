import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudOff,
  Code2,
  FileSpreadsheet,
  GitBranch,
  GitGraph,
  Layers,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Tablet,
  Terminal,
  Truck,
  Users,
  Webhook,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { RoleBadge, TransportPill } from './KoshBadges';
import { InPlaceLiveEditor } from './InPlaceLiveEditor';
import { CommandPalette } from './CommandPalette';
import { GitRollbackDrawer } from './GitRollbackDrawer';
import { QrEnrollModal } from './QrEnrollModal';
import { ScreenId, TransportModeId } from '../types/kosh';

const SCREEN_TITLES: Record<ScreenId, { num: string; title: string }> = {
  org_list: { num: '01', title: 'Organizations Launcher' },
  org_overview: { num: '02', title: 'Organization Overview' },
  org_acl: { num: '03', title: 'ACL & Silicon Employees' },
  module: { num: '04', title: 'Module' },
  form_dashboard: { num: '05', title: 'Form Dashboard' },
  status_graph: { num: '06', title: 'Status Graph Designer' },
  edit_form: { num: '07', title: 'Form Schema Builder' },
  form_hooks: { num: '08', title: 'Form Hooks Registry' },
  form_hook_editor: { num: '09', title: 'Hook Code Editor' },
  record: { num: '10', title: 'Record & Custody Stack' },
  status_change: { num: '11', title: 'Status Transition' },
  org_scripts: { num: '12', title: 'Org Scripts & UI Modules' },
  org_script_editor: { num: '13', title: 'Live SES & HITL Studio' },
};

const ModuleIcon: React.FC<{ icon: string; className?: string }> = ({ icon, className = 'w-4 h-4' }) => {
  switch (icon) {
    case 'truck':
      return <Truck className={className} />;
    case 'ledger':
      return <BookOpen className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'message':
      return <MessageSquare className={className} />;
    default:
      return <Shield className={className} />;
  }
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    orgs,
    activeOrg,
    activeScreen,
    activeModule,
    activeForm,
    activeRecord,
    darkMode,
    viewportMode,
    effectiveViewport,
    isMobile,
    isTablet,
    sidebarCollapsed,
    mobileNavOpen,
    liveEditOpen,
    simulateTtlLow,
    toast,
    navigate,
    selectOrg,
    toggleDarkMode,
    setViewportMode,
    toggleSidebar,
    setMobileNavOpen,
    setLiveEditOpen,
    setCommandPaletteOpen,
    setGitDrawerOpen,
    setTransportMode,
    syncAllPendingOps,
    setSimulateTtlLow,
    clearToast,
  } = useKosh();

  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [syncMenuOpen, setSyncMenuOpen] = useState(false);
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [tabletDrawerOpen, setTabletDrawerOpen] = useState(false);

  const hitlPendingScripts = activeOrg.orgScripts.filter((s) => s.lastStatus === 'HITL Paused');
  const effectiveTtlPct = simulateTtlLow ? 11 : activeOrg.authTtlPct;
  const effectiveTtlLabel = simulateTtlLow ? '0d 01h 18m (<15% Fail-Closed)' : activeOrg.authTtlLabel;

  const isSimulatedFrame = viewportMode !== 'desktop' && typeof window !== 'undefined' && window.innerWidth >= 1180;
  const isModuleExpanded = (modId: string) => expandedModules[modId] ?? true;

  const frameClass =
    viewportMode === 'mobile' && isSimulatedFrame
      ? 'w-[390px] max-w-full h-[844px] max-h-[calc(100vh-3rem)] my-3 mx-auto rounded-[28px] border-[6px] border-slate-800 dark:border-slate-700 shadow-2xl overflow-hidden relative transform-gpu'
      : viewportMode === 'tablet' && isSimulatedFrame
        ? 'w-[1024px] max-w-[calc(100vw-2rem)] h-[calc(100vh-3.25rem)] my-3 mx-auto rounded-2xl border-2 border-slate-300 dark:border-slate-700 shadow-2xl overflow-hidden relative transform-gpu'
        : 'w-full h-dvh relative';

  const showDesktopSidebar = !isMobile && !isTablet && activeScreen !== 'org_list';
  const showTabletRail = isTablet && activeScreen !== 'org_list';

  const handleNavAndClose = (
    screen: ScreenId,
    params?: { orgId?: string; moduleId?: string; formId?: string; recordId?: string; hookId?: string; scriptId?: string },
  ) => {
    navigate(screen, params);
    setMobileNavOpen(false);
    setTabletDrawerOpen(false);
  };

  const renderSidebarTree = (collapsed: boolean) => (
    <>
      {/* Primary Org Navigation */}
      <div className="p-2 space-y-0.5">
        {!collapsed && (
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </div>
        )}
        <SidebarNavBtn
          collapsed={collapsed}
          active={activeScreen === 'org_overview'}
          icon={<LayoutDashboard className="w-4 h-4" />}
          label="Overview"
          badge="S2"
          onClick={() => handleNavAndClose('org_overview')}
        />
        <SidebarNavBtn
          collapsed={collapsed}
          active={activeScreen === 'org_acl'}
          icon={<Shield className="w-4 h-4" />}
          label="ACL & Agents"
          badge="S3"
          onClick={() => handleNavAndClose('org_acl')}
        />
        <SidebarNavBtn
          collapsed={collapsed}
          active={activeScreen === 'org_scripts' || activeScreen === 'org_script_editor'}
          icon={<Terminal className="w-4 h-4" />}
          label="Org Scripts & UI"
          badge={hitlPendingScripts.length > 0 ? `${hitlPendingScripts.length} HITL` : 'S12'}
          badgeTone={hitlPendingScripts.length > 0 ? 'violet' : 'slate'}
          onClick={() => handleNavAndClose('org_scripts')}
        />
      </div>

      {/* Dynamic Modules & Forms Tree */}
      <div className="px-2 py-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1 flex-1 overflow-y-auto">
        {!collapsed && (
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Modules &amp; Forms
          </div>
        )}

        {activeOrg.modules.map((mod) => {
          const modForms = activeOrg.forms.filter((f) => f.moduleId === mod.id);
          const expanded = isModuleExpanded(mod.id);
          const isModActive = activeScreen === 'module' && activeModule?.id === mod.id;

          return (
            <div key={mod.id} className="space-y-0.5">
              <div className="flex items-center">
                <button
                  onClick={() => handleNavAndClose('module', { moduleId: mod.id })}
                  className={`flex-1 flex items-center gap-2 px-2 py-2 sm:py-1.5 rounded-md text-xs font-medium transition-colors ${
                    isModActive
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                  title={mod.name}
                >
                  <ModuleIcon icon={mod.icon} className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate flex-1 text-left">{mod.name}</span>}
                </button>
                {!collapsed && modForms.length > 0 && (
                  <button
                    onClick={() => setExpandedModules((prev) => ({ ...prev, [mod.id]: !expanded }))}
                    className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              {!collapsed && expanded && (
                <div className="pl-5 space-y-0.5">
                  {modForms.map((form) => {
                    const formActive =
                      activeForm?.id === form.id &&
                      [
                        'form_dashboard',
                        'status_graph',
                        'edit_form',
                        'form_hooks',
                        'form_hook_editor',
                        'record',
                      ].includes(activeScreen);
                    const recCount = activeOrg.records.filter((r) => r.formId === form.id).length;

                    return (
                      <div key={form.id}>
                        <button
                          onClick={() => handleNavAndClose('form_dashboard', { formId: form.id })}
                          className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md text-xs transition-colors ${
                            formActive
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <span className="truncate">{form.name}</span>
                          <span className="text-[10px] font-mono text-slate-400 tabular-nums">{recCount}</span>
                        </button>

                        {formActive && (
                          <div className="ml-2 pl-2 border-l border-slate-200 dark:border-slate-700 my-1 space-y-0.5">
                            <FormSubLink
                              active={activeScreen === 'form_dashboard'}
                              label="Records"
                              tag="S5"
                              icon={<FileSpreadsheet className="w-3 h-3" />}
                              onClick={() => handleNavAndClose('form_dashboard', { formId: form.id })}
                            />
                            <FormSubLink
                              active={activeScreen === 'status_graph'}
                              label="Status Graph"
                              tag="S6"
                              icon={<GitGraph className="w-3 h-3" />}
                              onClick={() => handleNavAndClose('status_graph', { formId: form.id })}
                            />
                            <FormSubLink
                              active={activeScreen === 'edit_form'}
                              label="Schema Builder"
                              tag="S7"
                              icon={<Layers className="w-3 h-3" />}
                              onClick={() => handleNavAndClose('edit_form', { formId: form.id })}
                            />
                            <FormSubLink
                              active={activeScreen === 'form_hooks' || activeScreen === 'form_hook_editor'}
                              label="Form Hooks"
                              tag="S8"
                              icon={<Webhook className="w-3 h-3" />}
                              onClick={() => handleNavAndClose('form_hooks', { formId: form.id })}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer quick status */}
      {!collapsed && (
        <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-1.5 shrink-0">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-500">SQLite Local DB</span>
            <span className="font-mono font-medium tabular-nums">{activeOrg.sqliteSizeMb} MB</span>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-500">Schema Epoch</span>
            <span className="font-mono font-medium tabular-nums">v{activeOrg.schemaEpoch}</span>
          </div>
          <button
            onClick={() => handleNavAndClose('org_list')}
            className="w-full mt-1 flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
          >
            <Building2 className="w-3 h-3" />
            All Organizations (S1)
          </button>
        </div>
      )}
    </>
  );

  return (
    <div className="min-h-dvh w-full bg-slate-200/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Outer Frame Switcher Bar when Desktop user previews Tablet or Mobile */}
      {isSimulatedFrame && (
        <div className="bg-slate-900 text-slate-200 px-4 py-1.5 text-xs flex items-center justify-between gap-2 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2 font-mono truncate">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <span className="truncate">
              Kosh Responsive Preview ·{' '}
              {viewportMode === 'mobile'
                ? 'Mobile Edge (390×844 · Capacitor)'
                : 'Tablet Ops (1024px · iPad / Rugged Dock)'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setViewportMode('mobile')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                viewportMode === 'mobile' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Mobile 390px
            </button>
            <button
              onClick={() => setViewportMode('tablet')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                viewportMode === 'tablet' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Tablet 1024px
            </button>
            <button
              onClick={() => setViewportMode('desktop')}
              className="px-2.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-medium"
            >
              Desktop 1440px
            </button>
          </div>
        </div>
      )}

      {/* Main App Viewport Frame */}
      <div className={`flex flex-col bg-[#F8FAFC] dark:bg-[#09090B] ${frameClass}`} data-viewport={effectiveViewport}>
        {/* 48px Global Top Utility Bar */}
        <header className="h-12 shrink-0 bg-white dark:bg-[#111114] border-b border-slate-200 dark:border-slate-800 px-2 sm:px-3 flex items-center justify-between gap-1.5 relative z-30">
          {/* Left: Menu/Sidebar toggle + Brand + Org Switcher + Breadcrumbs */}
          <div className="flex items-center gap-1.5 min-w-0">
            {isMobile ? (
              <button
                onClick={() => setMobileNavOpen(true)}
                className="p-2 -ml-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                title="Open navigation drawer"
                aria-label="Open navigation drawer"
              >
                <Menu className="w-4 h-4" />
              </button>
            ) : isTablet ? (
              activeScreen !== 'org_list' && (
                <button
                  onClick={() => setTabletDrawerOpen((v) => !v)}
                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  title="Expand navigation drawer"
                >
                  <Menu className="w-4 h-4" />
                </button>
              )
            ) : (
              showDesktopSidebar && (
                <button
                  onClick={toggleSidebar}
                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  title="Toggle sidebar"
                >
                  <Menu className="w-4 h-4" />
                </button>
              )
            )}

            <button
              onClick={() => handleNavAndClose('org_list')}
              className="flex items-center gap-1.5 px-1 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              title="Screen 1: Organizations Launcher"
            >
              <div className="w-6 h-6 rounded-md bg-blue-600 flex items-center justify-center text-white font-mono font-bold text-xs shadow-sm">
                K
              </div>
              {!isMobile && (
                <span className="font-semibold text-sm tracking-tight text-slate-900 dark:text-white">
                  Kosh
                </span>
              )}
            </button>

            {!isMobile && <span className="text-slate-300 dark:text-slate-700">/</span>}

            {/* Org Switcher Dropdown */}
            <div className="relative shrink-0">
              <button
                onClick={() => {
                  setOrgMenuOpen((v) => !v);
                  setSyncMenuOpen(false);
                }}
                className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium ${
                  isMobile ? 'max-w-[96px]' : isTablet ? 'max-w-[190px]' : 'max-w-[240px]'
                }`}
              >
                <span className="truncate">{activeOrg.name}</span>
                {!isMobile && <RoleBadge role={activeOrg.deviceRole} />}
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {orgMenuOpen && (
                <div
                  className={`absolute left-0 mt-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 z-50 ${
                    isMobile ? 'w-[calc(100vw-2rem)] max-w-[330px]' : 'w-80'
                  }`}
                >
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Local Sovereign Organizations ({orgs.length})
                  </div>
                  {orgs.map((o) => (
                    <button
                      key={o.id}
                      onClick={() => {
                        selectOrg(o.id, true);
                        setOrgMenuOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 ${
                        o.id === activeOrg.id ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {o.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {o.shortId} · {o.sqliteSizeMb} MB · Epoch {o.schemaEpoch}
                        </div>
                      </div>
                      <RoleBadge role={o.deviceRole} />
                    </button>
                  ))}
                  <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1 px-2">
                    <button
                      onClick={() => {
                        handleNavAndClose('org_list');
                        setOrgMenuOpen(false);
                      }}
                      className="w-full px-2 py-1.5 text-left text-xs text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-md font-medium"
                    >
                      View All Organizations &amp; Create New →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Dynamic Breadcrumbs (Desktop & Tablet) */}
            {!isMobile && activeScreen !== 'org_list' && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500 min-w-0 overflow-hidden">
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                  S{SCREEN_TITLES[activeScreen].num}
                </span>
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                  {SCREEN_TITLES[activeScreen].title}
                </span>
                {!isTablet &&
                  (activeScreen === 'form_dashboard' ||
                    activeScreen === 'status_graph' ||
                    activeScreen === 'edit_form' ||
                    activeScreen === 'form_hooks' ||
                    activeScreen === 'form_hook_editor' ||
                    activeScreen === 'record') &&
                  activeForm && (
                    <>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono text-slate-600 dark:text-slate-300 truncate">
                        {activeForm.technicalId}
                      </span>
                    </>
                  )}
                {!isTablet && activeScreen === 'record' && activeRecord && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono text-blue-600 dark:text-blue-400">{activeRecord.id}</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Command Palette Trigger */}
            {!isMobile && (
              <button
                onClick={() => setCommandPaletteOpen(true)}
                className="inline-flex items-center gap-1.5 px-2 py-1 text-xs text-slate-500 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md hover:border-slate-300 dark:hover:border-slate-700"
                title="Quick Command Palette (Cmd+K)"
              >
                <Search className="w-3.5 h-3.5" />
                {!isTablet && <span>Jump...</span>}
                {!isTablet && (
                  <kbd className="font-mono text-[10px] px-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    ⌘K
                  </kbd>
                )}
              </button>
            )}

            {/* Transport & Sync Popover */}
            <div className="relative">
              <button
                onClick={() => {
                  setSyncMenuOpen((v) => !v);
                  setOrgMenuOpen(false);
                }}
                title="Privacy-Ordered Transport Hierarchy & Sync Op-Log"
              >
                <TransportPill
                  mode={activeOrg.activeTransport}
                  pendingCount={activeOrg.pendingOpsCount}
                  compact={isMobile || isTablet}
                />
              </button>

              {syncMenuOpen && (
                <div
                  className={`absolute right-0 mt-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3 z-50 space-y-3 ${
                    isMobile ? 'w-[calc(100vw-2rem)] max-w-[340px]' : 'w-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Privacy-Ordered Transports
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{activeOrg.lastSyncLabel}</div>
                    </div>
                    <button
                      onClick={() => {
                        syncAllPendingOps();
                        setSyncMenuOpen(false);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Sync Now
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {activeOrg.transports.map((t) => {
                      const selected = activeOrg.activeTransport === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={() => setTransportMode(t.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg border text-xs transition-colors ${
                            selected
                              ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {t.label}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                              {t.latencyMs}ms
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">{t.protocol}</div>
                        </button>
                      );
                    })}

                    <button
                      onClick={() => setTransportMode('offline' as TransportModeId)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg border text-xs flex items-center justify-between ${
                        activeOrg.activeTransport === 'offline'
                          ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                        <CloudOff className="w-3.5 h-3.5" />
                        Simulate Offline Mode
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">0 B/s</span>
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Auth TTL Simulation</span>
                    <button
                      onClick={() => setSimulateTtlLow(!simulateTtlLow)}
                      className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                        simulateTtlLow
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {simulateTtlLow ? 'TTL 11% (Active)' : 'Test <15% TTL'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Git Branch & SHA Pill (Desktop & Tablet) */}
            {!isMobile && (
              <button
                onClick={() => setGitDrawerOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                title="Open Embedded Git History & Instant Offline Rollback"
              >
                <GitBranch className="w-3.5 h-3.5 text-slate-400" />
                {!isTablet && <span>{activeOrg.gitBranch}</span>}
                {!isTablet && <span className="text-slate-400">·</span>}
                <span className="text-blue-600 dark:text-blue-400">{activeOrg.gitHeadSha}</span>
              </button>
            )}

            {/* HITL Agent Notification Bell */}
            <button
              onClick={() => {
                const target = hitlPendingScripts[0] ?? activeOrg.orgScripts[0];
                if (target) {
                  handleNavAndClose('org_script_editor', { scriptId: target.id });
                } else {
                  handleNavAndClose('org_scripts');
                }
              }}
              className="relative p-1.5 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title={
                hitlPendingScripts.length > 0
                  ? `${hitlPendingScripts.length} Silicon Employee draft(s) awaiting HITL review`
                  : 'Agent Activity & HITL Reviews'
              }
            >
              <Bell className="w-3.5 h-3.5" />
              {hitlPendingScripts.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-violet-600 text-white text-[9px] font-mono font-bold flex items-center justify-center">
                  {hitlPendingScripts.length}
                </span>
              )}
            </button>

            {/* In-Place Live "Edit View" Button (Desktop & Tablet) */}
            {!isMobile && (
              <button
                onClick={() => setLiveEditOpen(!liveEditOpen)}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border transition-colors ${
                  liveEditOpen
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-violet-400'
                }`}
                title="Open In-Place Live SES UI Editor for the current screen"
              >
                <Code2 className="w-3.5 h-3.5" />
                {!isTablet && <span className="hidden xl:inline">Edit View</span>}
              </button>
            )}

            {/* Viewport Switcher (visible on Desktop window) */}
            {typeof window !== 'undefined' && window.innerWidth >= 1180 && !isMobile && (
              <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-0.5">
                <button
                  onClick={() => setViewportMode('desktop')}
                  className={`p-1 rounded ${viewportMode === 'desktop' ? 'bg-white dark:bg-slate-800 shadow-xs text-blue-600' : 'text-slate-400'}`}
                  title="Desktop 1440px"
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewportMode('tablet')}
                  className={`p-1 rounded ${viewportMode === 'tablet' ? 'bg-white dark:bg-slate-800 shadow-xs text-blue-600' : 'text-slate-400'}`}
                  title="Tablet 1024px"
                >
                  <Tablet className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewportMode('mobile')}
                  className="p-1 rounded text-slate-400 hover:text-blue-600"
                  title="Mobile 390px (Capacitor Edge)"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Theme Toggle */}
            <button
              onClick={toggleDarkMode}
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* User Avatar + Auth TTL Ring */}
            <button
              onClick={() => handleNavAndClose('org_acl')}
              className="flex items-center gap-1.5 pl-0.5 pr-1 sm:pr-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              title={`Aarav Mehta · Auth TTL: ${effectiveTtlLabel}`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white ring-2 ${
                  effectiveTtlPct < 15
                    ? 'bg-rose-600 ring-rose-400 animate-pulse'
                    : 'bg-slate-800 dark:bg-blue-600 ring-emerald-500/70'
                }`}
              >
                AM
              </div>
              {!isMobile && !isTablet && (
                <span className="hidden xl:inline text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                  {effectiveTtlPct}%
                </span>
              )}
            </button>
          </div>
        </header>

        {/* System Status Banners (Responsive stacking on Mobile) */}
        {activeOrg.activeTransport === 'offline' && (
          <div className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-800/80 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <CloudOff className="w-3.5 h-3.5 shrink-0" />
              <span className="leading-snug">
                <strong>Offline Mode:</strong> Local SQLite writes continue ({activeOrg.pendingOpsCount} ops queued).
              </span>
            </div>
            <button
              onClick={() => setTransportMode('mode1_p2p')}
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium shrink-0"
            >
              Reconnect P2P
            </button>
          </div>
        )}

        {effectiveTtlPct < 15 && (
          <div className="bg-rose-600 text-white px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="leading-snug">
                <strong>Fail-Closed Auth TTL ({effectiveTtlLabel}):</strong> Renew cert via P2P/LAN.
              </span>
            </div>
            <button
              onClick={() => setSimulateTtlLow(false)}
              className="px-2.5 py-1 rounded bg-white text-rose-700 font-semibold text-[11px] shrink-0"
            >
              Renew Lease
            </button>
          </div>
        )}

        {/* Body: Sidebar / Tablet Rail + Main Workspace + Live Editor */}
        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          {/* Desktop Persistent Sidebar */}
          {showDesktopSidebar && (
            <aside
              className={`${
                sidebarCollapsed ? 'w-14' : 'w-60'
              } shrink-0 bg-white dark:bg-[#111114] border-r border-slate-200 dark:border-slate-800 flex flex-col transition-all duration-150 overflow-y-auto`}
            >
              {renderSidebarTree(sidebarCollapsed)}
            </aside>
          )}

          {/* Tablet Compact Icon Rail */}
          {showTabletRail && (
            <aside className="w-14 shrink-0 bg-white dark:bg-[#111114] border-r border-slate-200 dark:border-slate-800 flex flex-col overflow-y-auto">
              {renderSidebarTree(true)}
            </aside>
          )}

          {/* Slide-Over Navigation Drawer (for Mobile & Tablet Expanded Menu) */}
          {(mobileNavOpen || tabletDrawerOpen) && (
            <div
              className="absolute inset-0 z-40 flex bg-slate-950/50 backdrop-blur-[1px]"
              onClick={() => {
                setMobileNavOpen(false);
                setTabletDrawerOpen(false);
              }}
            >
              <aside
                onClick={(e) => e.stopPropagation()}
                className="w-72 max-w-[85%] h-full bg-white dark:bg-[#111114] border-r border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
              >
                <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-md bg-blue-600 flex items-center justify-center text-white font-mono font-bold text-xs shrink-0">
                      K
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{activeOrg.name}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {activeOrg.gitBranch} · {activeOrg.gitHeadSha}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setMobileNavOpen(false);
                      setTabletDrawerOpen(false);
                    }}
                    className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Quick Mobile Tools Strip */}
                {isMobile && (
                  <div className="p-2.5 grid grid-cols-3 gap-1.5 border-b border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => {
                        setMobileNavOpen(false);
                        setCommandPaletteOpen(true);
                      }}
                      className="flex flex-col items-center gap-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-medium"
                    >
                      <Search className="w-3.5 h-3.5 text-blue-600" />
                      Jump
                    </button>
                    <button
                      onClick={() => {
                        setMobileNavOpen(false);
                        setGitDrawerOpen(true);
                      }}
                      className="flex flex-col items-center gap-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-medium"
                    >
                      <GitBranch className="w-3.5 h-3.5 text-emerald-600" />
                      Git Log
                    </button>
                    <button
                      onClick={() => {
                        setMobileNavOpen(false);
                        setLiveEditOpen(true);
                      }}
                      className="flex flex-col items-center gap-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-medium"
                    >
                      <Code2 className="w-3.5 h-3.5 text-violet-600" />
                      Edit UI
                    </button>
                  </div>
                )}

                {renderSidebarTree(false)}
              </aside>
            </div>
          )}

          {/* Primary Screen Content */}
          <main className="flex-1 min-w-0 overflow-y-auto relative">{children}</main>

          {/* Global In-Place Live UI Editor (Side-by-side on Desktop, Slide-over on Tablet/Mobile) */}
          <InPlaceLiveEditor />
        </div>

        {/* Mobile Bottom Tab Bar (56px touch-friendly Capacitor Edge Navigation) */}
        {isMobile && (
          <nav className="h-14 shrink-0 bg-white dark:bg-[#111114] border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 text-[10px] font-medium z-20">
            <button
              onClick={() => handleNavAndClose('form_dashboard')}
              className={`flex flex-col items-center justify-center gap-0.5 ${
                activeScreen === 'form_dashboard' || activeScreen === 'record'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Records</span>
            </button>
            <button
              onClick={() => handleNavAndClose('module')}
              className={`flex flex-col items-center justify-center gap-0.5 ${
                activeScreen === 'module' || activeScreen === 'edit_form' || activeScreen === 'status_graph'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Modules</span>
            </button>
            <button
              onClick={() => handleNavAndClose('org_overview')}
              className={`flex flex-col items-center justify-center gap-0.5 ${
                activeScreen === 'org_overview' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'
              }`}
            >
              <Wifi className="w-4 h-4" />
              <span>Overview</span>
            </button>
            <button
              onClick={() => handleNavAndClose('org_scripts')}
              className={`flex flex-col items-center justify-center gap-0.5 relative ${
                activeScreen === 'org_scripts' || activeScreen === 'org_script_editor'
                  ? 'text-violet-600 dark:text-violet-400'
                  : 'text-slate-500'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Studio</span>
              {hitlPendingScripts.length > 0 && (
                <span className="absolute top-1.5 right-3.5 w-2 h-2 rounded-full bg-violet-600" />
              )}
            </button>
            <button
              onClick={() => setMobileNavOpen(true)}
              className={`flex flex-col items-center justify-center gap-0.5 ${
                mobileNavOpen ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'
              }`}
            >
              <Menu className="w-4 h-4" />
              <span>Menu</span>
            </button>
          </nav>
        )}
          {/* Global Overlays contained inside device viewport */}
          <CommandPalette />
          <GitRollbackDrawer />
          <QrEnrollModal />

          {/* Toast Notification */}
          {toast && (
            <div className="fixed bottom-16 sm:bottom-4 right-3 left-3 sm:left-auto sm:right-4 z-50 sm:max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-3 flex items-start gap-2.5">
              {toast.tone === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />}
              {toast.tone === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />}
              {toast.tone === 'error' && <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />}
              {toast.tone === 'info' && <Sparkles className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{toast.title}</div>
                {toast.detail && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                    {toast.detail}
                  </div>
                )}
              </div>
              <button
                onClick={clearToast}
                className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
      </div>
    </div>
  );
};

const SidebarNavBtn: React.FC<{
  collapsed: boolean;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: string;
  badgeTone?: 'slate' | 'violet';
  onClick: () => void;
}> = ({ collapsed, active, icon, label, badge, badgeTone = 'slate', onClick }) => (
  <button
    onClick={onClick}
    title={label}
    className={`w-full flex items-center ${collapsed ? 'justify-center' : 'gap-2'} px-2 py-2 sm:py-1.5 rounded-md text-xs font-medium transition-colors ${
      active
        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
    }`}
  >
    <span className="shrink-0">{icon}</span>
    {!collapsed && <span className="flex-1 text-left truncate">{label}</span>}
    {!collapsed && badge && (
      <span
        className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
          badgeTone === 'violet'
            ? 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300 font-semibold'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
        }`}
      >
        {badge}
      </span>
    )}
  </button>
);

const FormSubLink: React.FC<{
  active: boolean;
  label: string;
  tag: string;
  icon: React.ReactNode;
  onClick: () => void;
}> = ({ active, label, tag, icon, onClick }) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center justify-between px-2 py-1.5 sm:py-1 rounded text-[11px] transition-colors ${
      active
        ? 'bg-blue-600 text-white font-medium'
        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
    }`}
  >
    <span className="inline-flex items-center gap-1.5 truncate">
      {icon}
      <span>{label}</span>
    </span>
    <span className={`font-mono text-[9px] ${active ? 'text-blue-100' : 'text-slate-400'}`}>{tag}</span>
  </button>
);
