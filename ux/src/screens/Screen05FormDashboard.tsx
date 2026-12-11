import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Code2,
  CornerDownRight,
  GitGraph,
  Kanban,
  Layers,
  Lock,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  Table as TableIcon,
  Thermometer,
  Webhook,
  X,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import {
  LocalityPill,
  StatusLocalityBadge,
  StatusPathBreadcrumb,
  TTLCountdown,
} from '../components/KoshBadges';
import { DataState, RecordItem } from '../types/kosh';
import {
  AvailableTransitionOption,
  getAvailableTransitions,
  ResolvedRecordStatus,
  resolveRecordStatus,
} from '../utils/statusGraph';

type ViewMode = 'table' | 'kanban' | 'custom_ses';
type LocalityFilter = 'ALL' | DataState | 'DOWNLOADED_MINE' | 'DOWNLOADED_PEER' | 'sync_pending';

export const Screen05FormDashboard: React.FC = () => {
  const {
    activeOrg,
    activeForm,
    isMobile,
    isTablet,
    navigate,
    createRecordDraft,
    openStatusChange,
  } = useKosh();

  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [localityFilter, setLocalityFilter] = useState<LocalityFilter>('ALL');
  const [search, setSearch] = useState('');
  const [newRecordOpen, setNewRecordOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [activeTelegramId, setActiveTelegramId] = useState<string>('');
  const [telegramReply, setTelegramReply] = useState('');

  if (!activeForm) {
    return <div className="p-6 text-sm text-slate-500">No form selected.</div>;
  }

  const allFormRecords = useMemo(
    () =>
      activeOrg.records
        .filter((r) => r.formId === activeForm.id)
        .map((rec) => ({
          rec,
          resolved: resolveRecordStatus(activeForm, rec, activeOrg.name),
          transitions: getAvailableTransitions(activeForm, rec, activeOrg.name),
        })),
    [activeOrg.records, activeForm, activeOrg.name],
  );

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allFormRecords.filter(({ rec, resolved }) => {
      if (statusFilter !== 'ALL' && resolved.rootNode.id !== statusFilter) return false;
      if (localityFilter === 'sync_pending' && !rec.syncPending) return false;
      if (localityFilter === 'DOWNLOADED_MINE' && !(resolved.rootState === 'DOWNLOADED' && !resolved.isLockedByPeer)) {
        return false;
      }
      if (localityFilter === 'DOWNLOADED_PEER' && !(resolved.rootState === 'DOWNLOADED' && resolved.isLockedByPeer)) {
        return false;
      }
      if (
        localityFilter !== 'ALL' &&
        localityFilter !== 'sync_pending' &&
        localityFilter !== 'DOWNLOADED_MINE' &&
        localityFilter !== 'DOWNLOADED_PEER' &&
        resolved.rootState !== localityFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${rec.id} ${rec.title} ${resolved.pathLabel} ${JSON.stringify(rec.values)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allFormRecords, localityFilter, search, statusFilter]);

  const handleCreateDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const rec = createRecordDraft(
      activeForm.id,
      draftValues,
      draftTitle.trim() || `New ${activeForm.name}`,
    );
    setNewRecordOpen(false);
    setDraftTitle('');
    setDraftValues({});
    navigate('record', { recordId: rec.id });
  };

  const isTelegramForm = activeForm.technicalId.toLowerCase().includes('telegram');

  return (
    <div className={`max-w-7xl mx-auto ${isMobile ? 'p-3.5 space-y-3.5' : 'p-5 space-y-4'}`}>
      {/* Header + Quick Sub-Screen Buttons */}
      <div className={`flex flex-col ${isMobile ? '' : 'lg:flex-row lg:items-center'} justify-between gap-3`}>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className={`${isMobile ? 'text-lg' : 'text-xl'} font-semibold tracking-tight text-slate-900 dark:text-white`}>
              {activeForm.name}
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {activeForm.technicalId} · Epoch v{activeForm.schemaEpoch}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeForm.description} Physical locality (<code className="font-mono">DRAFT | UPLOADED | DOWNLOADED | DISCARDED</code>) is inherited from each Status.
          </p>
        </div>

        <div className={`flex items-center gap-2 ${isMobile ? 'overflow-x-auto pb-1 flex-nowrap' : 'flex-wrap'}`}>
          <button
            onClick={() => setNewRecordOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 shadow-xs whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Record
          </button>
          <button
            onClick={() => navigate('edit_form', { formId: activeForm.id })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Layers className="w-3.5 h-3.5 text-slate-500" />
            Schema
          </button>
          <button
            onClick={() => navigate('status_graph', { formId: activeForm.id })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <GitGraph className="w-3.5 h-3.5 text-slate-500" />
            Status Graph
          </button>
          <button
            onClick={() => navigate('form_hooks', { formId: activeForm.id })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Webhook className="w-3.5 h-3.5 text-slate-500" />
            Hooks
          </button>
        </div>
      </div>

      {/* View Switcher & Status/Locality Filter Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] p-3 space-y-3">
        <div className={`flex flex-col ${isMobile ? '' : 'md:flex-row md:items-center'} justify-between gap-3`}>
          {/* View Mode Segmented Switch */}
          <div
            className={`inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-0.5 ${
              isMobile ? 'grid grid-cols-3 w-full' : 'self-start'
            }`}
          >
            <button
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-xs font-medium rounded-md ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{isMobile ? 'Cards' : 'Table DataGrid'}</span>
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-xs font-medium rounded-md ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Kanban className="w-3.5 h-3.5 shrink-0" />
              <span>Kanban</span>
            </button>
            <button
              onClick={() => setViewMode('custom_ses')}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-xs font-medium rounded-md ${
                viewMode === 'custom_ses'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'text-violet-600 dark:text-violet-400'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {isMobile ? 'SES View' : isTelegramForm ? 'Telegram Split Inbox (SES)' : 'Custom SES View'}
              </span>
            </button>
          </div>

          {/* Search + Inherited Locality Filter */}
          <div className={`flex items-center gap-2 flex-wrap ${isMobile ? 'w-full' : ''}`}>
            <div className={`relative ${isMobile ? 'w-full' : ''}`}>
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter local SQLite..."
                className={`pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 ${
                  isMobile ? 'w-full' : 'w-52'
                } focus:outline-none focus:ring-2 focus:ring-blue-500`}
              />
            </div>

            <select
              value={localityFilter}
              onChange={(e) => setLocalityFilter(e.target.value as LocalityFilter)}
              className={`px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 ${
                isMobile ? 'w-full' : ''
              }`}
            >
              <option value="ALL">Locality (from Status): All ({allFormRecords.length})</option>
              <option value="DRAFT">DRAFT (Local Origin)</option>
              <option value="UPLOADED">UPLOADED (On Primary)</option>
              <option value="DOWNLOADED_MINE">DOWNLOADED (Leased by Me)</option>
              <option value="DOWNLOADED_PEER">DOWNLOADED (Locked by Peer)</option>
              <option value="sync_pending">sync_pending (Op-Log Queued)</option>
              <option value="DISCARDED">DISCARDED (Archive)</option>
            </select>
          </div>
        </div>

        {/* Status Filter Pills (showing each StatusNode's inherited DataState) */}
        <div
          className={`flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 ${
            isMobile ? 'overflow-x-auto pb-1 flex-nowrap' : 'flex-wrap'
          }`}
        >
          {!isMobile && (
            <span className="text-[10px] font-mono uppercase text-slate-400 mr-1">Statuses:</span>
          )}
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-2 py-1 sm:py-0.5 text-[11px] rounded-md border whitespace-nowrap shrink-0 ${
              statusFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            All ({allFormRecords.length})
          </button>
          {activeForm.statuses.map((s) => {
            const count = allFormRecords.filter((x) => x.resolved.rootNode.id === s.id).length;
            return (
              <button
                key={s.id}
                onClick={() => setStatusFilter(s.id)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 sm:py-0.5 text-[11px] rounded-md border whitespace-nowrap shrink-0 ${
                  statusFilter === s.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>{s.label}</span>
                <span className="text-[9px] font-mono opacity-75">[{s.state.slice(0, 2)}]</span>
                <span className="font-mono opacity-75">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: Mobile Record Cards */}
      {viewMode === 'table' && isMobile && (
        <div className="space-y-2.5">
          {filteredRecords.map(({ rec, resolved, transitions }) => {
            const primaryAction = transitions.find((t) => !t.blockedReason) ?? transitions[0];
            return (
              <div
                key={rec.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    onClick={() => navigate('record', { recordId: rec.id })}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                      {rec.id}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white leading-snug mt-0.5">
                      {rec.title}
                    </div>
                  </button>
                </div>

                {/* Engine-managed Transition Provenance Signal (automatically shown when present) */}
                {rec.transitionOrigin && (
                  <button
                    type="button"
                    data-testid={`provenance-pill-${rec.id}`}
                    onClick={() => navigate('record', { recordId: rec.transitionOrigin!.sourceRecordId })}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 text-[10px] font-mono text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-950/80 max-w-full"
                    title={`Created via ${rec.transitionOrigin.snapshot.sourceFormName} (${rec.transitionOrigin.sourceRecordId})`}
                  >
                    <CornerDownRight className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      via {rec.transitionOrigin.sourceRecordId} · {rec.transitionOrigin.snapshot.transitionLabel}
                    </span>
                  </button>
                )}

                {/* Unified Status + Inherited Locality (or Fractal Path if nested) */}
                <div>
                  {resolved.segments.length > 1 ? (
                    <StatusPathBreadcrumb
                      segments={resolved.segments}
                      lockedByPeer={resolved.isLockedByPeer}
                      compact
                    />
                  ) : (
                    <StatusLocalityBadge
                      label={resolved.rootNode.label}
                      color={resolved.rootNode.color}
                      state={resolved.rootState}
                      lockedByPeer={resolved.isLockedByPeer}
                      syncPending={rec.syncPending}
                      syncRejected={rec.syncRejected}
                    />
                  )}
                </div>

                {rec.leaseTtlMinutes !== undefined && (
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500 truncate">{rec.leaseOwner}</span>
                    <TTLCountdown
                      minutesRemaining={rec.leaseTtlMinutes}
                      totalMinutes={rec.leaseTtlTotalMinutes ?? 240}
                    />
                  </div>
                )}

                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 flex-wrap">
                  {primaryAction && !resolved.isLockedByPeer && (
                    <button
                      onClick={() =>
                        openStatusChange(rec.id, primaryAction.toNode.id, primaryAction.depth)
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{primaryAction.edge.label}</span>
                    </button>
                  )}
                  <button
                    onClick={() => navigate('record', { recordId: rec.id })}
                    className="flex-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-center"
                  >
                    Open Record
                  </button>
                </div>
              </div>
            );
          })}
          {filteredRecords.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
              No records match the current filter.
            </div>
          )}
        </div>
      )}

      {/* VIEW 1: Desktop / Tablet Table DataGrid */}
      {viewMode === 'table' && !isMobile && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Record ID &amp; Summary</th>
                  <th className="px-4 py-2.5 font-semibold">Status Path &amp; Inherited Locality</th>
                  <th className="px-4 py-2.5 font-semibold">Physical Custody / TTL</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Workflow Transitions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredRecords.map(({ rec, resolved, transitions }) => {
                  const primaryAction = transitions.find((t) => !t.blockedReason) ?? transitions[0];
                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <button
                          onClick={() => navigate('record', { recordId: rec.id })}
                          className="text-left group"
                        >
                          <div className="font-mono font-semibold text-blue-600 dark:text-blue-400 group-hover:underline">
                            {rec.id}
                          </div>
                          <div className="text-slate-900 dark:text-slate-100 font-medium mt-0.5">
                            {rec.title}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                            Updated {rec.updatedAt} · {rec.originDevice}
                          </div>
                        </button>
                        {rec.transitionOrigin && (
                          <div className="mt-1">
                            <button
                              type="button"
                              data-testid={`provenance-pill-${rec.id}`}
                              onClick={() =>
                                navigate('record', { recordId: rec.transitionOrigin!.sourceRecordId })
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 text-[10px] font-mono text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-950/80"
                              title={`Created atomically from ${rec.transitionOrigin.snapshot.sourceFormName} (${rec.transitionOrigin.snapshot.fromStatusLabel} → ${rec.transitionOrigin.snapshot.toStatusLabel})`}
                            >
                              <CornerDownRight className="w-3 h-3 shrink-0" />
                              <span>
                                via {rec.transitionOrigin.sourceRecordId} · {rec.transitionOrigin.snapshot.transitionLabel}
                              </span>
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 space-y-1.5">
                        <StatusLocalityBadge
                          label={resolved.rootNode.label}
                          color={resolved.rootNode.color}
                          state={resolved.rootState}
                          lockedByPeer={resolved.isLockedByPeer}
                          syncPending={rec.syncPending}
                          syncRejected={rec.syncRejected}
                        />
                        {resolved.segments.length > 1 && (
                          <div>
                            <StatusPathBreadcrumb
                              segments={resolved.segments}
                              lockedByPeer={resolved.isLockedByPeer}
                            />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {resolved.rootState === 'DOWNLOADED' && rec.leaseOwner ? (
                          <div className="space-y-1">
                            <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1">
                              {resolved.isLockedByPeer && (
                                <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                              )}
                              <span>{rec.leaseOwner}</span>
                            </div>
                            {rec.leaseTtlMinutes !== undefined && (
                              <TTLCountdown
                                minutesRemaining={rec.leaseTtlMinutes}
                                totalMinutes={rec.leaseTtlTotalMinutes ?? 240}
                              />
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] font-mono text-slate-400">
                            {resolved.rootState === 'DRAFT'
                              ? 'Local Device SQLite'
                              : resolved.rootState === 'DISCARDED'
                                ? 'Audit Trash Archive'
                                : `${activeOrg.name} (Primary)`}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end flex-wrap">
                          {primaryAction && !resolved.isLockedByPeer && (
                            <button
                              onClick={() =>
                                openStatusChange(rec.id, primaryAction.toNode.id, primaryAction.depth)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100"
                              title={primaryAction.localityEffect}
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              <span>{primaryAction.edge.label}</span>
                            </button>
                          )}
                          <button
                            onClick={() => navigate('record', { recordId: rec.id })}
                            className="px-2.5 py-1 text-[11px] font-medium rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90"
                          >
                            Open
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredRecords.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                      No records match the current Status or Locality filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: Kanban Board (Grouped by Level-0 StatusNode, showing inherited locality on each column!) */}
      {viewMode === 'kanban' && (
        <div className={`flex gap-3 overflow-x-auto pb-3 ${isMobile ? 'snap-x snap-mandatory' : ''}`}>
          {activeForm.statuses.map((statusNode) => {
            const colRecords = filteredRecords.filter((x) => x.resolved.rootNode.id === statusNode.id);
            return (
              <div
                key={statusNode.id}
                className={`${isMobile ? 'w-[84%] snap-center' : 'w-72'} shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-col`}
              >
                <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {statusNode.label}
                    </span>
                    <LocalityPill state={statusNode.state} />
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                    {colRecords.length}
                  </span>
                </div>
                <div className="p-2.5 space-y-2.5 flex-1">
                  {colRecords.map(({ rec, resolved, transitions }) => (
                    <KanbanCard
                      key={rec.id}
                      rec={rec}
                      resolved={resolved}
                      transitions={transitions}
                      onOpen={() => navigate('record', { recordId: rec.id })}
                      onTransition={(depth, to) => openStatusChange(rec.id, to, depth)}
                    />
                  ))}
                  {colRecords.length === 0 && (
                    <div className="py-8 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                      No records in {statusNode.label}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 3: Custom SES View */}
      {viewMode === 'custom_ses' && (
        <div className="rounded-xl border border-violet-300 dark:border-violet-800/80 bg-white dark:bg-[#111114] overflow-hidden">
          <div className="px-4 py-2.5 bg-violet-50/80 dark:bg-violet-950/40 border-b border-violet-200 dark:border-violet-800 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              <span className="font-semibold text-violet-900 dark:text-violet-200">
                {isTelegramForm
                  ? 'Custom SES UI Module · Telegram Split-Screen CRM Inbox'
                  : 'Custom SES UI Module · Sovereign Dispatch Control Tower'}
              </span>
            </div>
            <button
              onClick={() => navigate('org_script_editor')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700"
            >
              <Code2 className="w-3 h-3" />
              Edit TSX in Studio (S13)
            </button>
          </div>

          {isTelegramForm ? (
            <div className={`grid ${isMobile ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-12'} min-h-[420px]`}>
              <div className={`${isMobile ? '' : 'md:col-span-5 border-r'} border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800`}>
                {filteredRecords.map(({ rec, resolved }) => {
                  const active = (activeTelegramId || filteredRecords[0]?.rec.id) === rec.id;
                  return (
                    <button
                      key={rec.id}
                      onClick={() => setActiveTelegramId(rec.id)}
                      className={`w-full text-left p-3.5 space-y-1.5 transition-colors ${
                        active ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {rec.title}
                        </span>
                      </div>
                      <StatusPathBreadcrumb segments={resolved.segments} compact />
                      <div className="text-[11px] font-mono text-slate-500">
                        {rec.id} · {String(rec.values.tg_handle ?? '@buyer')}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="md:col-span-7 p-4 flex flex-col justify-between bg-slate-50/50 dark:bg-slate-950/40">
                {(() => {
                  const sel =
                    filteredRecords.find((x) => x.rec.id === activeTelegramId) ?? filteredRecords[0];
                  if (!sel) return null;
                  return (
                    <>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-2 flex-wrap">
                          <div>
                            <div className="text-sm font-semibold">{sel.rec.title}</div>
                            <div className="text-xs font-mono text-slate-500">
                              {sel.rec.id} · ₹{String(sel.rec.values.deal_value_inr ?? '6,40,000')}
                            </div>
                          </div>
                          <button
                            onClick={() => navigate('record', { recordId: sel.rec.id })}
                            className="px-2.5 py-1 text-xs rounded-md bg-blue-600 text-white"
                          >
                            Inspect Record
                          </button>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div className="max-w-md rounded-xl rounded-tl-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3">
                            <div className="text-[10px] font-mono text-slate-400 mb-1 flex items-center gap-1">
                              <MessageSquare className="w-3 h-3" /> Incoming via Telegram Bot Webhook
                            </div>
                            &ldquo;{String(sel.rec.values.last_message ?? 'Need GST invoice + 48h delivery quote.')}&rdquo;
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 mt-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                        <input
                          value={telegramReply}
                          onChange={(e) => setTelegramReply(e.target.value)}
                          placeholder="Reply directly to Telegram..."
                          className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <button
                          onClick={() => setTelegramReply('')}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Send
                        </button>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          ) : (
            <div className={`p-3.5 sm:p-4 grid gap-3 ${isMobile ? 'grid-cols-1' : isTablet ? 'grid-cols-2' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
              {filteredRecords.map(({ rec, resolved }) => {
                const temp = Number(rec.values.reefer_temp_c ?? 4.2);
                const excursion = !Number.isNaN(temp) && temp > 8;
                return (
                  <div
                    key={rec.id}
                    onClick={() => navigate('record', { recordId: rec.id })}
                    className={`cursor-pointer rounded-xl border p-3.5 space-y-2.5 transition-all hover:shadow-md ${
                      excursion
                        ? 'border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {rec.id}
                      </span>
                      <LocalityPill state={resolved.rootState} lockedByPeer={resolved.isLockedByPeer} />
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{rec.title}</div>
                    <StatusPathBreadcrumb segments={resolved.segments} lockedByPeer={resolved.isLockedByPeer} compact />
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          excursion ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        <Thermometer className="w-3.5 h-3.5" />
                        {Number.isNaN(temp) ? 'Nominal' : `${temp.toFixed(1)} °C`}
                      </span>
                      <span className="text-slate-500 truncate max-w-[140px]">
                        {String(rec.values.destination_hub ?? rec.originDevice)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* New Record Modal */}
      {newRecordOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
          <form
            onSubmit={handleCreateDraft}
            className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold">New {activeForm.name}</h3>
                <p className="text-[11px] font-mono text-slate-500">
                  Initialized in "{activeForm.statuses[0]?.label}" [state: {activeForm.statuses[0]?.state ?? 'DRAFT'}]
                </p>
              </div>
              <button type="button" onClick={() => setNewRecordOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 max-h-[65vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-medium mb-1">Record Summary Title</label>
                <input
                  required
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder={`e.g. ${activeForm.name} · Mundra Batch`}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              {activeForm.fields.slice(0, 5).map((f) => (
                <div key={f.id}>
                  <label className="block text-xs font-medium mb-1">
                    {f.label}{' '}
                    <span className="font-mono text-[10px] text-slate-400">({f.type})</span>
                    {f.required && <span className="text-rose-500 ml-0.5">*</span>}
                  </label>
                  {f.type === 'enum' && f.enumOptions ? (
                    <select
                      value={draftValues[f.id] ?? f.defaultValue ?? f.enumOptions[0]}
                      onChange={(e) => setDraftValues((v) => ({ ...v, [f.id]: e.target.value }))}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {f.enumOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={draftValues[f.id] ?? f.defaultValue ?? ''}
                      onChange={(e) => setDraftValues((v) => ({ ...v, [f.id]: e.target.value }))}
                      placeholder={f.description ?? `Enter ${f.label}`}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setNewRecordOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Create Record
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

const KanbanCard: React.FC<{
  rec: RecordItem;
  resolved: ResolvedRecordStatus;
  transitions: AvailableTransitionOption[];
  onOpen: () => void;
  onTransition: (depth: number, to: string) => void;
}> = ({ rec, resolved, transitions, onOpen, onTransition }) => (
  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111114] p-3 space-y-2 shadow-2xs hover:border-blue-400 dark:hover:border-blue-600 transition-colors">
    <div className="flex items-center justify-between gap-2">
      <button
        onClick={onOpen}
        className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
      >
        {rec.id}
      </button>
      {resolved.isLockedByPeer && <Lock className="w-3.5 h-3.5 text-amber-500" />}
    </div>
    <div
      onClick={onOpen}
      className="cursor-pointer text-xs font-medium text-slate-900 dark:text-white leading-snug"
    >
      {rec.title}
    </div>
    {resolved.segments.length > 1 && (
      <StatusPathBreadcrumb segments={resolved.segments} lockedByPeer={resolved.isLockedByPeer} compact />
    )}

    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1 flex-wrap">
      {resolved.isLockedByPeer ? (
        <span className="text-[10px] text-amber-600 dark:text-amber-400">
          Locked by {rec.leaseOwner?.split(' ')[0]}
        </span>
      ) : (
        transitions.slice(0, 2).map((opt) => (
          <button
            key={`${opt.depth}-${opt.edge.id}`}
            onClick={() => onTransition(opt.depth, opt.toNode.id)}
            className={`text-[10px] font-medium px-2 py-0.5 rounded border ${
              opt.blockedReason
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 hover:bg-blue-100'
            }`}
            title={opt.blockedReason ?? opt.localityEffect}
          >
            {opt.depth > 0 ? `L${opt.depth} ` : ''}→ {opt.toNode.label}
          </button>
        ))
      )}
    </div>
  </div>
);
