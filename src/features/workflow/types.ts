import type { Edge, Node } from '@xyflow/react';

/* ------------------------------------------------------------------ */
/* Workflow definition                                                 */
/* ------------------------------------------------------------------ */

export type NodeKind = 'trigger' | 'tool' | 'ai' | 'router' | 'human' | 'output';

export type IconKey =
  | 'webhook'
  | 'globe'
  | 'database'
  | 'sparkles'
  | 'split'
  | 'pen'
  | 'mail'
  | 'archive'
  | 'databaseZap'
  | 'eye'
  | 'zap'
  | 'bot'
  | 'filter'
  | 'timer'
  | 'userCheck'
  | 'creditCard'
  | 'shield'
  | 'fileText'
  | 'message'
  | 'server';

export interface RouterBranch {
  /** Used as the React Flow source handle id */
  id: string;
  label: string;
  rule: string;
}

export interface StepNodeData extends Record<string, unknown> {
  kind: NodeKind;
  title: string;
  description: string;
  icon: IconKey;
  /** Short line shown in the node footer, e.g. model name or HTTP method */
  meta?: string;
  /** Static configuration shown in the inspector's Settings tab */
  config?: Record<string, string | number | boolean>;
  /** Only for router nodes */
  branches?: RouterBranch[];
  /** Free-form markdown notes, edited in the studio's properties panel */
  notes?: string;
}

export type StudioNode = Node<StepNodeData>;
export type StudioEdge = Edge;

/* ------------------------------------------------------------------ */
/* Execution trace (what a backend would stream to the UI)             */
/* ------------------------------------------------------------------ */

export type Payload = string | Record<string, unknown> | unknown[];

export interface TokenUsage {
  input: number;
  output: number;
}

export type ExecutionEvent =
  | { t: number; type: 'execution.started' }
  | { t: number; type: 'execution.completed' }
  | { t: number; type: 'execution.failed'; error: string }
  | { t: number; type: 'node.started'; nodeId: string; input?: Payload; attempt?: number }
  | {
      t: number;
      type: 'node.completed';
      nodeId: string;
      output: Payload;
      usage?: TokenUsage;
      matchedBranch?: string;
    }
  | { t: number; type: 'node.retrying'; nodeId: string; error: string; attempt: number; maxAttempts: number }
  | { t: number; type: 'node.failed'; nodeId: string; error: string }
  | { t: number; type: 'node.skipped'; nodeId: string; reason: string };

export type RunFinalStatus = 'completed' | 'failed';

export interface ExecutionTrace {
  /** Scenario key – handy for picking a trace when "Run" is clicked */
  scenario: string;
  /** Human label of what triggered the run */
  triggerLabel: string;
  events: ExecutionEvent[];
}

export interface RunRecord {
  id: string;
  startedAt: number; // epoch ms
  trace: ExecutionTrace;
}

/* ------------------------------------------------------------------ */
/* Derived, time-dependent state                                       */
/* ------------------------------------------------------------------ */

/** `waiting`: paused until a person acts (approval, input, or an error to resolve) */
export type NodeRunStatus = 'idle' | 'running' | 'retrying' | 'waiting' | 'success' | 'failed' | 'skipped';

export interface NodeRunState {
  status: NodeRunStatus;
  startedAt?: number;
  endedAt?: number;
  /** 0..1 while running; derived from the known completion time in replay mode */
  progress: number;
  /** Expected total duration of the current attempt, when known */
  expectedDuration?: number;
  attempt: number;
  maxAttempts?: number;
  input?: Payload;
  output?: Payload;
  usage?: TokenUsage;
  error?: string;
  skipReason?: string;
  matchedBranch?: string;
  /**
   * Replay only: the output this attempt will eventually produce, so the UI can
   * "stream" it while the node runs. With a live backend, feed partial tokens here.
   */
  streamTarget?: Payload;
  streamUsage?: TokenUsage;
  /** Title of the action a person must take, when status is `waiting` */
  actionTitle?: string;
}

export type EdgeRunStatus = 'idle' | 'active' | 'done' | 'skipped';

export type RunStatus = 'idle' | 'running' | 'waiting' | 'completed' | 'failed';
