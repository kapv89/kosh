import React, { createContext, useContext, useState, useMemo, useCallback, useEffect } from 'react';
import {
  ActorType,
  FormDefinition,
  FormField,
  FormHook,
  GitCommit,
  HookEvent,
  ModuleDefinition,
  NodeRole,
  Organization,
  OrgScript,
  Principal,
  RecordItem,
  ScreenId,
  StatusNode,
  StatusTransition,
  TransportModeId,
  ViewportMode,
} from '../types/kosh';
import { INITIAL_ORGS } from '../data/seedData';
import { formatNowIst, generateShortSha } from '../utils/textproto';
import {
  describeLocalityTransition,
  getAvailableTransitions,
  resolveRecordStatus,
} from '../utils/statusGraph';

export interface ToastNotice {
  id: number;
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}

interface KoshContextValue {
  orgs: Organization[];
  activeOrg: Organization;
  activeScreen: ScreenId;
  activeModule: ModuleDefinition | undefined;
  activeForm: FormDefinition | undefined;
  activeRecord: RecordItem | undefined;
  activeHook: FormHook | undefined;
  activeScript: OrgScript | undefined;
  statusChangeRecordId: string | null;
  statusChangeTargetStatus: string | null;
  statusChangeTargetDepth: number | null;

  // UI chrome state
  darkMode: boolean;
  viewportMode: ViewportMode;
  effectiveViewport: ViewportMode;
  isMobile: boolean;
  isTablet: boolean;
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  liveEditOpen: boolean;
  commandPaletteOpen: boolean;
  gitDrawerOpen: boolean;
  qrEnrollMode: 'scan' | 'generate' | null;
  simulateTtlLow: boolean;
  toast: ToastNotice | null;

  // Navigation
  navigate: (screen: ScreenId, params?: {
    orgId?: string;
    moduleId?: string;
    formId?: string;
    recordId?: string;
    hookId?: string;
    scriptId?: string;
  }) => void;
  selectOrg: (orgId: string, goToOverview?: boolean) => void;
  openStatusChange: (recordId: string, targetStatus?: string, targetDepth?: number) => void;
  closeStatusChange: () => void;

  // Chrome controls
  toggleDarkMode: () => void;
  setViewportMode: (mode: ViewportMode) => void;
  toggleSidebar: () => void;
  setMobileNavOpen: (open: boolean) => void;
  setLiveEditOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setGitDrawerOpen: (open: boolean) => void;
  setQrEnrollMode: (mode: 'scan' | 'generate' | null) => void;
  setSimulateTtlLow: (low: boolean) => void;
  notify: (tone: ToastNotice['tone'], title: string, detail?: string) => void;
  clearToast: () => void;

  // Domain actions
  createOrganization: (payload: {
    name: string;
    subtitle: string;
    deviceRole: NodeRole;
    aiPrompt?: string;
  }) => void;
  enrollDeviceViaQr: (deviceName: string, role: NodeRole) => void;
  createModule: (name: string, description: string, icon: ModuleDefinition['icon']) => void;
  createForm: (moduleId: string, name: string, technicalId: string, description: string) => void;

  setTransportMode: (mode: TransportModeId) => void;
  toggleTransportEnabled: (mode: TransportModeId) => void;
  syncAllPendingOps: () => void;

  // Unified Status-State Record Actions (physical movement happens strictly via Status transitions)
  saveRecordFieldValues: (recordId: string, values: Record<string, string | number | boolean>) => void;
  createRecordDraft: (formId: string, initialValues: Record<string, string | number | boolean>, title: string) => RecordItem;
  transitionRecordStatus: (
    recordId: string,
    depth: number,
    targetStatus: string,
    extraValues: Record<string, string | number | boolean>,
    simulateHookFail?: boolean,
    attachedFormSubmission?: {
      title?: string;
      values: Record<string, string | number | boolean>;
    },
  ) => { ok: boolean; error?: string; createdCompanionId?: string };
  salvageQuarantinedItem: (quarantineId: string) => void;

  // Schema & Graph & Hooks
  commitFormSchema: (formId: string, newFields: FormField[], commitMessage: string) => void;
  commitStatusGraph: (
    formId: string,
    statuses: StatusNode[],
    transitions: StatusTransition[],
    commitMessage: string,
  ) => void;
  toggleHookActive: (hookId: string) => void;
  commitHookCode: (hookId: string, code: string, commitMessage: string) => void;
  createHook: (formId: string, name: string, event: HookEvent, runtime: 'boa_ts' | 'wasmtime_rust') => FormHook;

  // ACL & Silicon Employees
  updatePrincipal: (principalId: string, patch: Partial<Principal>) => void;
  revokeDevice: (deviceId: string) => void;

  // Org Scripts & HITL Studio
  runOrgScriptNow: (scriptId: string) => void;
  commitOrgScriptCode: (scriptId: string, code: string, commitMessage: string) => void;
  steerHitlAgent: (scriptId: string, humanPrompt: string) => void;
  approveAndMergeHitl: (scriptId: string) => void;
  rejectHitlBranch: (scriptId: string) => void;

  // Git Rollback
  rollbackToCommit: (sha: string) => void;
}

const KoshContext = createContext<KoshContextValue | null>(null);

export const KoshProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [orgs, setOrgs] = useState<Organization[]>(INITIAL_ORGS);
  const [activeOrgId, setActiveOrgId] = useState<string>(INITIAL_ORGS[0].id);
  const [activeScreen, setActiveScreen] = useState<ScreenId>('org_list');
  const [activeModuleId, setActiveModuleId] = useState<string>(INITIAL_ORGS[0].modules[0]?.id ?? '');
  const [activeFormId, setActiveFormId] = useState<string>(INITIAL_ORGS[0].forms[0]?.id ?? '');
  const [activeRecordId, setActiveRecordId] = useState<string>(INITIAL_ORGS[0].records[0]?.id ?? '');
  const [activeHookId, setActiveHookId] = useState<string>(INITIAL_ORGS[0].hooks[0]?.id ?? '');
  const [activeScriptId, setActiveScriptId] = useState<string>(INITIAL_ORGS[0].orgScripts[0]?.id ?? '');
  const [statusChangeRecordId, setStatusChangeRecordId] = useState<string | null>(null);
  const [statusChangeTargetStatus, setStatusChangeTargetStatus] = useState<string | null>(null);
  const [statusChangeTargetDepth, setStatusChangeTargetDepth] = useState<number | null>(null);

  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [viewportMode, setViewportMode] = useState<ViewportMode>('desktop');
  const [windowViewport, setWindowViewport] = useState<ViewportMode>(() => {
    if (typeof window === 'undefined') return 'desktop';
    if (window.innerWidth < 768) return 'mobile';
    if (window.innerWidth < 1180) return 'tablet';
    return 'desktop';
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [liveEditOpen, setLiveEditOpen] = useState<boolean>(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [gitDrawerOpen, setGitDrawerOpen] = useState<boolean>(false);
  const [qrEnrollMode, setQrEnrollMode] = useState<'scan' | 'generate' | null>(null);
  const [simulateTtlLow, setSimulateTtlLow] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 768) setWindowViewport('mobile');
      else if (window.innerWidth < 1180) setWindowViewport('tablet');
      else setWindowViewport('desktop');
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const effectiveViewport: ViewportMode = useMemo(() => {
    const rank: Record<ViewportMode, number> = { mobile: 0, tablet: 1, desktop: 2 };
    return rank[windowViewport] < rank[viewportMode] ? windowViewport : viewportMode;
  }, [windowViewport, viewportMode]);

  const isMobile = effectiveViewport === 'mobile';
  const isTablet = effectiveViewport === 'tablet';

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
        setStatusChangeRecordId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const notify = useCallback((tone: ToastNotice['tone'], title: string, detail?: string) => {
    const id = Date.now();
    setToast({ id, tone, title, detail });
    window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 4200);
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  const activeOrg = useMemo(
    () => orgs.find((o) => o.id === activeOrgId) ?? orgs[0],
    [orgs, activeOrgId],
  );

  const activeModule = useMemo(
    () => activeOrg.modules.find((m) => m.id === activeModuleId) ?? activeOrg.modules[0],
    [activeOrg, activeModuleId],
  );

  const activeForm = useMemo(
    () => activeOrg.forms.find((f) => f.id === activeFormId) ?? activeOrg.forms[0],
    [activeOrg, activeFormId],
  );

  const activeRecord = useMemo(
    () => activeOrg.records.find((r) => r.id === activeRecordId) ?? activeOrg.records[0],
    [activeOrg, activeRecordId],
  );

  const activeHook = useMemo(
    () => activeOrg.hooks.find((h) => h.id === activeHookId) ?? activeOrg.hooks[0],
    [activeOrg, activeHookId],
  );

  const activeScript = useMemo(
    () => activeOrg.orgScripts.find((s) => s.id === activeScriptId) ?? activeOrg.orgScripts[0],
    [activeOrg, activeScriptId],
  );

  const updateActiveOrg = useCallback(
    (updater: (org: Organization) => Organization) => {
      setOrgs((prev) => prev.map((o) => (o.id === activeOrgId ? updater(o) : o)));
    },
    [activeOrgId],
  );

  const selectOrg = useCallback(
    (orgId: string, goToOverview = true) => {
      const target = orgs.find((o) => o.id === orgId);
      if (!target) return;
      setActiveOrgId(target.id);
      setActiveModuleId(target.modules[0]?.id ?? '');
      setActiveFormId(target.forms[0]?.id ?? '');
      setActiveRecordId(target.records[0]?.id ?? '');
      setActiveHookId(target.hooks[0]?.id ?? '');
      setActiveScriptId(target.orgScripts[0]?.id ?? '');
      setStatusChangeRecordId(null);
      if (goToOverview) {
        setActiveScreen('org_overview');
      }
    },
    [orgs],
  );

  const navigate = useCallback(
    (
      screen: ScreenId,
      params?: {
        orgId?: string;
        moduleId?: string;
        formId?: string;
        recordId?: string;
        hookId?: string;
        scriptId?: string;
      },
    ) => {
      if (params?.orgId && params.orgId !== activeOrgId) {
        const target = orgs.find((o) => o.id === params.orgId);
        if (target) {
          setActiveOrgId(target.id);
          setActiveModuleId(params.moduleId ?? target.modules[0]?.id ?? '');
          setActiveFormId(params.formId ?? target.forms[0]?.id ?? '');
          setActiveRecordId(params.recordId ?? target.records[0]?.id ?? '');
          setActiveHookId(params.hookId ?? target.hooks[0]?.id ?? '');
          setActiveScriptId(params.scriptId ?? target.orgScripts[0]?.id ?? '');
        }
      } else {
        if (params?.moduleId) setActiveModuleId(params.moduleId);
        if (params?.formId) {
          setActiveFormId(params.formId);
          const f = activeOrg.forms.find((x) => x.id === params.formId);
          if (f) setActiveModuleId(f.moduleId);
        }
        if (params?.recordId) {
          setActiveRecordId(params.recordId);
          const r = activeOrg.records.find((x) => x.id === params.recordId);
          if (r) {
            setActiveFormId(r.formId);
            const f = activeOrg.forms.find((x) => x.id === r.formId);
            if (f) setActiveModuleId(f.moduleId);
          }
        }
        if (params?.hookId) setActiveHookId(params.hookId);
        if (params?.scriptId) setActiveScriptId(params.scriptId);
      }
      if (screen === 'status_change') {
        setStatusChangeRecordId(params?.recordId ?? activeRecord?.id ?? null);
        return;
      }
      setActiveScreen(screen);
    },
    [activeOrg, activeOrgId, activeRecord, orgs],
  );

  const openStatusChange = useCallback((recordId: string, targetStatus?: string, targetDepth?: number) => {
    setStatusChangeRecordId(recordId);
    setStatusChangeTargetStatus(targetStatus ?? null);
    setStatusChangeTargetDepth(targetDepth ?? null);
  }, []);

  const closeStatusChange = useCallback(() => {
    setStatusChangeRecordId(null);
    setStatusChangeTargetStatus(null);
    setStatusChangeTargetDepth(null);
  }, []);

  const createOrganization = useCallback(
    (payload: { name: string; subtitle: string; deviceRole: NodeRole; aiPrompt?: string }) => {
      const slug = payload.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 12);
      const id = `org_${slug || 'new'}_${Math.floor(10 + Math.random() * 89)}`;
      const sha = generateShortSha();
      const formId = `form_${slug}_primary`;
      const modId = `mod_${slug}_core`;
      const isAi = Boolean(payload.aiPrompt?.trim());

      const newOrg: Organization = {
        id,
        shortId: id,
        name: payload.name,
        subtitle: payload.subtitle || (isAi ? `AI-Scaffolded: ${payload.aiPrompt?.slice(0, 56)}` : 'Sovereign Local-First Node'),
        deviceRole: payload.deviceRole,
        sqliteSizeMb: 1.4,
        gitCommitCount: isAi ? 3 : 1,
        gitHeadSha: sha,
        gitBranch: 'main',
        schemaEpoch: 1,
        activeTransport: 'mode1_p2p',
        lastSyncLabel: 'Genesis commit signed locally',
        pendingOpsCount: 0,
        authTtlPct: 100,
        authTtlLabel: '7d 00h remaining',
        llmMode: isAi ? 'Anthropic Claude + Local Ollama Fallback' : 'Air-Gapped Local Ollama',
        transports: [
          { id: 'mode1_p2p', priority: 1, label: 'Mode 1 · Local P2P Subnet / Tethering', shortLabel: 'Local P2P', protocol: 'mDNS + Noise_IK', enabled: true, latencyMs: 3 },
          { id: 'mode2_ble', priority: 2, label: 'Mode 2 · Application-Level BLE (Zero-IP)', shortLabel: 'BLE CoC', protocol: 'L2CAP CoC', enabled: true, latencyMs: 34 },
          { id: 'mode3_lan', priority: 3, label: 'Mode 3 · Local Intranet Tunnel Relay', shortLabel: 'Intranet LAN', protocol: 'LAN Multiplexer', enabled: true, latencyMs: 12 },
          { id: 'mode4_cloud', priority: 4, label: 'Mode 4 · Public Cloud Blind Relay', shortLabel: 'Cloud Relay', protocol: 'Noise_IK Blind Relay', enabled: false, latencyMs: 48 },
        ],
        peers: [
          {
            id: `peer_${slug}_1`,
            name: `${payload.name.split(' ')[0]}-Primary-Node (Local)`,
            role: payload.deviceRole,
            transport: 'mode1_p2p',
            latencyMs: 1,
            lastAckSeq: 1,
            status: 'Online',
          },
        ],
        quarantinedItems: [],
        modules: [
          {
            id: modId,
            name: isAi ? 'AI-Scaffolded Operations' : 'Core Operations',
            description: payload.aiPrompt?.trim() || 'Genesis module initialized on local SQLite + embedded Git repository.',
            icon: 'shield',
            formIds: [formId],
          },
        ],
        forms: [
          {
            id: formId,
            moduleId: modId,
            name: isAi ? 'Operations Work Order' : 'Genesis Record',
            technicalId: isAi ? 'Ops_Work_Order' : 'Genesis_Record',
            description: isAi
              ? `Auto-generated from prompt: "${payload.aiPrompt?.trim()}"`
              : 'Initial sovereign schema ready for visual or textproto editing.',
            schemaEpoch: 1,
            fields: [
              { id: 'reference_code', label: 'Reference Code', type: 'text', required: true, unique: true },
              { id: 'title', label: 'Summary Title', type: 'text', required: true },
              { id: 'priority', label: 'Priority', type: 'enum', required: true, enumOptions: ['Standard', 'High', 'Critical'], defaultValue: 'Standard' },
              { id: 'owner_contact', label: 'Assignee Email', type: 'email', required: false },
              { id: 'scheduled_at', label: 'Target Date', type: 'datetime', required: false },
            ],
            statuses: [
              { id: 'Draft', label: 'Local Draft', color: 'slate', state: 'DRAFT', isInitial: true, editableRoles: ['Admin', 'Operator'], hookCount: 0, x: 60, y: 120 },
              { id: 'Open', label: 'Open Queue', color: 'blue', state: 'UPLOADED', editableRoles: ['Admin', 'Operator'], hookCount: 0, x: 320, y: 120 },
              { id: 'In_Progress', label: 'In Progress', color: 'amber', state: 'DOWNLOADED', editableRoles: ['Admin', 'Operator'], hookCount: 0, x: 580, y: 120 },
              { id: 'Completed', label: 'Completed', color: 'emerald', state: 'UPLOADED', isTerminal: true, editableRoles: ['Admin'], hookCount: 0, x: 840, y: 120 },
            ],
            transitions: [
              { id: 'tr_new_0', from: 'Draft', to: 'Open', label: 'Publish to Primary', allowedRoles: ['Admin', 'Operator'], requiredFields: ['title'], hooks: [], allowOffline: false },
              { id: 'tr_new_1', from: 'Open', to: 'In_Progress', label: 'Claim & Start Work', allowedRoles: ['Admin', 'Operator'], requiredFields: ['title'], hooks: [], allowOffline: false },
              { id: 'tr_new_2', from: 'In_Progress', to: 'Completed', label: 'Submit & Complete', allowedRoles: ['Admin', 'Operator'], requiredFields: [], hooks: [], allowOffline: true },
            ],
            fractalPolicy: {
              maxDelegationDepth: 2,
              isBooksOfAccountForm: false,
              maxTtlSeconds: 28800,
              identityTrustMode: 'ORG_ROOT_ONLY',
              piiFieldsDelegable: false,
              requireParentKeyEscrow: true,
              requireUnconditionalAuditRollup: true,
              allowedTransports: ['mode1_p2p', 'mode2_ble', 'mode3_lan'],
            },
          },
        ],
        hooks: [],
        records: [
          {
            id: `REC-2026-0001`,
            formId,
            title: isAi ? 'Initial AI-Scaffolded Pilot Order' : 'Genesis Verification Record',
            statusPath: ['Draft'],
            syncPending: false,
            originDevice: 'This Workstation (Depth 0)',
            updatedAt: formatNowIst(),
            values: {
              reference_code: 'GEN-001',
              title: isAi ? 'Initial AI-Scaffolded Pilot Order' : 'Genesis Verification Record',
              priority: 'High',
              owner_contact: 'ops@sovereign.local',
              scheduled_at: '2026-12-08 10:00',
            },
            auditTrail: [
              {
                id: 'aud_gen_1',
                timestamp: formatNowIst(),
                actorName: 'Aarav Mehta (Admin)',
                actorType: 'human',
                action: 'ORG_GENESIS',
                detail: 'Initialized SQLite engine, Ed25519 root keypair, and embedded .git repository.',
                signatureShort: 'ed25519:a41c..9e0b',
                commitOrOpSeq: sha,
              },
            ],
            pendingOps: [],
          },
        ],
        principals: [
          {
            id: `pr_${slug}_admin`,
            name: 'Aarav Mehta',
            handle: '@aarav.mehta',
            type: 'human',
            role: 'Org Admin',
            status: 'Active',
            devicesCount: 1,
            authTtlPolicy: '7d rolling lease',
            ed25519Pub: 'ed25519:7f9e41b2...d8a1',
          },
        ],
        devices: [
          {
            id: `dev_${slug}_1`,
            deviceName: 'ThinkPad-X1-Primary',
            ownerName: 'Aarav Mehta',
            ownerType: 'human',
            role: payload.deviceRole,
            fingerprint: 'SHA256:9f:4a:2c:81:bb:04',
            transport: 'mode1_p2p',
            ttlRemainingPct: 100,
            ttlLabel: '7d 00h',
            lastSeen: 'Just now',
            leasedCount: 0,
          },
        ],
        orgScripts: [],
        gitHistory: [
          {
            sha,
            branch: 'main',
            message: isAi ? `feat(genesis): AI-scaffolded ${payload.name} workspace` : `chore(genesis): initialize ${payload.name} local node`,
            authorName: 'Aarav Mehta',
            authorType: 'human',
            timestamp: formatNowIst(),
            filesChanged: ['org.toml', `forms/${formId}.textproto`],
            schemaEpoch: 1,
          },
        ],
      };

      setOrgs((prev) => [newOrg, ...prev]);
      setActiveOrgId(newOrg.id);
      setActiveModuleId(modId);
      setActiveFormId(formId);
      setActiveRecordId('REC-2026-0001');
      setActiveScreen('org_overview');
      notify('success', `Organization "${payload.name}" initialized`, `Committed genesis ${sha} to local .git & SQLite.`);
    },
    [notify],
  );

  const enrollDeviceViaQr = useCallback(
    (deviceName: string, role: NodeRole) => {
      const fp = `SHA256:${generateShortSha().slice(0, 2)}:${generateShortSha().slice(0, 2)}:${generateShortSha().slice(0, 2)}:9e:4c`;
      updateActiveOrg((org) => ({
        ...org,
        devices: [
          {
            id: `dev_${Date.now()}`,
            deviceName,
            ownerName: 'Aarav Mehta',
            ownerType: 'human',
            role,
            fingerprint: fp,
            transport: 'mode1_p2p',
            ttlRemainingPct: 100,
            ttlLabel: '7d 00h',
            lastSeen: 'Just enrolled',
            leasedCount: 0,
          },
          ...org.devices,
        ],
        peers: [
          {
            id: `peer_${Date.now()}`,
            name: `${deviceName} (${role})`,
            role,
            transport: 'mode1_p2p',
            latencyMs: 6,
            lastAckSeq: (org.peers[0]?.lastAckSeq ?? 100) + 1,
            status: 'Online',
          },
          ...org.peers,
        ],
      }));
      setQrEnrollMode(null);
      notify('success', `Enrolled ${deviceName} (${role})`, `Noise_IK handshake verified via Out-of-Band QR (${fp}).`);
    },
    [notify, updateActiveOrg],
  );

  const createModule = useCallback(
    (name: string, description: string, icon: ModuleDefinition['icon']) => {
      const id = `mod_${Date.now()}`;
      const sha = generateShortSha();
      updateActiveOrg((org) => ({
        ...org,
        gitCommitCount: org.gitCommitCount + 1,
        gitHeadSha: sha,
        modules: [...org.modules, { id, name, description, icon, formIds: [] }],
        gitHistory: [
          {
            sha,
            branch: org.gitBranch,
            message: `feat(module): add ${name} module`,
            authorName: 'Aarav Mehta',
            authorType: 'human',
            timestamp: formatNowIst(),
            filesChanged: [`modules/${name.toLowerCase().replace(/\s+/g, '_')}.toml`],
            schemaEpoch: org.schemaEpoch,
          },
          ...org.gitHistory,
        ],
      }));
      setActiveModuleId(id);
      notify('success', `Module "${name}" created`, `Git commit ${sha} recorded locally.`);
    },
    [notify, updateActiveOrg],
  );

  const createForm = useCallback(
    (moduleId: string, name: string, technicalId: string, description: string) => {
      const id = `form_${Date.now()}`;
      const sha = generateShortSha();
      const newForm: FormDefinition = {
        id,
        moduleId,
        name,
        technicalId: technicalId.replace(/\s+/g, '_'),
        description,
        schemaEpoch: 1,
        fields: [
          { id: 'code', label: 'Record Code', type: 'text', required: true, unique: true },
          { id: 'title', label: 'Title', type: 'text', required: true },
          { id: 'notes', label: 'Operational Notes', type: 'text', required: false },
        ],
        statuses: [
          { id: 'Drafted', label: 'Drafted', color: 'slate', state: 'DRAFT', isInitial: true, editableRoles: ['Admin', 'Operator'], hookCount: 0, x: 60, y: 120 },
          { id: 'Published', label: 'Published', color: 'blue', state: 'UPLOADED', editableRoles: ['Admin', 'Operator'], hookCount: 0, x: 340, y: 120 },
          { id: 'In_Field', label: 'In Field Lease', color: 'amber', state: 'DOWNLOADED', editableRoles: ['Admin', 'Operator'], hookCount: 0, x: 620, y: 120 },
          { id: 'Verified', label: 'Verified', color: 'emerald', state: 'UPLOADED', isTerminal: true, editableRoles: ['Admin'], hookCount: 0, x: 900, y: 120 },
        ],
        transitions: [
          { id: `tr_${Date.now()}_0`, from: 'Drafted', to: 'Published', label: 'Upload Draft', allowedRoles: ['Admin', 'Operator'], requiredFields: ['title'], hooks: [], allowOffline: false },
          { id: `tr_${Date.now()}_1`, from: 'Published', to: 'In_Field', label: 'Claim Field Lease', allowedRoles: ['Admin', 'Operator'], requiredFields: [], hooks: [], allowOffline: false },
          { id: `tr_${Date.now()}_2`, from: 'In_Field', to: 'Verified', label: 'Submit & Verify', allowedRoles: ['Admin', 'Operator'], requiredFields: [], hooks: [], allowOffline: true },
        ],
        fractalPolicy: {
          maxDelegationDepth: 2,
          isBooksOfAccountForm: false,
          maxTtlSeconds: 28800,
          identityTrustMode: 'ORG_ROOT_ONLY',
          piiFieldsDelegable: false,
          requireParentKeyEscrow: true,
          requireUnconditionalAuditRollup: true,
          allowedTransports: ['mode1_p2p', 'mode2_ble', 'mode3_lan', 'mode4_cloud'],
        },
      };

      updateActiveOrg((org) => ({
        ...org,
        schemaEpoch: org.schemaEpoch + 1,
        gitCommitCount: org.gitCommitCount + 1,
        gitHeadSha: sha,
        forms: [...org.forms, newForm],
        modules: org.modules.map((m) => (m.id === moduleId ? { ...m, formIds: [...m.formIds, id] } : m)),
        gitHistory: [
          {
            sha,
            branch: org.gitBranch,
            message: `feat(schema): create ${technicalId}.textproto`,
            authorName: 'Aarav Mehta',
            authorType: 'human',
            timestamp: formatNowIst(),
            filesChanged: [`forms/${technicalId.toLowerCase()}.textproto`],
            schemaEpoch: org.schemaEpoch + 1,
          },
          ...org.gitHistory,
        ],
      }));
      setActiveFormId(id);
      setActiveScreen('edit_form');
      notify('success', `Form "${name}" created`, `Opened Form Builder on Epoch ${activeOrg.schemaEpoch + 1}.`);
    },
    [activeOrg.schemaEpoch, notify, updateActiveOrg],
  );

  const setTransportMode = useCallback(
    (mode: TransportModeId) => {
      updateActiveOrg((org) => {
        const cfg = org.transports.find((t) => t.id === mode);
        return {
          ...org,
          activeTransport: mode,
          lastSyncLabel:
            mode === 'offline'
              ? 'Offline Mode · Local SQLite writes queued'
              : `Active via ${cfg?.shortLabel ?? mode} (${cfg?.latencyMs ?? 12}ms)`,
        };
      });
      notify(
        mode === 'offline' ? 'warning' : 'info',
        mode === 'offline' ? 'Switched to Air-Gapped Offline Mode' : `Transport switched to ${mode.replace('_', ' ').toUpperCase()}`,
        mode === 'offline'
          ? 'Edits to leased records will queue locally as sync_pending without blocking UI.'
          : 'Privacy-first transport hierarchy updated.',
      );
    },
    [notify, updateActiveOrg],
  );

  const toggleTransportEnabled = useCallback(
    (mode: TransportModeId) => {
      updateActiveOrg((org) => ({
        ...org,
        transports: org.transports.map((t) => (t.id === mode ? { ...t, enabled: !t.enabled } : t)),
      }));
    },
    [updateActiveOrg],
  );

  const syncAllPendingOps = useCallback(() => {
    if (activeOrg.activeTransport === 'offline') {
      notify('warning', 'Cannot flush op-log while Offline', 'Switch to Mode 1 P2P, Mode 2 BLE, Mode 3 LAN, or Mode 4 Relay to sync.');
      return;
    }
    let flushedCount = 0;
    updateActiveOrg((org) => {
      const updatedRecords = org.records.map((r) => {
        if (!r.syncPending) return r;
        flushedCount += Math.max(1, r.pendingOps.length);
        return {
          ...r,
          syncPending: false,
          syncRejected: false,
          syncRejectedTrace: undefined,
          pendingOps: [],
          updatedAt: formatNowIst(),
          auditTrail: [
            {
              id: `aud_${Date.now()}_${r.id}`,
              timestamp: formatNowIst(),
              actorName: 'Kosh Sync Daemon',
              actorType: 'bot' as ActorType,
              action: 'OP_LOG_FLUSHED',
              detail: `Acknowledged ${Math.max(1, r.pendingOps.length)} signed domain op(s) via ${org.activeTransport}.`,
              signatureShort: `ed25519:${generateShortSha().slice(0, 4)}..9c1a`,
              commitOrOpSeq: `op#${9425 + flushedCount}`,
            },
            ...r.auditTrail,
          ],
        };
      });
      return {
        ...org,
        pendingOpsCount: 0,
        lastSyncLabel: `Synced just now via ${org.transports.find((t) => t.id === org.activeTransport)?.shortLabel ?? 'P2P'}`,
        records: updatedRecords,
      };
    });
    notify('success', 'Op-Log Synchronized', `Flushed ${flushedCount || activeOrg.pendingOpsCount} signed domain ops with zero conflicts.`);
  }, [activeOrg, notify, updateActiveOrg]);

  const saveRecordFieldValues = useCallback(
    (recordId: string, values: Record<string, string | number | boolean>) => {
      const isOffline = activeOrg.activeTransport === 'offline';
      updateActiveOrg((org) => ({
        ...org,
        pendingOpsCount: isOffline ? org.pendingOpsCount + 1 : org.pendingOpsCount,
        records: org.records.map((r) => {
          if (r.id !== recordId) return r;
          const form = org.forms.find((f) => f.id === r.formId);
          const resolved = form ? resolveRecordStatus(form, r, org.name) : null;
          const isDraft = resolved?.leafState === 'DRAFT';
          const isLeased = resolved?.rootState === 'DOWNLOADED' || resolved?.leafState === 'DOWNLOADED';
          const nextTitle = String(
            values.title ?? values.shipment_id ?? values.bol_number ?? values.tender_id ?? values.customer_name ?? r.title,
          );
          return {
            ...r,
            title: nextTitle,
            values: { ...r.values, ...values },
            syncPending: isLeased ? true : isOffline && !isDraft,
            syncRejected: false,
            syncRejectedTrace: undefined,
            updatedAt: formatNowIst(),
            pendingOps: isLeased
              ? [
                  ...r.pendingOps,
                  {
                    seq: (r.pendingOps[r.pendingOps.length - 1]?.seq ?? 9421) + 1,
                    timestamp: formatNowIst(),
                    opType: 'MUTATE_FIELD',
                    summary: `Updated ${Object.keys(values).length} field(s) locally`,
                    bytes: 418,
                    signedBy: 'Aarav Mehta',
                  },
                ]
              : r.pendingOps,
            auditTrail: [
              {
                id: `aud_${Date.now()}`,
                timestamp: formatNowIst(),
                actorName: 'Aarav Mehta',
                actorType: 'human',
                action: 'LOCAL_SQLITE_MUTATION',
                detail: `Saved edits to local SQLite (${isDraft ? 'local DRAFT status' : 'signed op queued on active DOWNLOADED lease'}).`,
                signatureShort: `ed25519:${generateShortSha().slice(0, 4)}..1b2c`,
                commitOrOpSeq: isDraft ? 'local-draft' : `op#${9422 + r.pendingOps.length}`,
              },
              ...r.auditTrail,
            ],
          };
        }),
      }));
      notify(
        'success',
        'Saved to Local SQLite',
        isOffline ? 'Recorded in offline op-log (sync_pending).' : 'Signed local mutation persisted.',
      );
    },
    [activeOrg.activeTransport, notify, updateActiveOrg],
  );

  const createRecordDraft = useCallback(
    (formId: string, initialValues: Record<string, string | number | boolean>, title: string): RecordItem => {
      const form = activeOrg.forms.find((f) => f.id === formId);
      const initialNode =
        form?.statuses.find((s) => s.state === 'DRAFT') ??
        form?.statuses.find((s) => s.isInitial) ??
        form?.statuses[0];
      const initialStatusId = initialNode?.id ?? 'draft';
      const prefix = (form?.technicalId ?? 'REC').split('_')[0].toUpperCase().slice(0, 4);
      const id = `${prefix}-2026-${Math.floor(1000 + Math.random() * 8999)}`;
      const newRec: RecordItem = {
        id,
        formId,
        title: title || `New ${form?.name ?? 'Record'}`,
        statusPath: [initialStatusId],
        syncPending: false,
        originDevice: 'This Workstation (Depth 0)',
        updatedAt: formatNowIst(),
        values: initialValues,
        auditTrail: [
          {
            id: `aud_${Date.now()}`,
            timestamp: formatNowIst(),
            actorName: 'Aarav Mehta',
            actorType: 'human',
            action: `CREATED_IN_${initialStatusId.toUpperCase()}`,
            detail: `Created in initial status "${initialNode?.label ?? initialStatusId}" [state: ${initialNode?.state ?? 'DRAFT'}].`,
            signatureShort: `ed25519:${generateShortSha().slice(0, 4)}..d001`,
            commitOrOpSeq: 'local-draft',
          },
        ],
        pendingOps: [],
      };

      updateActiveOrg((org) => ({
        ...org,
        records: [newRec, ...org.records],
      }));
      setActiveRecordId(id);
      notify(
        'success',
        `Created ${id} in "${initialNode?.label ?? initialStatusId}"`,
        `Inherited locality: ${initialNode?.state ?? 'DRAFT'}. Transition via Status Graph to move across nodes.`,
      );
      return newRec;
    },
    [activeOrg.forms, notify, updateActiveOrg],
  );

  const transitionRecordStatus = useCallback(
    (
      recordId: string,
      depth: number,
      targetStatus: string,
      extraValues: Record<string, string | number | boolean>,
      simulateHookFail = false,
      attachedFormSubmission?: {
        title?: string;
        values: Record<string, string | number | boolean>;
      },
    ): { ok: boolean; error?: string; createdCompanionId?: string } => {
      const rec = activeOrg.records.find((r) => r.id === recordId);
      if (!rec) return { ok: false, error: 'Record not found.' };
      const form = activeOrg.forms.find((f) => f.id === rec.formId);
      if (!form) return { ok: false, error: 'Form schema not found.' };

      const available = getAvailableTransitions(form, rec, activeOrg.name);
      const match = available.find((opt) => opt.depth === depth && opt.toNode.id === targetStatus);

      if (!match) {
        return {
          ok: false,
          error: `kosh.fail("INVALID_EDGE"): No permitted directed edge at Level ${depth} targeting "${targetStatus}".`,
        };
      }

      if (match.blockedReason) {
        return {
          ok: false,
          error: match.blockedReason,
        };
      }

      if (simulateHookFail) {
        return {
          ok: false,
          error: `kosh.fail("COLD_CHAIN_EXCURSION"): Hook validate_reefer_temp.ts aborted transaction. SQLite SAVEPOINT rolled back — 0 parent or companion writes persisted.`,
        };
      }

      for (const reqFieldId of match.edge.requiredFields) {
        const val = extraValues[reqFieldId] ?? rec.values[reqFieldId];
        if (val === undefined || val === '' || val === null) {
          const label = form.fields.find((f) => f.id === reqFieldId)?.label ?? reqFieldId;
          return {
            ok: false,
            error: `kosh.fail("MISSING_REQUIRED_FIELD"): Transition "${match.edge.label}" requires "${label}" (${reqFieldId}). Transaction rolled back atomically.`,
          };
        }
      }

      // Validate attached companion form (if configured on this StatusTransition edge)
      const attachedCfg = match.edge.attachedForm;
      const attachedFormDef = attachedCfg
        ? activeOrg.forms.find((f) => f.id === attachedCfg.formId)
        : undefined;

      const hasSubmissionValues =
        attachedFormSubmission &&
        Object.values(attachedFormSubmission.values).some((v) => v !== '' && v !== undefined && v !== null);

      if (attachedCfg && attachedFormDef) {
        if (attachedCfg.mode === 'required' || hasSubmissionValues) {
          for (const field of attachedFormDef.fields) {
            if (!field.required) continue;
            const submitted = attachedFormSubmission?.values[field.id];
            if (submitted === undefined || submitted === '' || submitted === null) {
              return {
                ok: false,
                error: `kosh.fail("MISSING_ATTACHED_FORM_FIELD"): Attached form "${attachedFormDef.name}" requires "${field.label}" (${field.id}). SQLite SAVEPOINT rolled back atomically.`,
              };
            }
          }
        }
      }

      // Compute next fractal statusPath
      const nextPath = [...rec.statusPath.slice(0, depth), targetStatus];
      if (match.toNode.state === 'DOWNLOADED' && match.toNode.nestedGraph) {
        const childInit =
          match.toNode.nestedGraph.statuses.find((s) => s.isInitial) ??
          match.toNode.nestedGraph.statuses[0];
        if (childInit) {
          nextPath.push(childInit.id);
        }
      }

      const effectDesc = describeLocalityTransition(match.fromNode.state, match.toNode.state, depth);
      const isOffline = activeOrg.activeTransport === 'offline';
      const nowLabel = formatNowIst();
      const opSeq = (rec.pendingOps[rec.pendingOps.length - 1]?.seq ?? 9424) + 1;
      const transitionEventId = `txevt_${Date.now()}_${generateShortSha().slice(0, 4)}`;
      const sigShort = `ed25519:${generateShortSha().slice(0, 4)}..ac1d`;

      // Prepare companion record atomically if attachedForm was filled
      let companionRecord: RecordItem | null = null;
      if (attachedCfg && attachedFormDef && (attachedCfg.mode === 'required' || hasSubmissionValues)) {
        const compPrefix = attachedFormDef.technicalId.split('_')[0].toUpperCase().slice(0, 3);
        const companionId = `${compPrefix}-2026-${Math.floor(1000 + Math.random() * 8999)}`;
        const compInitStatus =
          attachedCfg.initialStatusId &&
          attachedFormDef.statuses.some((s) => s.id === attachedCfg.initialStatusId)
            ? attachedCfg.initialStatusId
            : attachedFormDef.statuses.find((s) => s.isInitial)?.id ??
              attachedFormDef.statuses[0]?.id ??
              'filed';
        const compTitle =
          attachedFormSubmission?.title?.trim() ||
          `${match.edge.label} · ${rec.id}`;

        companionRecord = {
          id: companionId,
          formId: attachedFormDef.id,
          title: compTitle,
          statusPath: [compInitStatus],
          syncPending: isOffline,
          originDevice: 'This Device (Atomic Transition)',
          updatedAt: nowLabel,
          values: attachedFormSubmission?.values ?? {},
          transitionOrigin: {
            transitionEventId,
            sourceFormId: form.id,
            sourceRecordId: rec.id,
            transitionId: match.edge.id,
            depth,
            fromStatusId: match.fromNode.id,
            toStatusId: match.toNode.id,
            opSeq,
            transitionedAt: nowLabel,
            actorName: 'Aarav Mehta',
            snapshot: {
              sourceFormName: form.name,
              sourceRecordTitle: rec.title,
              fromStatusLabel: match.fromNode.label,
              toStatusLabel: match.toNode.label,
              transitionLabel: match.edge.label,
            },
          },
          auditTrail: [
            {
              id: `aud_comp_${Date.now()}`,
              timestamp: nowLabel,
              actorName: 'Aarav Mehta',
              actorType: 'human',
              action: `CREATED_VIA_TRANSITION_${match.edge.id.toUpperCase()}`,
              detail: `Created atomically alongside ${rec.id} (${match.fromNode.label} → ${match.toNode.label}).`,
              signatureShort: sigShort,
              commitOrOpSeq: `op#${opSeq}`,
            },
          ],
          pendingOps: [],
        };
      }

      const forwardEvent = {
        transitionEventId,
        transitionId: match.edge.id,
        depth,
        fromStatusId: match.fromNode.id,
        fromStatusLabel: match.fromNode.label,
        toStatusId: match.toNode.id,
        toStatusLabel: match.toNode.label,
        transitionLabel: match.edge.label,
        opSeq,
        timestamp: nowLabel,
        actorName: 'Aarav Mehta',
        actorType: 'human' as ActorType,
        attachedRecordRef: companionRecord
          ? {
              formId: attachedFormDef!.id,
              formName: attachedFormDef!.name,
              recordId: companionRecord.id,
              recordTitle: companionRecord.title,
            }
          : undefined,
        signatureShort: sigShort,
      };

      updateActiveOrg((org) => {
        const updatedRecords = org.records.map((r) => {
          if (r.id !== recordId) return r;
          const enteringRootDownloaded = depth === 0 && match.toNode.state === 'DOWNLOADED';
          const leavingRootDownloaded = depth === 0 && match.toNode.state !== 'DOWNLOADED';
          const nextHasDownloaded =
            enteringRootDownloaded ||
            (!leavingRootDownloaded && (r.leaseHolderIsMe ?? false)) ||
            match.toNode.state === 'DOWNLOADED';

          return {
            ...r,
            statusPath: nextPath,
            values: { ...r.values, ...extraValues },
            leaseOwner: leavingRootDownloaded
              ? undefined
              : enteringRootDownloaded || match.toNode.state === 'DOWNLOADED'
                ? r.leaseOwner ?? 'You (This Device)'
                : r.leaseOwner,
            leaseOwnerType: leavingRootDownloaded ? undefined : r.leaseOwnerType ?? 'human',
            leaseHolderIsMe: leavingRootDownloaded
              ? undefined
              : enteringRootDownloaded || match.toNode.state === 'DOWNLOADED'
                ? true
                : r.leaseHolderIsMe,
            leaseTtlMinutes: leavingRootDownloaded
              ? undefined
              : enteringRootDownloaded
                ? 480
                : r.leaseTtlMinutes ?? (nextHasDownloaded ? 240 : undefined),
            leaseTtlTotalMinutes: leavingRootDownloaded
              ? undefined
              : enteringRootDownloaded
                ? 480
                : r.leaseTtlTotalMinutes ?? (nextHasDownloaded ? 480 : undefined),
            syncPending: isOffline ? true : match.toNode.state === 'DOWNLOADED',
            syncRejected: false,
            syncRejectedTrace: undefined,
            updatedAt: nowLabel,
            transitionHistory: [forwardEvent, ...(r.transitionHistory ?? [])],
            pendingOps:
              isOffline || match.toNode.state === 'DOWNLOADED'
                ? [
                    ...r.pendingOps,
                    {
                      seq: opSeq,
                      timestamp: nowLabel,
                      opType: 'TRANSITION_STATUS' as const,
                      summary: `L${depth}: ${match.fromNode.label} [${match.fromNode.state}] → ${match.toNode.label} [${match.toNode.state}]${companionRecord ? ` + Companion ${companionRecord.id}` : ''}`,
                      bytes: companionRecord ? 896 : 512,
                      signedBy: 'Aarav Mehta',
                    },
                  ]
                : [],
            auditTrail: [
              {
                id: `aud_${Date.now()}`,
                timestamp: nowLabel,
                actorName: 'Aarav Mehta',
                actorType: 'human' as ActorType,
                action: `L${depth}_TRANSITION_${match.fromNode.id.toUpperCase()}_TO_${match.toNode.id.toUpperCase()}`,
                detail: `${effectDesc}.${companionRecord ? ` Companion ${companionRecord.id} created in "${attachedFormDef?.name}".` : ''} Atomic SQLite commit (${match.edge.hooks.length} hook(s) verified).`,
                signatureShort: sigShort,
                commitOrOpSeq: `op#${opSeq}`,
              },
              ...r.auditTrail,
            ],
          };
        });

        return {
          ...org,
          records: companionRecord ? [companionRecord, ...updatedRecords] : updatedRecords,
        };
      });

      setStatusChangeRecordId(null);
      setStatusChangeTargetStatus(null);
      setStatusChangeTargetDepth(null);
      notify(
        'success',
        `Transitioned ${recordId} → ${match.toNode.label} [${match.toNode.state}]`,
        companionRecord
          ? `${effectDesc} · Companion ${companionRecord.id} created in ${attachedFormDef?.name}.`
          : effectDesc,
      );
      return { ok: true, createdCompanionId: companionRecord?.id };
    },
    [activeOrg.activeTransport, activeOrg.forms, activeOrg.name, activeOrg.records, notify, updateActiveOrg],
  );

  const salvageQuarantinedItem = useCallback(
    (quarantineId: string) => {
      const item = activeOrg.quarantinedItems.find((q) => q.id === quarantineId);
      if (!item) return;
      updateActiveOrg((org) => ({
        ...org,
        quarantinedItems: org.quarantinedItems.filter((q) => q.id !== quarantineId),
      }));
      notify(
        'success',
        `Salvaged Quarantined Draft (${item.recordId})`,
        `Re-hydrated ${item.localEditsCount} offline edits into a fresh local draft for operator review.`,
      );
    },
    [activeOrg.quarantinedItems, notify, updateActiveOrg],
  );

  const commitFormSchema = useCallback(
    (formId: string, newFields: FormField[], commitMessage: string) => {
      const sha = generateShortSha();
      updateActiveOrg((org) => {
        const targetForm = org.forms.find((f) => f.id === formId);
        const nextOrgEpoch = org.schemaEpoch + 1;
        return {
          ...org,
          schemaEpoch: nextOrgEpoch,
          gitCommitCount: org.gitCommitCount + 1,
          gitHeadSha: sha,
          forms: org.forms.map((f) =>
            f.id === formId ? { ...f, fields: newFields, schemaEpoch: f.schemaEpoch + 1 } : f,
          ),
          gitHistory: [
            {
              sha,
              branch: org.gitBranch,
              message: commitMessage,
              authorName: 'Aarav Mehta',
              authorType: 'human',
              timestamp: formatNowIst(),
              filesChanged: [
                `forms/${(targetForm?.technicalId ?? formId).toLowerCase()}.textproto`,
                `migrations/epoch_${nextOrgEpoch}.sql`,
              ],
              schemaEpoch: nextOrgEpoch,
            },
            ...org.gitHistory,
          ],
        };
      });
      notify('success', `Schema Migrated (Commit ${sha})`, commitMessage);
    },
    [notify, updateActiveOrg],
  );

  const commitStatusGraph = useCallback(
    (formId: string, statuses: StatusNode[], transitions: StatusTransition[], commitMessage: string) => {
      const sha = generateShortSha();
      updateActiveOrg((org) => {
        const targetForm = org.forms.find((f) => f.id === formId);
        return {
          ...org,
          gitCommitCount: org.gitCommitCount + 1,
          gitHeadSha: sha,
          forms: org.forms.map((f) => (f.id === formId ? { ...f, statuses, transitions } : f)),
          gitHistory: [
            {
              sha,
              branch: org.gitBranch,
              message: commitMessage,
              authorName: 'Aarav Mehta',
              authorType: 'human',
              timestamp: formatNowIst(),
              filesChanged: [`graphs/${(targetForm?.technicalId ?? formId).toLowerCase()}.graph.json`],
              schemaEpoch: org.schemaEpoch,
            },
            ...org.gitHistory,
          ],
        };
      });
      notify('success', `Status Graph Published (${sha})`, commitMessage);
    },
    [notify, updateActiveOrg],
  );

  const toggleHookActive = useCallback(
    (hookId: string) => {
      updateActiveOrg((org) => ({
        ...org,
        hooks: org.hooks.map((h) => (h.id === hookId ? { ...h, active: !h.active } : h)),
      }));
    },
    [updateActiveOrg],
  );

  const commitHookCode = useCallback(
    (hookId: string, code: string, commitMessage: string) => {
      const sha = generateShortSha();
      updateActiveOrg((org) => {
        const target = org.hooks.find((h) => h.id === hookId);
        return {
          ...org,
          gitCommitCount: org.gitCommitCount + 1,
          gitHeadSha: sha,
          hooks: org.hooks.map((h) =>
            h.id === hookId ? { ...h, previousCode: h.code, code, lastCommitSha: sha } : h,
          ),
          gitHistory: [
            {
              sha,
              branch: org.gitBranch,
              message: commitMessage,
              authorName: 'Aarav Mehta',
              authorType: 'human',
              timestamp: formatNowIst(),
              filesChanged: [target?.filepath ?? 'hooks/hook.ts'],
              schemaEpoch: org.schemaEpoch,
            },
            ...org.gitHistory,
          ],
        };
      });
      notify('success', `Hook Committed (${sha})`, commitMessage);
    },
    [notify, updateActiveOrg],
  );

  const createHook = useCallback(
    (formId: string, name: string, event: HookEvent, runtime: 'boa_ts' | 'wasmtime_rust'): FormHook => {
      const sha = generateShortSha();
      const ext = runtime === 'boa_ts' ? 'ts' : 'rs';
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const hook: FormHook = {
        id: `hook_${Date.now()}`,
        formId,
        name,
        filepath: `hooks/${slug}.${ext}`,
        event,
        runtime,
        scope: 'global_authoritative',
        order: 10,
        active: true,
        avgMs: runtime === 'wasmtime_rust' ? 0.6 : 1.4,
        successRate: 100,
        lastCommitSha: sha,
        code:
          runtime === 'boa_ts'
            ? `// Kosh Boa TS Hook: ${name}\n// Lifecycle event: ${event}\nexport function execute(record: KoshRecord, ctx: HookContext) {\n  if (!record.title || record.title.trim().length < 3) {\n    kosh.fail("VALIDATION_ERROR", "Record title must be at least 3 characters.");\n  }\n  kosh.log("info", "Verified hook ${name} on " + record.id);\n  return { ok: true };\n}\n`
            : `// Kosh Wasmtime Rust HPC Hook: ${name}\n#[no_mangle]\npub extern "C" fn execute(record_ptr: i32) -> i32 {\n    // Deterministic zero-network Wasmtime execution\n    0 // OK\n}\n`,
        samplePayload: JSON.stringify(
          {
            id: 'TEST-2026-0099',
            title: 'Sample Validation Record',
            businessStatus: 'In_Transit',
            values: { reefer_temp_c: 4.2, gross_weight_kg: 12400 },
          },
          null,
          2,
        ),
      };

      updateActiveOrg((org) => ({
        ...org,
        hooks: [...org.hooks, hook],
      }));
      setActiveHookId(hook.id);
      setActiveScreen('form_hook_editor');
      notify('success', `Created Hook "${name}"`, `Opened in sandboxed editor (${runtime}).`);
      return hook;
    },
    [notify, updateActiveOrg],
  );

  const updatePrincipal = useCallback(
    (principalId: string, patch: Partial<Principal>) => {
      updateActiveOrg((org) => ({
        ...org,
        principals: org.principals.map((p) => (p.id === principalId ? { ...p, ...patch } : p)),
      }));
      notify('info', 'ACL Policy Updated', 'Role & capability bindings persisted to local ACL store.');
    },
    [notify, updateActiveOrg],
  );

  const revokeDevice = useCallback(
    (deviceId: string) => {
      updateActiveOrg((org) => ({
        ...org,
        devices: org.devices.filter((d) => d.id !== deviceId),
      }));
      notify('warning', 'Device Certificate Revoked', 'Revocation op broadcast; node will fail-closed on next handshake.');
    },
    [notify, updateActiveOrg],
  );

  const runOrgScriptNow = useCallback(
    (scriptId: string) => {
      const target = activeOrg.orgScripts.find((s) => s.id === scriptId);
      if (!target) return;
      updateActiveOrg((org) => ({
        ...org,
        orgScripts: org.orgScripts.map((s) =>
          s.id === scriptId ? { ...s, lastRun: 'Just now (14ms)', lastStatus: 'Success' } : s,
        ),
      }));
      notify('success', `Executed ${target.name}`, `Completed cleanly inside ${target.runtime.toUpperCase()} sandbox.`);
    },
    [activeOrg.orgScripts, notify, updateActiveOrg],
  );

  const commitOrgScriptCode = useCallback(
    (scriptId: string, code: string, commitMessage: string) => {
      const sha = generateShortSha();
      updateActiveOrg((org) => {
        const target = org.orgScripts.find((s) => s.id === scriptId);
        return {
          ...org,
          gitCommitCount: org.gitCommitCount + 1,
          gitHeadSha: sha,
          orgScripts: org.orgScripts.map((s) =>
            s.id === scriptId ? { ...s, code, lastRun: 'Compiled & committed just now', lastStatus: 'Success' } : s,
          ),
          gitHistory: [
            {
              sha,
              branch: target?.branch ?? org.gitBranch,
              message: commitMessage,
              authorName: 'Aarav Mehta',
              authorType: 'human',
              timestamp: formatNowIst(),
              filesChanged: [target?.filepath ?? 'scripts/view.tsx'],
              schemaEpoch: org.schemaEpoch,
            },
            ...org.gitHistory,
          ],
        };
      });
      notify('success', `Script Committed (${sha})`, commitMessage);
    },
    [notify, updateActiveOrg],
  );

  const steerHitlAgent = useCallback(
    (scriptId: string, humanPrompt: string) => {
      updateActiveOrg((org) => ({
        ...org,
        orgScripts: org.orgScripts.map((s) => {
          if (s.id !== scriptId) return s;
          const fixedCode = s.code
            .replace(/window\.fetch\([^)]*\)/g, "kosh.query('Pharma_Linehaul_Trip', { status: 'In_Transit' })")
            .replace(/\/\/\s*ERROR:.*$/gm, `// HITL-Steered Fix ("${humanPrompt}"): Migrated to sovereign kosh.query() SDK`);
          return {
            ...s,
            code: fixedCode.includes('HITL-Steered')
              ? fixedCode
              : `// HITL Human Steering Applied: "${humanPrompt}"\n${fixedCode}`,
            lastStatus: 'Success',
            retryAttempt: Math.min(s.maxRetries ?? 3, (s.retryAttempt ?? 2) + 1),
            hitlError: undefined,
            lastRun: 'Re-compiled via SES (0 AST errors)',
          };
        }),
      }));
      notify(
        'success',
        'Silicon Employee Steered & Re-Compiled',
        `Removed forbidden window.fetch() call per instruction: "${humanPrompt}". Ready to Approve & Merge.`,
      );
    },
    [notify, updateActiveOrg],
  );

  const approveAndMergeHitl = useCallback(
    (scriptId: string) => {
      const sha = generateShortSha();
      updateActiveOrg((org) => {
        const target = org.orgScripts.find((s) => s.id === scriptId);
        return {
          ...org,
          gitCommitCount: org.gitCommitCount + 1,
          gitHeadSha: sha,
          orgScripts: org.orgScripts.map((s) =>
            s.id === scriptId
              ? {
                  ...s,
                  branch: 'main',
                  mainBranchCode: s.code,
                  lastStatus: 'Success',
                  hitlError: undefined,
                  lastRun: 'Merged to main (signed)',
                }
              : s,
          ),
          gitHistory: [
            {
              sha,
              branch: 'main',
              message: `merge(${target?.branch ?? 'agent-draft'}): HITL approved ${target?.name ?? 'script'}`,
              authorName: 'Aarav Mehta (Co-signed RouteGuard-04)',
              authorType: 'human',
              timestamp: formatNowIst(),
              filesChanged: [target?.filepath ?? 'ui/custom_view.tsx'],
              schemaEpoch: org.schemaEpoch,
            },
            ...org.gitHistory,
          ],
        };
      });
      notify('success', `Merged to main (${sha})`, 'Signed by Responsible Human Officer and distributed to peers.');
    },
    [notify, updateActiveOrg],
  );

  const rejectHitlBranch = useCallback(
    (scriptId: string) => {
      updateActiveOrg((org) => ({
        ...org,
        orgScripts: org.orgScripts.map((s) =>
          s.id === scriptId
            ? {
                ...s,
                branch: 'main',
                code: s.mainBranchCode,
                lastStatus: 'Success',
                hitlError: undefined,
                lastRun: 'Reverted to main',
              }
            : s,
        ),
      }));
      notify('warning', 'Agent Branch Rejected', 'Discarded draft branch and restored verified `main` snapshot.');
    },
    [notify, updateActiveOrg],
  );

  const rollbackToCommit = useCallback(
    (sha: string) => {
      const commit = activeOrg.gitHistory.find((c) => c.sha === sha);
      if (!commit) return;
      const rollbackSha = generateShortSha();
      updateActiveOrg((org) => ({
        ...org,
        gitHeadSha: rollbackSha,
        gitCommitCount: org.gitCommitCount + 1,
        schemaEpoch: commit.schemaEpoch,
        gitHistory: [
          {
            sha: rollbackSha,
            branch: org.gitBranch,
            message: `revert: instant offline rollback to ${commit.sha} ("${commit.message}")`,
            authorName: 'Aarav Mehta',
            authorType: 'human',
            timestamp: formatNowIst(),
            filesChanged: commit.filesChanged,
            schemaEpoch: commit.schemaEpoch,
          },
          ...org.gitHistory,
        ],
      }));
      setGitDrawerOpen(false);
      notify('success', `Rolled Back to ${sha}`, `Restored snapshot at Epoch ${commit.schemaEpoch} offline via embedded .git.`);
    },
    [activeOrg.gitHistory, notify, updateActiveOrg],
  );

  const value: KoshContextValue = {
    orgs,
    activeOrg,
    activeScreen,
    activeModule,
    activeForm,
    activeRecord,
    activeHook,
    activeScript,
    statusChangeRecordId,
    statusChangeTargetStatus,
    statusChangeTargetDepth,
    darkMode,
    viewportMode,
    effectiveViewport,
    isMobile,
    isTablet,
    sidebarCollapsed,
    mobileNavOpen,
    liveEditOpen,
    commandPaletteOpen,
    gitDrawerOpen,
    qrEnrollMode,
    simulateTtlLow,
    toast,
    navigate,
    selectOrg,
    openStatusChange,
    closeStatusChange,
    toggleDarkMode: () => setDarkMode((d) => !d),
    setViewportMode,
    toggleSidebar: () => setSidebarCollapsed((c) => !c),
    setMobileNavOpen,
    setLiveEditOpen,
    setCommandPaletteOpen,
    setGitDrawerOpen,
    setQrEnrollMode,
    setSimulateTtlLow,
    notify,
    clearToast,
    createOrganization,
    enrollDeviceViaQr,
    createModule,
    createForm,
    setTransportMode,
    toggleTransportEnabled,
    syncAllPendingOps,
    saveRecordFieldValues,
    createRecordDraft,
    transitionRecordStatus,
    salvageQuarantinedItem,
    commitFormSchema,
    commitStatusGraph,
    toggleHookActive,
    commitHookCode,
    createHook,
    updatePrincipal,
    revokeDevice,
    runOrgScriptNow,
    commitOrgScriptCode,
    steerHitlAgent,
    approveAndMergeHitl,
    rejectHitlBranch,
    rollbackToCommit,
  };

  return <KoshContext.Provider value={value}>{children}</KoshContext.Provider>;
};

export function useKosh(): KoshContextValue {
  const ctx = useContext(KoshContext);
  if (!ctx) {
    throw new Error('useKosh must be used inside KoshProvider');
  }
  return ctx;
}
