import { runScripts, validate, workflows } from '../data';
import type {
  ActionSubmissionDto,
  EdgeStateDto,
  NodeStateDto,
  NodeStatusDto,
  PendingActionDto,
  RunScriptDto,
  RunStateDto,
  RunStatusDto,
  WorkflowDto,
  WorkflowEdgeDto,
} from '../data/schemas/types';

/**
 * In-browser mock of the workflow API (see schema.ts for the contract).
 * A tiny run engine moves each run forward in time whenever its state is read:
 * steps start when their inputs are ready, routers pick their scripted branch,
 * approvals and first-attempt failures pause the step until someone acts.
 * Swap these functions for real fetch() calls; the screens only use the DTOs.
 */

const LATENCY_MS = 220;
const delay = <T,>(value: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(value)), LATENCY_MS));
const iso = (ms: number) => new Date(ms).toISOString();

interface NodeInternal {
  status: NodeStatusDto;
  start?: number;
  end?: number;
  attempt: number;
  output?: unknown;
  error?: string;
  selectedBranch?: string;
  action?: PendingActionDto;
  /** The scripted approval or failure for this node was dealt with */
  resolved?: boolean;
}

interface ServerRun {
  id: string;
  workflow: WorkflowDto;
  script: RunScriptDto;
  startedAt: number;
  failed: boolean;
  nodes: Record<string, NodeInternal>;
}

const runs = new Map<string, ServerRun>();
const latestRunOf = new Map<string, string>();
let runSeq = 1000;

/** Workflow definitions come from data/workflows/*.json, run scripts from data/runs/*.json */
function find(workflowId: string) {
  const workflow = workflows.find((w) => w.id === workflowId);
  if (!workflow) throw new Error(`404: workflow ${workflowId} not found`);
  const script = runScripts.find((r) => r.workflowId === workflowId) ?? { workflowId, startOffsetMs: 0, durations: {} };
  return { workflow, script };
}

function createRun(workflowId: string, startedAt: number): ServerRun {
  const { workflow, script } = find(workflowId);
  const run: ServerRun = {
    id: `run_${++runSeq}`,
    workflow,
    script,
    startedAt,
    failed: false,
    nodes: Object.fromEntries(workflow.nodes.map((n) => [n.id, { status: 'pending', attempt: 0 } as NodeInternal])),
  };
  runs.set(run.id, run);
  latestRunOf.set(workflowId, run.id);
  return run;
}

/* ------------------------------ run engine ------------------------------ */

const isLive = (run: ServerRun, e: WorkflowEdgeDto): boolean | undefined => {
  const s = run.nodes[e.source];
  if (s.status === 'skipped') return false;
  if (s.status === 'succeeded') return !e.sourceBranch || s.selectedBranch === e.sourceBranch;
  return undefined; // not decided yet
};

function startNode(n: NodeInternal, at: number) {
  n.status = 'running';
  n.start = at;
  n.attempt += 1;
}

function succeed(run: ServerRun, id: string, at: number) {
  const n = run.nodes[id];
  n.status = 'succeeded';
  n.end = at;
  n.action = undefined;
  n.output = run.script.outputs?.[id] ?? n.output ?? { ok: true };
  const decision = run.script.decisions?.[id];
  if (decision) n.selectedBranch = decision;
}

/** Move the run forward to `now`. Loops so a long gap is caught up in one call. */
function advance(run: ServerRun, now: number) {
  const { workflow, script } = run;
  let changed = true;
  while (changed && !run.failed) {
    changed = false;
    for (const def of workflow.nodes) {
      const n = run.nodes[def.id];
      if (n.status === 'pending') {
        const incoming = workflow.edges.filter((e) => e.target === def.id);
        if (!incoming.length) {
          startNode(n, run.startedAt);
          changed = true;
          continue;
        }
        const live = incoming.map((e) => isLive(run, e));
        if (live.some((x) => x === undefined)) continue;
        const readyAt = Math.max(...incoming.map((e) => run.nodes[e.source].end ?? run.startedAt));
        if (!live.some(Boolean)) {
          n.status = 'skipped';
          n.end = readyAt;
          changed = true;
        } else if (readyAt <= now) {
          startNode(n, readyAt);
          changed = true;
        }
      } else if (n.status === 'running') {
        const doneAt = n.start! + (script.durations[def.id] ?? 1000);
        if (doneAt > now) continue;
        const failure = script.failures?.[def.id];
        const approval = script.approvals?.[def.id];
        if (failure && !n.resolved) {
          n.status = 'waiting';
          n.error = failure;
          n.action = {
            id: `act_${def.id}_${n.attempt}`,
            kind: 'error',
            title: `${def.title} failed: retry or skip?`,
            description: failure,
            assignee: 'Workflow owner',
            requestedAt: iso(doneAt),
            options: [
              { id: 'retry', label: 'Retry step', intent: 'primary' },
              { id: 'skip', label: 'Skip step', intent: 'neutral' },
            ],
          };
        } else if (approval && !n.resolved) {
          n.status = 'waiting';
          n.action = { ...approval, id: `act_${def.id}`, requestedAt: iso(doneAt) };
        } else {
          succeed(run, def.id, doneAt);
        }
        changed = true;
      }
    }
  }
}

function runStatus(run: ServerRun): RunStatusDto {
  const all = Object.values(run.nodes);
  if (run.failed) return 'failed';
  if (all.some((n) => n.status === 'waiting')) return 'waiting';
  if (all.every((n) => n.status === 'succeeded' || n.status === 'skipped')) return 'completed';
  return 'running';
}

function toDto(run: ServerRun, now: number): RunStateDto {
  const status = runStatus(run);
  const nodes: Record<string, NodeStateDto> = {};
  for (const [id, n] of Object.entries(run.nodes)) {
    const dur = run.script.durations[id] ?? 1000;
    nodes[id] = {
      status: n.status,
      startedAt: n.start !== undefined ? iso(n.start) : undefined,
      finishedAt: n.end !== undefined && n.status !== 'waiting' ? iso(n.end) : undefined,
      attempt: n.attempt || undefined,
      progress: n.status === 'running' ? Math.min(1, (now - n.start!) / dur) : undefined,
      output: n.status === 'succeeded' ? n.output : undefined,
      error: n.error,
      selectedBranch: n.selectedBranch,
      pendingAction: n.status === 'waiting' ? n.action : undefined,
    };
  }
  const edges: Record<string, EdgeStateDto> = {};
  for (const e of run.workflow.edges) {
    const live = isLive(run, e);
    const target = run.nodes[e.target].status;
    edges[e.id] =
      live === false
        ? { status: 'skipped' }
        : live
          ? { status: target === 'running' || target === 'waiting' ? 'active' : 'traversed', itemCount: 1 }
          : { status: 'idle' };
  }
  const ends = Object.values(run.nodes).map((n) => n.end ?? 0);
  return {
    runId: run.id,
    workflowId: run.workflow.id,
    status,
    startedAt: iso(run.startedAt),
    updatedAt: iso(now),
    finishedAt: status === 'completed' || status === 'failed' ? iso(Math.max(...ends)) : undefined,
    nodes,
    edges,
  };
}

function read(run: ServerRun) {
  const now = Date.now();
  advance(run, now);
  return respond(toDto(run, now));
}

/** Every response is checked against data/schemas/run-state.schema.json, like a contract test. */
const respond = (state: RunStateDto) => validate<RunStateDto>('run-state.schema.json', JSON.parse(JSON.stringify(state)), 'run state');

/* ------------------------------ endpoints ------------------------------ */

/** GET /api/workflows/:id */
export function getWorkflow(workflowId: string): Promise<WorkflowDto> {
  return delay(find(workflowId).workflow);
}

/** GET /api/workflows/:id/runs/latest (creates a mid-way demo run the first time) */
export function getLatestRun(workflowId: string): Promise<RunStateDto> {
  const id = latestRunOf.get(workflowId);
  const run = id ? runs.get(id)! : createRun(workflowId, Date.now() - find(workflowId).script.startOffsetMs);
  return delay(read(run));
}

/** GET /api/runs/:runId/state */
export function getRunState(runId: string): Promise<RunStateDto> {
  const run = runs.get(runId);
  if (!run) return Promise.reject(new Error(`404: run ${runId} not found`));
  return delay(read(run));
}

/** POST /api/workflows/:id/runs */
export function startRun(workflowId: string): Promise<RunStateDto> {
  return delay(read(createRun(workflowId, Date.now())));
}

/** POST /api/runs/:runId/actions/:actionId */
export function submitAction(runId: string, actionId: string, body: ActionSubmissionDto): Promise<RunStateDto> {
  const run = runs.get(runId);
  if (!run) return Promise.reject(new Error(`404: run ${runId} not found`));
  const now = Date.now();
  advance(run, now);
  const entry = Object.entries(run.nodes).find(([, n]) => n.status === 'waiting' && n.action?.id === actionId);
  if (!entry) return Promise.reject(new Error('409: this action was already handled'));
  const [nodeId, n] = entry;
  const action = n.action!;
  n.resolved = true;

  if (action.kind === 'error') {
    n.error = undefined;
    n.action = undefined;
    if (body.optionId === 'retry') startNode(n, now);
    else {
      n.status = 'skipped';
      n.end = now;
    }
  } else if (body.optionId === 'approve') {
    n.output = { decision: 'approved', by: action.assignee, ...body.values };
    succeed(run, nodeId, now);
    n.output = { decision: 'approved', by: action.assignee, ...body.values };
  } else {
    // Rejected: the step fails and the rest of the run is cancelled
    n.status = 'failed';
    n.end = now;
    n.action = undefined;
    n.error = `Rejected by ${action.assignee ?? 'reviewer'}${body.values?.comment || body.values?.note ? `: “${body.values.comment || body.values.note}”` : ''}`;
    run.failed = true;
    for (const other of Object.values(run.nodes)) {
      if (other.status === 'pending' || other.status === 'running' || other.status === 'waiting') {
        other.status = 'skipped';
        other.end = now;
        other.action = undefined;
      }
    }
  }
  advance(run, now);
  return delay(respond(toDto(run, now)));
}
