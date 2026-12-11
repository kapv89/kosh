import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  FilePlus2,
  GitCommit,
  GitGraph,
  Layers,
  LayoutGrid,
  Plus,
  Shield,
  Trash2,
  Webhook,
} from 'lucide-react';
import { useKosh } from '../store/koshStore';
import { DataState, StatusNode, StatusTransition } from '../types/kosh';
import { CommitModal } from '../components/CommitModal';
import { LocalityPill, StatusBadge } from '../components/KoshBadges';
import { BadgeColorDropdown, DataStateDropdown } from '../components/StatusNodePickers';
import {
  getGraphAtDrillPath,
  updateGraphAtDrillPath,
  validateStateTransitionEdge,
} from '../utils/statusGraph';

export const Screen06StatusGraph: React.FC = () => {
  const { activeOrg, activeForm, isMobile, isTablet, commitStatusGraph } = useKosh();
  const [rootStatuses, setRootStatuses] = useState<StatusNode[]>(activeForm?.statuses ?? []);
  const [rootTransitions, setRootTransitions] = useState<StatusTransition[]>(
    activeForm?.transitions ?? [],
  );
  const [drillPath, setDrillPath] = useState<string[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    activeForm?.statuses[0]?.id ?? null,
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [commitOpen, setCommitOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'canvas' | 'inspector'>('canvas');
  const canvasRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeForm) {
      setRootStatuses(activeForm.statuses);
      setRootTransitions(activeForm.transitions);
      setDrillPath([]);
      setSelectedNodeId(activeForm.statuses[0]?.id ?? null);
      setSelectedEdgeId(null);
    }
  }, [activeForm]);

  const currentGraph = useMemo(() => {
    if (!activeForm) return null;
    return getGraphAtDrillPath(
      { ...activeForm, statuses: rootStatuses, transitions: rootTransitions },
      drillPath,
      activeOrg.name,
    );
  }, [activeForm, activeOrg.name, drillPath, rootStatuses, rootTransitions]);

  if (!activeForm || !currentGraph) {
    return <div className="p-6 text-sm text-slate-500">No form selected.</div>;
  }

  const nodes = currentGraph.statuses;
  const edges = currentGraph.transitions;

  const commitCurrentLevel = (nextNodes: StatusNode[], nextEdges: StatusTransition[]) => {
    const updated = updateGraphAtDrillPath(
      rootStatuses,
      rootTransitions,
      drillPath,
      nextNodes,
      nextEdges,
    );
    setRootStatuses(updated.statuses);
    setRootTransitions(updated.transitions);
  };

  // Validate all edges on the current graph against Rule 1 (no illegal state jumps)
  const edgeValidations = useMemo(() => {
    const map: Record<string, { valid: boolean; reason?: string }> = {};
    for (const ed of edges) {
      const src = nodes.find((n) => n.id === ed.from);
      const dst = nodes.find((n) => n.id === ed.to);
      if (src && dst) {
        map[ed.id] = validateStateTransitionEdge(src.state, dst.state);
      } else {
        map[ed.id] = { valid: true };
      }
    }
    return map;
  }, [edges, nodes]);

  const invalidEdgeCount = Object.values(edgeValidations).filter((v) => !v.valid).length;
  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId);

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (!draggingId || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(20, Math.min(rect.width - 175, e.clientX - rect.left - 80));
    const y = Math.max(20, Math.min(rect.height - 95, e.clientY - rect.top - 36));
    commitCurrentLevel(
      nodes.map((n) => (n.id === draggingId ? { ...n, x: Math.round(x), y: Math.round(y) } : n)),
      edges,
    );
  };

  const handleAutoLayout = () => {
    commitCurrentLevel(
      nodes.map((n, i) => ({
        ...n,
        x: 40 + (i % 3) * 290,
        y: 60 + Math.floor(i / 3) * 170,
      })),
      edges,
    );
  };

  const handleAddNode = () => {
    const idx = nodes.length + 1;
    const id = `stage_${currentGraph.depth}_${idx}`;
    const newNode: StatusNode = {
      id,
      label: `Stage ${idx}`,
      color: 'indigo',
      state: 'UPLOADED',
      editableRoles: ['Org Admin', 'Operator'],
      hookCount: 0,
      x: 60 + ((idx - 1) % 3) * 270,
      y: 240,
    };
    commitCurrentLevel([...nodes, newNode], edges);
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
  };

  const handleAddEdge = () => {
    if (nodes.length < 2) return;
    const from = selectedNodeId ?? nodes[0].id;
    const to = nodes.find((n) => n.id !== from)?.id ?? nodes[1].id;
    const newEdge: StatusTransition = {
      id: `tr_${Date.now()}`,
      from,
      to,
      label: `Move to ${nodes.find((n) => n.id === to)?.label ?? to}`,
      allowedRoles: ['Org Admin', 'Operator'],
      requiredFields: [],
      hooks: [],
      allowOffline: true,
    };
    commitCurrentLevel(nodes, [...edges, newEdge]);
    setSelectedNodeId(null);
    setSelectedEdgeId(newEdge.id);
  };

  const handleInitNestedGraph = (node: StatusNode) => {
    const nextDepth = currentGraph.depth + 1;
    const nextNodes = nodes.map((n) =>
      n.id === node.id
        ? {
            ...n,
            nestedGraph: {
              depth: nextDepth,
              hubName: `Level-${nextDepth} Sub-Primary (${node.label})`,
              statuses: [
                {
                  id: `${node.id}_queued`,
                  label: 'Sub-Task Queued',
                  color: 'slate' as const,
                  state: 'UPLOADED' as DataState,
                  isInitial: true,
                  editableRoles: ['Sub-Primary Lead'],
                  hookCount: 0,
                  x: 60,
                  y: 120,
                },
                {
                  id: `${node.id}_ready`,
                  label: 'Ready For Roll-Up',
                  color: 'emerald' as const,
                  state: 'UPLOADED' as DataState,
                  isTerminal: true,
                  editableRoles: ['Sub-Primary Lead'],
                  hookCount: 0,
                  x: 380,
                  y: 120,
                },
              ],
              transitions: [
                {
                  id: `tr_nested_${Date.now()}`,
                  from: `${node.id}_queued`,
                  to: `${node.id}_ready`,
                  label: 'Complete Sub-Task',
                  allowedRoles: ['Sub-Primary Lead'],
                  requiredFields: [],
                  hooks: [],
                  allowOffline: true,
                },
              ],
            },
          }
        : n,
    );
    commitCurrentLevel(nextNodes, edges);
    setDrillPath([...drillPath, node.id]);
    setSelectedNodeId(`${node.id}_queued`);
    setSelectedEdgeId(null);
  };

  return (
    <div className="h-full flex flex-col">
      {/* Top Toolbar */}
      <div
        className={`${
          isMobile ? 'px-3.5 py-2.5' : 'px-5 py-3'
        } bg-white dark:bg-[#111114] border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0`}
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <GitGraph className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <h1 className={`${isMobile ? 'text-sm' : 'text-base'} font-semibold text-slate-900 dark:text-white truncate`}>
                Status Graph · {activeForm.name}
              </h1>
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                L{currentGraph.depth} · {nodes.length} nodes · {edges.length} edges
              </span>
            </div>
            {!isMobile && (
              <p className="text-[11px] text-slate-500">
                Each <code className="font-mono">StatusNode</code> defines its physical <code className="font-mono">state</code> (<code className="font-mono">DRAFT | UPLOADED | DOWNLOADED | DISCARDED</code>). Drill into any <code className="font-mono">DOWNLOADED</code> node to author nested Level n+1 sub-graphs.
              </p>
            )}
          </div>

          <div className={`flex items-center gap-1.5 ${isMobile ? 'w-full overflow-x-auto pb-0.5 flex-nowrap' : 'flex-wrap'}`}>
            <button
              onClick={handleAddNode}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Status
            </button>
            <button
              onClick={handleAddEdge}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              Edge
            </button>
            <button
              onClick={handleAutoLayout}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Layout
            </button>
            <button
              disabled={invalidEdgeCount > 0}
              onClick={() => setCommitOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap shrink-0"
              title={invalidEdgeCount > 0 ? 'Fix illegal state transitions before publishing' : 'Commit graph to Git'}
            >
              <GitCommit className="w-3.5 h-3.5" />
              Publish
            </button>
          </div>
        </div>

        {/* Fractal Nested Graph Drill-Down Breadcrumbs */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-1 flex-wrap text-xs">
            <Layers className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0 mr-0.5" />
            {currentGraph.breadcrumbs.map((bc, idx) => (
              <React.Fragment key={`${bc.depth}-${bc.id ?? 'root'}`}>
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                <button
                  onClick={() => {
                    const nextDrill = drillPath.slice(0, idx);
                    setDrillPath(nextDrill);
                    setSelectedNodeId(null);
                    setSelectedEdgeId(null);
                  }}
                  className={`px-2 py-0.5 rounded font-mono text-[11px] transition-colors ${
                    idx === currentGraph.breadcrumbs.length - 1
                      ? 'bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-200 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {bc.label}
                </button>
              </React.Fragment>
            ))}
          </div>

          {invalidEdgeCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono rounded bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
              <AlertTriangle className="w-3 h-3" />
              {invalidEdgeCount} illegal state jump(s) blocked
            </span>
          )}
        </div>

        {isMobile && (
          <div className="w-full grid grid-cols-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-0.5 text-xs">
            <button
              onClick={() => setMobilePane('canvas')}
              className={`py-1.5 rounded-md font-medium ${
                mobilePane === 'canvas' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              Graph Canvas
            </button>
            <button
              onClick={() => setMobilePane('inspector')}
              className={`py-1.5 rounded-md font-medium ${
                mobilePane === 'inspector' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              Inspector {selectedNode ? `(${selectedNode.label})` : selectedEdge ? '(Edge)' : ''}
            </button>
          </div>
        )}
      </div>

      {/* Main Canvas + Inspector */}
      <div className={`flex-1 flex ${isMobile || isTablet ? 'flex-col' : 'flex-col lg:flex-row'} min-h-0 overflow-hidden`}>
        {/* Interactive Dot-Grid Canvas */}
        {(!isMobile || mobilePane === 'canvas') && (
          <div
            ref={canvasRef}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={() => setDraggingId(null)}
            className={`flex-1 relative dot-grid bg-slate-50/70 dark:bg-[#09090B] ${
              isTablet ? 'min-h-[380px]' : 'min-h-[420px]'
            } overflow-auto select-none`}
          >
            {/* SVG Directed Arrows */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
              style={{ minWidth: 1120, minHeight: 460 }}
            >
              <defs>
                <marker id="kosh-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
                </marker>
                <marker id="kosh-arrow-active" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
                </marker>
                <marker id="kosh-arrow-invalid" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#E11D48" />
                </marker>
              </defs>

              {edges.map((edge) => {
                const src = nodes.find((n) => n.id === edge.from);
                const dst = nodes.find((n) => n.id === edge.to);
                if (!src || !dst) return null;
                const x1 = src.x + 170;
                const y1 = src.y + 40;
                const x2 = dst.x;
                const y2 = dst.y + 40;
                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2 - (Math.abs(src.y - dst.y) < 40 ? 30 : 12);
                const isSelected = selectedEdgeId === edge.id;
                const isValid = edgeValidations[edge.id]?.valid ?? true;
                const pathD = `M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`;
                const baseLabel = edge.attachedForm ? `${edge.label} [+Form]` : edge.label;
                const displayLabel = baseLabel.length > 22 ? `${baseLabel.slice(0, 21)}…` : baseLabel;
                const pillW = Math.max(92, displayLabel.length * 6.2 + 16);

                return (
                  <g
                    key={edge.id}
                    className="pointer-events-auto cursor-pointer"
                    onClick={() => {
                      setSelectedEdgeId(edge.id);
                      setSelectedNodeId(null);
                    }}
                  >
                    <path
                      d={pathD}
                      fill="none"
                      stroke={!isValid ? '#E11D48' : isSelected ? '#2563EB' : '#94A3B8'}
                      strokeDasharray={!isValid ? '5 4' : undefined}
                      strokeWidth={isSelected || !isValid ? 2.5 : 1.75}
                      markerEnd={
                        !isValid
                          ? 'url(#kosh-arrow-invalid)'
                          : isSelected
                            ? 'url(#kosh-arrow-active)'
                            : 'url(#kosh-arrow)'
                      }
                    />
                    <rect
                      x={midX - pillW / 2}
                      y={midY - 12}
                      width={pillW}
                      height="20"
                      rx="6"
                      fill={!isValid ? '#FFE4E6' : isSelected ? '#2563EB' : '#FFFFFF'}
                      stroke={!isValid ? '#E11D48' : isSelected ? '#1D4ED8' : '#CBD5E1'}
                      strokeWidth="1"
                    />
                    <text
                      x={midX}
                      y={midY + 2}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                      fill={!isValid ? '#9F1239' : isSelected ? '#FFFFFF' : '#334155'}
                    >
                      {displayLabel}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Draggable StatusNodes */}
            {nodes.map((node) => {
              const selected = selectedNodeId === node.id;
              const isDownloaded = node.state === 'DOWNLOADED';
              const hasNested = isDownloaded && Boolean(node.nestedGraph);

              return (
                <div
                  key={node.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDraggingId(node.id);
                    setSelectedNodeId(node.id);
                    setSelectedEdgeId(null);
                  }}
                  style={{ left: node.x, top: node.y }}
                  className={`absolute w-[170px] rounded-xl border bg-white dark:bg-[#111114] p-2.5 shadow-sm cursor-grab active:cursor-grabbing transition-shadow ${
                    selected
                      ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-md z-20'
                      : isDownloaded
                        ? 'border-violet-300 dark:border-violet-700 hover:border-violet-500'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <StatusBadge status={node.label} color={node.color} />
                    {node.isInitial && (
                      <span className="text-[9px] font-mono uppercase px-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                        INIT
                      </span>
                    )}
                    {node.isTerminal && (
                      <span className="text-[9px] font-mono uppercase px-1 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                        END
                      </span>
                    )}
                  </div>

                  {/* Inherited DataState Property Chip */}
                  <div className="flex items-center justify-between gap-1">
                    <LocalityPill state={node.state} />
                    <span className="text-[10px] font-mono text-slate-400">{node.hookCount} hooks</span>
                  </div>

                  {/* Interactive Fractal Drill-Down Button strictly on DOWNLOADED nodes */}
                  {isDownloaded && (
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (hasNested) {
                          setDrillPath([...drillPath, node.id]);
                          setSelectedNodeId(node.nestedGraph?.statuses[0]?.id ?? null);
                          setSelectedEdgeId(null);
                        } else {
                          handleInitNestedGraph(node);
                        }
                      }}
                      className="mt-2 w-full pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] font-mono text-violet-600 dark:text-violet-400 hover:text-violet-800 dark:hover:text-violet-200"
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <Layers className="w-3 h-3 shrink-0" />
                        {hasNested
                          ? `L${node.nestedGraph!.depth} (${node.nestedGraph!.statuses.length} sub)`
                          : `+ Nest L${currentGraph.depth + 1} Graph`}
                      </span>
                      <ChevronRight className="w-3 h-3 shrink-0" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Right / Bottom Properties Inspector */}
        {(!isMobile || mobilePane === 'inspector') && (
          <aside
            className={`${
              isMobile
                ? 'flex-1 w-full'
                : isTablet
                  ? 'w-full max-h-72 border-t'
                  : 'w-full lg:w-80 border-t lg:border-t-0 lg:border-l'
            } shrink-0 bg-white dark:bg-[#111114] border-slate-200 dark:border-slate-800 p-4 overflow-y-auto space-y-4`}
          >
            {selectedNode && (
              <>
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    StatusNode Definition (L{currentGraph.depth})
                  </span>
                  {nodes.length > 2 && (
                    <button
                      onClick={() => {
                        commitCurrentLevel(
                          nodes.filter((n) => n.id !== selectedNode.id),
                          edges.filter((e) => e.from !== selectedNode.id && e.to !== selectedNode.id),
                        );
                        setSelectedNodeId(null);
                      }}
                      className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Display Label</label>
                    <input
                      value={selectedNode.label}
                      onChange={(e) =>
                        commitCurrentLevel(
                          nodes.map((n) => (n.id === selectedNode.id ? { ...n, label: e.target.value } : n)),
                          edges,
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>

                  {/* Physical DataState Property (Bounded Custom Picker — Never Overflows Viewport) */}
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Physical Data State (<code className="font-mono">StatusNode.state</code>)
                    </label>
                    <DataStateDropdown
                      value={selectedNode.state}
                      depth={currentGraph.depth}
                      onChange={(nextState) =>
                        commitCurrentLevel(
                          nodes.map((n) =>
                            n.id === selectedNode.id
                              ? {
                                  ...n,
                                  state: nextState,
                                  nestedGraph: nextState === 'DOWNLOADED' ? n.nestedGraph : undefined,
                                }
                              : n,
                          ),
                          edges,
                        )
                      }
                    />
                  </div>

                  {/* Badge Color Property (Custom Picker with Visual Color Tiles) */}
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Badge Color</label>
                    <BadgeColorDropdown
                      value={selectedNode.color}
                      onChange={(nextColor) =>
                        commitCurrentLevel(
                          nodes.map((n) =>
                            n.id === selectedNode.id ? { ...n, color: nextColor } : n,
                          ),
                          edges,
                        )
                      }
                    />
                  </div>

                  {/* Nested Fractal Sub-Graph Panel (ONLY when state === 'DOWNLOADED') */}
                  {selectedNode.state === 'DOWNLOADED' ? (
                    <div className="p-3 rounded-lg bg-violet-50/60 dark:bg-violet-950/25 border border-violet-200 dark:border-violet-800/70 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-800 dark:text-violet-300">
                        <Shield className="w-3.5 h-3.5" />
                        <span>Nested Level {currentGraph.depth + 1} Sub-Graph</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        Because <code className="font-mono">{selectedNode.id}</code> has <code className="font-mono">state: DOWNLOADED</code>, the lease-holding Sub-Primary executes a nested status graph scoped strictly inside it.
                      </p>
                      {selectedNode.nestedGraph ? (
                        <>
                          <div className="flex flex-wrap gap-1">
                            {selectedNode.nestedGraph.statuses.map((sub) => (
                              <span
                                key={sub.id}
                                className="px-2 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-800 text-violet-700 dark:text-violet-300"
                              >
                                {sub.label} [{sub.state}]
                              </span>
                            ))}
                          </div>
                          <button
                            onClick={() => {
                              setDrillPath([...drillPath, selectedNode.id]);
                              setSelectedNodeId(selectedNode.nestedGraph?.statuses[0]?.id ?? null);
                              setSelectedEdgeId(null);
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-violet-600 text-white hover:bg-violet-700"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            Edit Level {selectedNode.nestedGraph.depth} Nested Graph →
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => handleInitNestedGraph(selectedNode)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-violet-400 text-violet-700 dark:text-violet-300 hover:bg-violet-100/60 dark:hover:bg-violet-950/60"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Initialize Level {currentGraph.depth + 1} Nested Graph
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                      <strong>Leaf Status Node:</strong> Only statuses with <code className="font-mono">state: DOWNLOADED</code> can nest Level {currentGraph.depth + 1} fractal sub-graphs.
                    </div>
                  )}
                </div>
              </>
            )}

            {selectedEdge && (
              <>
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Transition Edge Properties
                  </span>
                  <button
                    onClick={() => {
                      commitCurrentLevel(
                        nodes,
                        edges.filter((e) => e.id !== selectedEdge.id),
                      );
                      setSelectedEdgeId(null);
                    }}
                    className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {(() => {
                  const src = nodes.find((n) => n.id === selectedEdge.from);
                  const dst = nodes.find((n) => n.id === selectedEdge.to);
                  const validation = edgeValidations[selectedEdge.id];
                  const attachedFormDef = selectedEdge.attachedForm
                    ? activeOrg.forms.find((f) => f.id === selectedEdge.attachedForm!.formId)
                    : undefined;
                  const attachedIsBooks = Boolean(attachedFormDef?.fractalPolicy.isBooksOfAccountForm);

                  return (
                    <div className="space-y-3 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[11px] flex items-center justify-between gap-1">
                        <span className="truncate">
                          {src?.label} [{src?.state}]
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="truncate">
                          {dst?.label} [{dst?.state}]
                        </span>
                      </div>

                      {validation && !validation.valid && (
                        <div className="p-2.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-[11px] text-rose-800 dark:text-rose-200 flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <span>{validation.reason}</span>
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Transition Action Label
                        </label>
                        <input
                          value={selectedEdge.label}
                          onChange={(e) =>
                            commitCurrentLevel(
                              nodes,
                              edges.map((ed) =>
                                ed.id === selectedEdge.id ? { ...ed, label: e.target.value } : ed,
                              ),
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">From</label>
                          <select
                            value={selectedEdge.from}
                            onChange={(e) =>
                              commitCurrentLevel(
                                nodes,
                                edges.map((ed) =>
                                  ed.id === selectedEdge.id ? { ...ed, from: e.target.value } : ed,
                                ),
                              )
                            }
                            className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {nodes.map((n) => (
                              <option key={n.id} value={n.id}>
                                {n.label} [{n.state}]
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">To</label>
                          <select
                            value={selectedEdge.to}
                            onChange={(e) =>
                              commitCurrentLevel(
                                nodes,
                                edges.map((ed) =>
                                  ed.id === selectedEdge.id ? { ...ed, to: e.target.value } : ed,
                                ),
                              )
                            }
                            className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {nodes.map((n) => (
                              <option key={n.id} value={n.id}>
                                {n.label} [{n.state}]
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Attached Companion Form (StatusTransition.attachedForm) */}
                      <div className="p-3 rounded-lg bg-violet-50/50 dark:bg-violet-950/20 border border-violet-200 dark:border-violet-800/70 space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-800 dark:text-violet-300">
                          <FilePlus2 className="w-3.5 h-3.5" />
                          <span>Attached Companion Form</span>
                        </div>
                        <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          Executing this edge prompts for the attached form and atomically creates a companion entry with engine-managed <code className="font-mono">transitionOrigin</code> provenance.
                        </p>
                        <select
                          aria-label="Attached Companion Form"
                          data-testid="edge-attached-form-select"
                          value={selectedEdge.attachedForm?.formId ?? ''}
                          onChange={(e) => {
                            const nextFormId = e.target.value;
                            const targetDef = activeOrg.forms.find((f) => f.id === nextFormId);
                            const mustBeOnline = Boolean(targetDef?.fractalPolicy.isBooksOfAccountForm);
                            commitCurrentLevel(
                              nodes,
                              edges.map((ed) =>
                                ed.id === selectedEdge.id
                                  ? {
                                      ...ed,
                                      allowOffline: mustBeOnline ? false : ed.allowOffline,
                                      attachedForm: nextFormId
                                        ? {
                                            formId: nextFormId,
                                            mode: ed.attachedForm?.mode ?? 'required',
                                          }
                                        : undefined,
                                    }
                                  : ed,
                              ),
                            );
                          }}
                          className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-950"
                        >
                          <option value="">None (No companion entry)</option>
                          {activeOrg.forms
                            .filter((f) => f.id !== activeForm.id)
                            .map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                                {f.fractalPolicy.isBooksOfAccountForm ? ' (Books of Account)' : ''}
                              </option>
                            ))}
                        </select>

                        {selectedEdge.attachedForm && (
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-[10px] text-slate-500">Requirement</span>
                            <div className="inline-flex rounded-md border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900 p-0.5 text-[10px]">
                              {(['required', 'optional'] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() =>
                                    commitCurrentLevel(
                                      nodes,
                                      edges.map((ed) =>
                                        ed.id === selectedEdge.id && ed.attachedForm
                                          ? { ...ed, attachedForm: { ...ed.attachedForm, mode: m } }
                                          : ed,
                                      ),
                                    )
                                  }
                                  className={`px-2 py-0.5 rounded capitalize ${
                                    selectedEdge.attachedForm?.mode === m
                                      ? 'bg-violet-600 text-white font-medium'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {m}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {attachedIsBooks && (
                          <div
                            data-testid="books-offline-guard-notice"
                            className="p-2 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[10px] text-amber-800 dark:text-amber-200"
                          >
                            <strong>Companies Act Rule 3(1):</strong> Attached form is a Books of Account ledger — offline execution is locked to Depth-0 Primary.
                          </div>
                        )}
                      </div>

                      <label className={`flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 ${attachedIsBooks ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}>
                        <div>
                          <div className="font-medium">Allow Offline Transition</div>
                          <div className="text-[10px] text-slate-500">
                            {attachedIsBooks
                              ? 'Disabled (Books of Account attached)'
                              : 'Queue signed op-log offline'}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          disabled={attachedIsBooks}
                          checked={attachedIsBooks ? false : selectedEdge.allowOffline}
                          onChange={(e) =>
                            commitCurrentLevel(
                              nodes,
                              edges.map((ed) =>
                                ed.id === selectedEdge.id
                                  ? { ...ed, allowOffline: e.target.checked }
                                  : ed,
                              ),
                            )
                          }
                          className="accent-blue-600"
                        />
                      </label>

                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold mb-1">
                          <Webhook className="w-3.5 h-3.5 text-blue-600" />
                          <span>Attached Atomic Hooks</span>
                        </div>
                        {selectedEdge.hooks.length === 0 ? (
                          <span className="text-[11px] text-slate-400">No hooks bound to this edge.</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {selectedEdge.hooks.map((h) => (
                              <span
                                key={h}
                                className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                              >
                                {h}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}

            {!selectedNode && !selectedEdge && (
              <div className="text-xs text-slate-500 py-8 text-center">
                Select any StatusNode or directed edge on the canvas to configure its <code className="font-mono">state</code>, hooks, or nested Level {currentGraph.depth + 1} sub-graph.
              </div>
            )}
          </aside>
        )}
      </div>

      <CommitModal
        open={commitOpen}
        title="Publish Unified Status Graph to Embedded Git"
        defaultMessage={`feat(graph): update ${activeForm.technicalId} StatusNode states & nested graphs`}
        filesAffected={[`forms/${activeForm.technicalId.toLowerCase()}.textproto`]}
        onClose={() => setCommitOpen(false)}
        onConfirm={(msg) => commitStatusGraph(activeForm.id, rootStatuses, rootTransitions, msg)}
      />
    </div>
  );
};
