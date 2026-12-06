import type {
  EdgeRunStatus,
  ExecutionEvent,
  ExecutionTrace,
  NodeRunState,
  RunStatus,
  StudioEdge,
} from '../types';

export interface RunSnapshot {
  status: RunStatus;
  nodes: Record<string, NodeRunState>;
  /** Events whose timestamp is <= elapsed, in order */
  visibleEvents: ExecutionEvent[];
  /** Total length of the trace (ms) */
  duration: number;
  error?: string;
  completedSteps: number;
  totalSteps: number;
}

const emptyNode = (): NodeRunState => ({ status: 'idle', progress: 0, attempt: 0 });

export function traceDuration(trace: ExecutionTrace): number {
  return trace.events.reduce((max, e) => Math.max(max, e.t), 0);
}

/** Find the event that ends the attempt that started at `fromIndex` for a node. */
function findAttemptEnd(events: ExecutionEvent[], fromIndex: number, nodeId: string) {
  for (let i = fromIndex + 1; i < events.length; i++) {
    const e = events[i];
    if ('nodeId' in e && e.nodeId === nodeId) {
      if (e.type === 'node.completed' || e.type === 'node.failed' || e.type === 'node.retrying') return e;
    }
  }
  return undefined;
}

/**
 * Pure function: given a full trace and a point in time, compute the state of
 * every node. Because it is pure, scrubbing / replay / speed changes are free.
 */
export function deriveRunState(trace: ExecutionTrace, elapsed: number, nodeIds: string[]): RunSnapshot {
  const nodes: Record<string, NodeRunState> = {};
  nodeIds.forEach((id) => (nodes[id] = emptyNode()));

  let status: RunStatus = 'idle';
  let error: string | undefined;
  const visibleEvents: ExecutionEvent[] = [];
  const attemptStartIndex: Record<string, number> = {};

  trace.events.forEach((e, index) => {
    if (e.t > elapsed) return;
    visibleEvents.push(e);

    switch (e.type) {
      case 'execution.started':
        status = 'running';
        break;
      case 'execution.completed':
        status = 'completed';
        break;
      case 'execution.failed':
        status = 'failed';
        error = e.error;
        break;
      case 'node.started': {
        const n = (nodes[e.nodeId] ??= emptyNode());
        n.status = 'running';
        n.startedAt = e.t;
        n.attempt = e.attempt ?? 1;
        n.input = e.input;
        attemptStartIndex[e.nodeId] = index;
        break;
      }
      case 'node.retrying': {
        const n = (nodes[e.nodeId] ??= emptyNode());
        n.status = 'retrying';
        n.attempt = e.attempt;
        n.maxAttempts = e.maxAttempts;
        n.error = e.error;
        attemptStartIndex[e.nodeId] = index;
        break;
      }
      case 'node.completed': {
        const n = (nodes[e.nodeId] ??= emptyNode());
        n.status = 'success';
        n.endedAt = e.t;
        n.output = e.output;
        n.usage = e.usage;
        n.matchedBranch = e.matchedBranch;
        n.error = undefined;
        n.progress = 1;
        break;
      }
      case 'node.failed': {
        const n = (nodes[e.nodeId] ??= emptyNode());
        n.status = 'failed';
        n.endedAt = e.t;
        n.error = e.error;
        n.progress = 1;
        break;
      }
      case 'node.skipped': {
        const n = (nodes[e.nodeId] ??= emptyNode());
        n.status = 'skipped';
        n.skipReason = e.reason;
        n.startedAt = e.t;
        n.endedAt = e.t;
        break;
      }
    }
  });

  // Progress + streaming hints for nodes that are mid-flight
  Object.entries(nodes).forEach(([id, n]) => {
    if (n.status !== 'running' && n.status !== 'retrying') return;
    const startIndex = attemptStartIndex[id];
    const attemptStart = trace.events[startIndex].t;
    const end = findAttemptEnd(trace.events, startIndex, id);
    if (end) {
      const expected = Math.max(1, end.t - attemptStart);
      n.expectedDuration = expected;
      n.progress = Math.min(1, Math.max(0, (elapsed - attemptStart) / expected));
      if (end.type === 'node.completed') {
        n.streamTarget = end.output;
        n.streamUsage = end.usage;
      }
    } else {
      n.progress = 0;
    }
  });

  const totalSteps = nodeIds.length;
  const completedSteps = Object.values(nodes).filter(
    (n) => n.status === 'success' || n.status === 'skipped' || n.status === 'failed',
  ).length;

  return { status, nodes, visibleEvents, duration: traceDuration(trace), error, completedSteps, totalSteps };
}

export function deriveEdgeStatus(edge: StudioEdge, nodes: Record<string, NodeRunState>): EdgeRunStatus {
  const s = nodes[edge.source];
  const t = nodes[edge.target];
  if (!s || !t) return 'idle';

  // Router branches that weren't taken
  if (edge.sourceHandle && s.matchedBranch && s.matchedBranch !== edge.sourceHandle) return 'skipped';
  if (s.status === 'skipped' || t.status === 'skipped') return 'skipped';

  if (s.status === 'success') {
    if (t.status === 'running' || t.status === 'retrying') return 'active';
    return 'done';
  }
  return 'idle';
}

/** Characters of a text payload to reveal for a given progress (typewriter effect). */
export function partialText(text: string, progress: number): string {
  // Ease-out so streaming starts fast and settles, like token streaming.
  const eased = 1 - Math.pow(1 - progress, 1.6);
  return text.slice(0, Math.floor(text.length * eased));
}
