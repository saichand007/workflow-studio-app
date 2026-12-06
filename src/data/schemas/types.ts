/**
 * TypeScript mirror of the JSON Schemas in this folder. The JSON Schemas are the source of truth:
 * every data file is validated against them when the app loads (see ../index.ts).
 *
 * Workflow API (frontend contract):
 * Two resources:
 *   GET  /api/workflows/:workflowId            -> WorkflowDto        (the definition: nodes, edges, optional positions)
 *   GET  /api/runs/:runId/state                -> RunStateDto        (live state of every node and edge, plus pending actions)
 *   POST /api/runs/:runId/actions/:actionId    <- ActionSubmissionDto -> RunStateDto
 *   POST /api/workflows/:workflowId/runs       -> RunStateDto        (start a new run)
 *
 * The UI polls the run state. Every id in RunStateDto.nodes / .edges matches an id in WorkflowDto.
 * Times are ISO-8601 strings.
 */

/* ------------------------------------------------------------------ */
/* Definition                                                          */
/* ------------------------------------------------------------------ */

export type NodeTypeDto = 'trigger' | 'tool' | 'ai' | 'router' | 'approval' | 'output';

export interface PositionDto {
  x: number;
  y: number;
}

/** What a node shows (common.schema.json#/$defs/nodeContent). Also the shape of a Nodes Library item. */
export interface NodeContentDto {
  type: NodeTypeDto;
  title: string;
  description: string;
  /** Icon key known to the UI, e.g. "webhook", "sparkles", "userCheck" */
  icon: string;
  /** Short line shown in the node footer (model, HTTP method, …) */
  subtitle?: string;
  config?: Record<string, string | number | boolean>;
  /** Router only: outgoing branches, top to bottom */
  branches?: { id: string; label: string; rule: string }[];
}

export interface WorkflowNodeDto extends NodeContentDto {
  id: string;
  /**
   * Canvas position saved by the designer. Optional: when the server has none
   * (generated or imported workflows), the UI computes one with a layout engine.
   */
  position?: PositionDto;
}

export interface WorkflowEdgeDto {
  id: string;
  source: string;
  target: string;
  /** Router branch id the edge leaves from */
  sourceBranch?: string;
  label?: string;
}

export interface GraphDto {
  nodes: WorkflowNodeDto[];
  edges: WorkflowEdgeDto[];
}

export interface WorkflowDto extends GraphDto {
  id: string;
  name: string;
  folder: string;
  version: number;
  description: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Run state                                                           */
/* ------------------------------------------------------------------ */

export type RunStatusDto = 'queued' | 'running' | 'waiting' | 'completed' | 'failed';

/**
 * pending   – not reached yet
 * running   – executing now
 * waiting   – paused until someone acts on `pendingAction`
 * succeeded / failed / skipped – finished
 */
export type NodeStatusDto = 'pending' | 'running' | 'waiting' | 'succeeded' | 'failed' | 'skipped';

/** idle – not used yet · active – data is flowing · traversed – data went through · skipped – branch not taken */
export type EdgeStatusDto = 'idle' | 'active' | 'traversed' | 'skipped';

export interface ActionOptionDto {
  id: string;
  label: string;
  /** How the UI styles the button */
  intent: 'primary' | 'danger' | 'neutral';
}

export interface ActionFieldDto {
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'number';
  required?: boolean;
  placeholder?: string;
}

/** Something a person must do before the node can continue. */
export interface PendingActionDto {
  id: string;
  kind: 'approval' | 'input' | 'error';
  title: string;
  description: string;
  /** Who is expected to act (display only) */
  assignee?: string;
  requestedAt: string;
  dueAt?: string;
  options: ActionOptionDto[];
  fields?: ActionFieldDto[];
}

export interface NodeStateDto {
  status: NodeStatusDto;
  startedAt?: string;
  finishedAt?: string;
  attempt?: number;
  /** 0..1 when the server can tell; omitted means unknown */
  progress?: number;
  input?: unknown;
  output?: unknown;
  error?: string;
  /** Router only: the branch that was taken */
  selectedBranch?: string;
  /** Present only when status is "waiting" */
  pendingAction?: PendingActionDto;
}

export interface EdgeStateDto {
  status: EdgeStatusDto;
  /** Items that went through this edge in this run */
  itemCount?: number;
}

export interface RunStateDto {
  runId: string;
  workflowId: string;
  status: RunStatusDto;
  startedAt: string;
  updatedAt: string;
  finishedAt?: string;
  nodes: Record<string, NodeStateDto>;
  edges: Record<string, EdgeStateDto>;
}

export interface ActionSubmissionDto {
  optionId: string;
  values?: Record<string, string>;
}

/* ------------------------------------------------------------------ */
/* Mock data files (src/data)                                          */
/* ------------------------------------------------------------------ */

/** templates/*.json (template.schema.json) */
export interface TemplateDataDto extends GraphDto {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  authorId: string;
  visibility: 'public' | 'team' | 'private';
  createdAt: string;
  updatedAt: string;
  uses: number;
}

/** runs/*.json (run-script.schema.json): how the mock API plays a run */
export interface RunScriptDto {
  workflowId: string;
  startOffsetMs: number;
  durations: Record<string, number>;
  decisions?: Record<string, string>;
  failures?: Record<string, string>;
  approvals?: Record<string, Omit<PendingActionDto, 'id' | 'requestedAt'>>;
  outputs?: Record<string, unknown>;
}

/** users.json */
export interface UsersDataDto {
  currentUserId: string;
  users: { id: string; name: string; team: string }[];
}

/** docs/index.json (+ the .md file named by `file`) */
export interface DocMetaDto {
  id: string;
  title: string;
  author: string;
  updatedAt: string;
  tags: string[];
  file: string;
}

/** node-library.json */
export interface NodeLibraryDto {
  groups: { label: string; items: NodeContentDto[] }[];
}

/** navigation.json */
export interface NavItemDto {
  path: string;
  label: string;
  hint?: string;
  icon: 'accountTree' | 'hub' | 'designServices' | 'schema' | 'article';
  screen: 'example' | 'studio' | 'docs';
  props: Record<string, string>;
}

/** template-options.json */
export interface TemplateOptionsDto {
  categories: string[];
  visibility: { id: 'public' | 'team' | 'private'; label: string; help: string; icon: 'public' | 'groups' | 'lock' }[];
}
