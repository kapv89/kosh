import {
  DataState,
  FormDefinition,
  NestedStatusGraph,
  RecordItem,
  StatusNode,
  StatusTransition,
} from '../types/kosh';

export interface ResolvedStatusSegment {
  depth: number;
  hubName: string;
  node: StatusNode;
  transitions: StatusTransition[];
  statuses: StatusNode[];
}

export interface ResolvedRecordStatus {
  segments: ResolvedStatusSegment[];
  rootNode: StatusNode;
  leafNode: StatusNode;
  /** Physical locality at Level 0 (Org Primary perspective) */
  rootState: DataState;
  /** Physical locality at the deepest active tier */
  leafState: DataState;
  /** Effective editability on this device derived strictly from status state + lease ownership */
  isEditableOnThisDevice: boolean;
  /** True if record is locked by another peer holding a DOWNLOADED status */
  isLockedByPeer: boolean;
  /** Human-readable fractal status path, e.g. "Customs Inspection / Temp Audit / Probe Reading" */
  pathLabel: string;
}

export interface AvailableTransitionOption {
  depth: number;
  hubName: string;
  edge: StatusTransition;
  fromNode: StatusNode;
  toNode: StatusNode;
  /** Physical network/locality effect of traversing this edge */
  localityEffect: string;
  /** Blocked by Rule 2 if exiting a level-n DOWNLOADED status while a nested DOWNLOADED status is active */
  blockedReason?: string;
}

/**
 * Resolves a record's hierarchical statusPath against a form's recursive StatusNode tree.
 */
export function resolveRecordStatus(
  form: FormDefinition,
  record: RecordItem,
  rootOrgName = 'Org Primary (Depth 0)',
): ResolvedRecordStatus {
  const segments: ResolvedStatusSegment[] = [];
  let currentStatuses = form.statuses;
  let currentTransitions = form.transitions;
  let currentHub = rootOrgName;

  for (let depth = 0; depth < record.statusPath.length; depth += 1) {
    const segId = record.statusPath[depth];
    const found = currentStatuses.find((s) => s.id === segId);
    if (!found) break;

    segments.push({
      depth,
      hubName: currentHub,
      node: found,
      transitions: currentTransitions,
      statuses: currentStatuses,
    });

    if (found.state === 'DOWNLOADED' && found.nestedGraph) {
      currentStatuses = found.nestedGraph.statuses;
      currentTransitions = found.nestedGraph.transitions;
      currentHub = found.nestedGraph.hubName;
    } else {
      break;
    }
  }

  // Fallback if path was empty or mismatched
  if (segments.length === 0) {
    const fallbackNode: StatusNode = form.statuses[0] ?? {
      id: 'unknown',
      label: 'Unknown',
      color: 'slate',
      state: 'DRAFT',
      editableRoles: ['Admin'],
      hookCount: 0,
      x: 60,
      y: 100,
    };
    segments.push({
      depth: 0,
      hubName: rootOrgName,
      node: fallbackNode,
      transitions: form.transitions,
      statuses: form.statuses,
    });
  }

  const rootNode = segments[0].node;
  const leafNode = segments[segments.length - 1].node;
  const hasAnyDownloaded = segments.some((s) => s.node.state === 'DOWNLOADED');
  const isLockedByPeer = hasAnyDownloaded && record.leaseHolderIsMe === false;
  const isEditableOnThisDevice =
    leafNode.state === 'DRAFT' ||
    (hasAnyDownloaded && record.leaseHolderIsMe !== false && leafNode.state !== 'DISCARDED');

  return {
    segments,
    rootNode,
    leafNode,
    rootState: rootNode.state,
    leafState: leafNode.state,
    isEditableOnThisDevice,
    isLockedByPeer,
    pathLabel: segments.map((s) => s.node.label).join(' / '),
  };
}

/**
 * Rule 1 (Graph-Authoring-Time Validation):
 * Rejects illegal state transitions when defining edges between StatusNodes.
 */
export function validateStateTransitionEdge(
  fromState: DataState,
  toState: DataState,
): { valid: boolean; reason?: string } {
  if (fromState === 'UPLOADED' && toState === 'DRAFT') {
    return {
      valid: false,
      reason: 'Illegal state jump (UPLOADED → DRAFT): Published records cannot regress to local-only DRAFT.',
    };
  }
  if (fromState === 'DOWNLOADED' && toState === 'DRAFT') {
    return {
      valid: false,
      reason: 'Illegal state jump (DOWNLOADED → DRAFT): Leased records must upload back (→ UPLOADED) or discard.',
    };
  }
  if (fromState === 'DISCARDED' && toState !== 'DISCARDED') {
    return {
      valid: false,
      reason: 'Illegal state jump (DISCARDED → active): DISCARDED is a terminal soft-deleted state.',
    };
  }
  if (fromState === 'DRAFT' && toState === 'DOWNLOADED') {
    return {
      valid: false,
      reason: 'Illegal state jump (DRAFT → DOWNLOADED): Upload a local DRAFT to an UPLOADED status before leasing.',
    };
  }
  return { valid: true };
}

/**
 * Describes the physical network / custody action caused by transitioning between two StatusNodes.
 */
export function describeLocalityTransition(from: DataState, to: DataState, depth: number): string {
  const tierLabel = depth === 0 ? 'Org Primary' : `Level ${depth} Sub-Primary`;
  if (from === 'DRAFT' && to === 'UPLOADED') {
    return `Publishes & uploads local draft to ${tierLabel}`;
  }
  if (from === 'UPLOADED' && to === 'DOWNLOADED') {
    return `Claims exclusive write lease from ${tierLabel} onto worker node`;
  }
  if (from === 'DOWNLOADED' && to === 'UPLOADED') {
    return `Uploads signed op-log, rolls up nested audit & releases lease to ${tierLabel}`;
  }
  if (to === 'DISCARDED') {
    return `Soft-discards record into ${tierLabel} archive`;
  }
  if (from === 'DOWNLOADED' && to === 'DOWNLOADED') {
    return `Transfers/advances within active write lease`;
  }
  return `Updates status in place on ${tierLabel} (${to})`;
}

/**
 * Rule 2 (Nested Roll-Up Validation):
 * Lists every outgoing transition available across the record's active status path,
 * marking parent-level exits as BLOCKED if any deeper nested status has state === 'DOWNLOADED'.
 */
export function getAvailableTransitions(
  form: FormDefinition,
  record: RecordItem,
  rootOrgName = 'Org Primary (Depth 0)',
): AvailableTransitionOption[] {
  const resolved = resolveRecordStatus(form, record, rootOrgName);
  const options: AvailableTransitionOption[] = [];

  // Iterate from deepest active segment upward so nested work comes first
  for (let i = resolved.segments.length - 1; i >= 0; i -= 1) {
    const seg = resolved.segments[i];
    const outgoing = seg.transitions.filter((t) => t.from === seg.node.id);

    // Check if any deeper segment has an active DOWNLOADED sub-lease
    const deeperDownloaded = resolved.segments
      .slice(i + 1)
      .find((child) => child.node.state === 'DOWNLOADED');

    for (const edge of outgoing) {
      const toNode = seg.statuses.find((s) => s.id === edge.to);
      if (!toNode) continue;

      let blockedReason: string | undefined;
      if (seg.node.state === 'DOWNLOADED' && deeperDownloaded) {
        blockedReason = `ERR_ACTIVE_NESTED_LEASE: Cannot exit "${seg.node.label}" [DOWNLOADED] while Level ${deeperDownloaded.depth} sub-status "${deeperDownloaded.node.label}" [DOWNLOADED] holds an active sub-lease. Complete & roll up the nested lease first.`;
      } else if (resolved.isLockedByPeer) {
        blockedReason = `Read-only: Exclusive lease currently held by ${record.leaseOwner ?? 'another peer'}.`;
      }

      options.push({
        depth: seg.depth,
        hubName: seg.hubName,
        edge,
        fromNode: seg.node,
        toNode,
        localityEffect: describeLocalityTransition(seg.node.state, toNode.state, seg.depth),
        blockedReason,
      });
    }
  }

  return options;
}

/**
 * Helper to look up a nested graph at a given drill-down path of status IDs inside Status Graph Editor.
 */
export function getGraphAtDrillPath(
  form: FormDefinition,
  drillPath: string[],
  rootOrgName: string,
): {
  depth: number;
  hubName: string;
  statuses: StatusNode[];
  transitions: StatusTransition[];
  breadcrumbs: Array<{ id: string | null; label: string; depth: number }>;
} {
  const breadcrumbs: Array<{ id: string | null; label: string; depth: number }> = [
    { id: null, label: `Level 0 · ${form.name}`, depth: 0 },
  ];

  let statuses = form.statuses;
  let transitions = form.transitions;
  let hubName = rootOrgName;
  let depth = 0;

  for (const statusId of drillPath) {
    const node = statuses.find((s) => s.id === statusId);
    if (!node || node.state !== 'DOWNLOADED' || !node.nestedGraph) break;
    depth += 1;
    breadcrumbs.push({ id: node.id, label: `Level ${depth} · ${node.label}`, depth });
    statuses = node.nestedGraph.statuses;
    transitions = node.nestedGraph.transitions;
    hubName = node.nestedGraph.hubName;
  }

  return { depth, hubName, statuses, transitions, breadcrumbs };
}

/**
 * Immutably updates the statuses & transitions at a given drillPath inside a FormDefinition's recursive status tree.
 */
export function updateGraphAtDrillPath(
  rootStatuses: StatusNode[],
  rootTransitions: StatusTransition[],
  drillPath: string[],
  nextStatuses: StatusNode[],
  nextTransitions: StatusTransition[],
): { statuses: StatusNode[]; transitions: StatusTransition[] } {
  if (drillPath.length === 0) {
    return { statuses: nextStatuses, transitions: nextTransitions };
  }

  const [head, ...rest] = drillPath;
  const updatedStatuses = rootStatuses.map((node) => {
    if (node.id !== head || !node.nestedGraph) return node;
    const childResult = updateGraphAtDrillPath(
      node.nestedGraph.statuses,
      node.nestedGraph.transitions,
      rest,
      nextStatuses,
      nextTransitions,
    );
    const updatedNested: NestedStatusGraph = {
      ...node.nestedGraph,
      statuses: childResult.statuses,
      transitions: childResult.transitions,
    };
    return { ...node, nestedGraph: updatedNested };
  });

  return { statuses: updatedStatuses, transitions: rootTransitions };
}

/**
 * Computes maximum nested fractal depth configured in a form's status graph.
 */
export function getMaxConfiguredGraphDepth(statuses: StatusNode[], currentDepth = 0): number {
  let max = currentDepth;
  for (const s of statuses) {
    if (s.state === 'DOWNLOADED' && s.nestedGraph) {
      max = Math.max(max, getMaxConfiguredGraphDepth(s.nestedGraph.statuses, currentDepth + 1));
    }
  }
  return max;
}
