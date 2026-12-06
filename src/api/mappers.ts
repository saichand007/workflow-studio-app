import type { RunSnapshot } from '../features/workflow';
import type { EdgeRunStatus, IconKey, NodeKind, NodeRunState, NodeRunStatus, RunStatus, StepNodeData, StudioEdge, StudioNode } from '../features/workflow';
import type { EdgeStatusDto, GraphDto, NodeContentDto, NodeStatusDto, NodeTypeDto, RunStateDto, RunStatusDto } from '../data/schemas/types';

/* Convert data/API DTOs (data/schemas/types.ts) into what the canvas components understand.
   Every screen builds its nodes and edges through these functions; no screen hardcodes nodes. */

const KIND: Record<NodeTypeDto, NodeKind> = { trigger: 'trigger', tool: 'tool', ai: 'ai', router: 'router', approval: 'human', output: 'output' };
const NODE_STATUS: Record<NodeStatusDto, NodeRunStatus> = {
  pending: 'idle',
  running: 'running',
  waiting: 'waiting',
  succeeded: 'success',
  failed: 'failed',
  skipped: 'skipped',
};
const EDGE_STATUS: Record<EdgeStatusDto, EdgeRunStatus> = { idle: 'idle', active: 'active', traversed: 'done', skipped: 'skipped' };
const RUN_STATUS: Record<RunStatusDto, RunStatus> = { queued: 'idle', running: 'running', waiting: 'waiting', completed: 'completed', failed: 'failed' };

/** Node content (a workflow node or a Nodes Library item) -> the data a node component renders. */
export function toNodeData(n: NodeContentDto): StepNodeData {
  const data: StepNodeData = { kind: KIND[n.type], title: n.title, description: n.description, icon: n.icon as IconKey };
  if (n.subtitle !== undefined) data.meta = n.subtitle;
  if (n.config) data.config = { ...n.config };
  if (n.branches) data.branches = n.branches.map((b) => ({ ...b }));
  return data;
}

/** React Flow component for a node type (custom node types registered in Canvas.tsx). */
export const canvasNodeType = (type: NodeTypeDto) => (type === 'router' ? 'router' : type === 'output' ? 'visualize' : 'step');

/** Workflow or template graph -> React Flow nodes and edges. Nodes without a position start at 0,0. */
export function toCanvasGraph(graph: GraphDto): { nodes: StudioNode[]; edges: StudioEdge[]; hasPositions: boolean } {
  const nodes: StudioNode[] = graph.nodes.map((n) => ({
    id: n.id,
    type: canvasNodeType(n.type),
    position: n.position ? { ...n.position } : { x: 0, y: 0 },
    data: toNodeData(n),
  }));
  const edges: StudioEdge[] = graph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceBranch, type: 'execution', label: e.label }));
  return { nodes, edges, hasPositions: graph.nodes.every((n) => n.position) };
}

/** Rough rendered size per node type, so a layout engine can run before React has measured anything. */
export function estimateSize(n: StudioNode): { width: number; height: number } {
  if (n.type === 'router') return { width: 252, height: 104 + 30 * (n.data.branches?.length ?? 2) };
  if (n.type === 'visualize') return { width: 280, height: 210 };
  return { width: 240, height: 104 };
}

/** Run state -> the snapshot the node and edge components read. Times become ms since the run started. */
export function toSnapshot(run: RunStateDto): { snapshot: RunSnapshot; edgeStatuses: Record<string, EdgeRunStatus> } {
  const t0 = Date.parse(run.startedAt);
  const rel = (iso?: string) => (iso ? Date.parse(iso) - t0 : undefined);
  const nodes: Record<string, NodeRunState> = {};
  for (const [id, s] of Object.entries(run.nodes)) {
    nodes[id] = {
      status: NODE_STATUS[s.status],
      startedAt: rel(s.startedAt),
      endedAt: rel(s.finishedAt),
      progress: s.progress ?? 0,
      // with a known progress the bar is determinate; without it, it animates indefinitely
      expectedDuration: s.progress !== undefined ? 1 : undefined,
      attempt: s.attempt ?? 0,
      input: s.input as NodeRunState['input'],
      output: s.output as NodeRunState['output'],
      error: s.error,
      matchedBranch: s.selectedBranch,
      actionTitle: s.pendingAction?.title,
    };
  }
  const states = Object.values(run.nodes);
  return {
    snapshot: {
      status: RUN_STATUS[run.status],
      nodes,
      visibleEvents: [],
      duration: 0,
      error: states.find((s) => s.status === 'failed')?.error,
      completedSteps: states.filter((s) => s.status === 'succeeded' || s.status === 'skipped' || s.status === 'failed').length,
      totalSteps: states.length,
    },
    edgeStatuses: Object.fromEntries(Object.entries(run.edges).map(([id, e]) => [id, EDGE_STATUS[e.status]])),
  };
}
