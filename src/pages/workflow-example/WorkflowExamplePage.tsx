import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import RefreshIcon from '@mui/icons-material/Refresh';
import {
  Alert,
  Button,
  Chip,
  CircularProgress,
  FormControlLabel,
  IconButton,
  LinearProgress,
  Snackbar,
  Switch,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
} from '@mui/material';
import { ReactFlowProvider, useNodesState, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { estimateSize, toCanvasGraph, toSnapshot } from '../../api/mappers';
import * as api from '../../api/mockApi';
import type { NodeStateDto, PendingActionDto, RunStateDto, WorkflowDto } from '../../data/schemas/types';
import {
  Canvas,
  formatDuration,
  NodeIcon,
  PayloadView,
  relativeTime,
  RunBadge,
  StatusChip,
  StudioContext,
  useFocusNode,
  type StudioContextValue,
  type StudioEdge,
  type StudioNode,
} from '../../features/workflow';
import '../../features/workflow/workflow.less';
import { useUiStore } from '../../store/uiStore';
import './workflow-example.less';

export type PositionSource = 'api' | 'layout';
type Engine = 'elk' | 'dagre';

const POLL_MS = 1000;

interface ExampleProps {
  workflowId: string;
  /** 'api': use the positions the server stores. 'layout': the server sends none, a layout engine computes them. */
  positions: PositionSource;
}

/**
 * Workflow example screens. The definition, every node's and edge's state, and pending
 * actions come from the (mock) API; the page polls the run state once a second.
 */
export default function WorkflowExamplePage(props: ExampleProps) {
  return (
    <ReactFlowProvider key={props.workflowId}>
      <ExampleInner {...props} />
    </ReactFlowProvider>
  );
}

function ExampleInner({ workflowId, positions }: ExampleProps) {
  const theme = useUiStore((s) => s.theme);
  const { fitView } = useReactFlow();
  const focusNode = useFocusNode();

  const [workflow, setWorkflow] = useState<WorkflowDto | null>(null);
  const [run, setRun] = useState<RunStateDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  // Follow: keep the running / waiting steps in view; zooms out to the whole graph when the run ends
  const [follow, setFollow] = useState(true);
  const [engine, setEngine] = useState<Engine>('elk');
  const [layoutInfo, setLayoutInfo] = useState<string>('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [tab, setTab] = useState<'state' | 'json'>('state');
  const [toast, setToast] = useState<string | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<StudioNode>([]);
  const runRef = useRef(run);
  runRef.current = run;
  const followRef = useRef(follow);
  followRef.current = follow;
  const [edges, setEdges] = useState<StudioEdge[]>([]);

  /* ------------------------------- load ------------------------------- */
  useEffect(() => {
    let cancelled = false;
    Promise.all([api.getWorkflow(workflowId), api.getLatestRun(workflowId)])
      .then(([wf, r]) => {
        if (cancelled) return;
        setWorkflow(wf);
        setRun(r);
      })
      .catch((e: Error) => setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [workflowId]);

  /* -------------------- positions: API or layout engine -------------------- */
  useEffect(() => {
    if (!workflow) return;
    let cancelled = false;
    const graph = toCanvasGraph(workflow);
    (async () => {
      let laidOut = graph.nodes;
      if (positions === 'layout') {
        const t = performance.now();
        // Sizes are estimated: the nodes are not on screen yet, so React Flow hasn't measured them.
        const sized = graph.nodes.map((n) => ({ ...n, measured: estimateSize(n) }));
        const out =
          engine === 'elk'
            ? await (await import('../../features/workflow/engine/layout')).layoutWithElk(sized, graph.edges)
            : await (await import('../../features/workflow/engine/layoutDagre')).layoutWithDagre(sized, graph.edges);
        laidOut = out.map(({ measured: _m, ...n }) => n);
        setLayoutInfo(`${engine === 'elk' ? 'ELK' : 'dagre'} · ${Math.round(performance.now() - t)} ms`);
      }
      if (cancelled) return;
      setNodes(laidOut);
      setEdges(graph.edges);
      // First view: zoom to the step that is running or waiting (when following), else show everything
      setTimeout(() => {
        const busy = Object.entries(runRef.current?.nodes ?? {}).find(([, st]) => st.status === 'waiting' || st.status === 'running');
        if (followRef.current && busy) focusNode(busy[0], 0.85);
        else fitView({ padding: 0.1, maxZoom: 1, duration: 400 });
      }, 120);
    })();
    return () => {
      cancelled = true;
    };
  }, [workflow, positions, engine, setNodes, fitView, focusNode]);

  /* ------------------------------ polling ------------------------------ */
  const finished = run?.status === 'completed' || run?.status === 'failed';
  useEffect(() => {
    if (!run || !live || finished) return;
    const t = setInterval(() => {
      api.getRunState(run.runId).then(setRun).catch((e: Error) => setError(e.message));
    }, POLL_MS);
    return () => clearInterval(t);
  }, [run?.runId, live, finished]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = () => run && api.getRunState(run.runId).then(setRun);
  const newRun = () =>
    api.startRun(workflowId).then((r) => {
      setRun(r);
      setSelectedNodeId(null);
      setLive(true);
      setToast(`Started ${r.runId}`);
    });

  const act = useCallback(
    async (action: PendingActionDto, optionId: string, values: Record<string, string>) => {
      if (!run) return;
      try {
        const next = await api.submitAction(run.runId, action.id, { optionId, values });
        setRun(next);
        setToast(`${action.options.find((o) => o.id === optionId)?.label ?? 'Done'}: sent to the API`);
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [run],
  );

  /* ------------------------------ context ------------------------------ */
  const mapped = useMemo(() => (run ? toSnapshot(run) : null), [run]);
  const ctx: StudioContextValue | null = useMemo(
    () =>
      mapped && run
        ? {
            snapshot: mapped.snapshot,
            edgeStatuses: mapped.edgeStatuses,
            // running chips show time since the step started
            elapsed: Date.parse(run.updatedAt) - Date.parse(run.startedAt),
            showExecution: true,
            selectedNodeId,
            selectNode: setSelectedNodeId,
          }
        : null,
    [mapped, run, selectedNodeId],
  );

  if (error) {
    return (
      <div className="example-page example-page--center">
        <Alert severity="error" action={<Button onClick={() => location.reload()}>Reload</Button>}>
          {error}
        </Alert>
      </div>
    );
  }
  if (!workflow || !run || !ctx) {
    return (
      <div className="example-page example-page--center">
        <CircularProgress size={28} />
        <span>Loading workflow from the API…</span>
      </div>
    );
  }

  const waiting = Object.entries(run.nodes).filter(([, s]) => s.status === 'waiting');
  const selectedDef = workflow.nodes.find((n) => n.id === selectedNodeId);

  return (
    <StudioContext.Provider value={ctx}>
      <div className="example-page">
        {/* ------------------------------ header ------------------------------ */}
        <header className="example-header">
          <div className="example-header__title">
            <span className="example-header__crumb">{workflow.folder} /</span>
            <h1>{workflow.name}</h1>
            <span className="example-header__version">v{workflow.version}</span>
            {positions === 'api' ? (
              <Tooltip title="Every node in GET /workflows/:id has a saved position; the canvas uses it as is.">
                <Chip size="small" variant="outlined" color="secondary" label="Positions: from the API" />
              </Tooltip>
            ) : (
              <>
                <Tooltip title="GET /workflows/:id has no positions, so a layout engine computes them in the browser.">
                  <Chip size="small" variant="outlined" color="secondary" icon={<AccountTreeOutlinedIcon />} label={`Positions: computed${layoutInfo ? ` · ${layoutInfo}` : ''}`} />
                </Tooltip>
                <ToggleButtonGroup size="small" exclusive value={engine} onChange={(_, v) => v && setEngine(v)} aria-label="Layout engine">
                  <ToggleButton value="elk">ELK</ToggleButton>
                  <ToggleButton value="dagre">dagre</ToggleButton>
                </ToggleButtonGroup>
              </>
            )}
          </div>
          <div className="example-header__actions">
            <RunBadge status={mapped!.snapshot.status} />
            <span className="example-header__run">{run.runId}</span>
            <FormControlLabel
              className="example-header__live"
              control={<Switch size="small" checked={live && !finished} disabled={finished} onChange={(e) => setLive(e.target.checked)} />}
              label={finished ? 'Finished' : live ? 'Live' : 'Paused'}
            />
            <Tooltip title="Fetch the run state now">
              <IconButton onClick={refresh} aria-label="Refresh">
                <RefreshIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Button variant="contained" startIcon={<PlayArrowRoundedIcon />} onClick={newRun}>
              Start new run
            </Button>
          </div>
        </header>
        <LinearProgress
          className="example-progress"
          variant="determinate"
          color={run.status === 'failed' ? 'error' : run.status === 'waiting' ? 'warning' : 'primary'}
          value={(mapped!.snapshot.completedSteps / mapped!.snapshot.totalSteps) * 100}
        />

        {/* ------------------------------- body ------------------------------- */}
        <div className="example-body">
          <div className="ws-root example-stage" data-theme={theme}>
            <Canvas
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={() => undefined}
              onAddNode={() => undefined}
              editable={false}
              follow={follow}
              setFollow={setFollow}
              theme={theme}
              runKey={run.runId}
            />
          </div>

          <aside className="example-panel">
            <Tabs value={tab} onChange={(_, v) => setTab(v)} className="example-panel__tabs">
              <Tab value="state" label={waiting.length ? `Run state · ${waiting.length} to do` : 'Run state'} />
              <Tab value="json" label="API response" />
            </Tabs>
            <div className="example-panel__scroll">
              {tab === 'json' ? (
                <ApiJson workflow={workflow} run={run} />
              ) : selectedDef ? (
                <NodeState
                  key={selectedDef.id}
                  nodeId={selectedDef.id}
                  run={run}
                  workflow={workflow}
                  onBack={() => setSelectedNodeId(null)}
                  onAct={act}
                />
              ) : (
                <RunOverview run={run} workflow={workflow} onOpen={setSelectedNodeId} onAct={act} />
              )}
            </div>
          </aside>
        </div>

        <Snackbar open={Boolean(toast)} autoHideDuration={2500} onClose={() => setToast(null)} message={toast} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
      </div>
    </StudioContext.Provider>
  );
}

/* -------------------------------------------------------------------------- */
/* Right panel sections                                                        */
/* -------------------------------------------------------------------------- */

type ActFn = (action: PendingActionDto, optionId: string, values: Record<string, string>) => Promise<void>;

const STATUS_TEXT: Record<NodeStateDto['status'], string> = {
  pending: 'Pending',
  running: 'Running',
  waiting: 'Waiting for action',
  succeeded: 'Succeeded',
  failed: 'Failed',
  skipped: 'Skipped',
};

function RunOverview({ run, workflow, onOpen, onAct }: { run: RunStateDto; workflow: WorkflowDto; onOpen: (id: string) => void; onAct: ActFn }) {
  const focus = useFocusNode();
  const waiting = workflow.nodes.filter((n) => run.nodes[n.id]?.status === 'waiting');
  const open = (id: string) => {
    onOpen(id);
    focus(id);
  };

  return (
    <>
      <section className="example-section">
        <div className="example-stats">
          <div>
            <span>Started</span>
            <strong>{relativeTime(Date.parse(run.startedAt))}</strong>
          </div>
          <div>
            <span>Duration</span>
            <strong>{formatDuration(Date.parse(run.finishedAt ?? run.updatedAt) - Date.parse(run.startedAt))}</strong>
          </div>
          <div>
            <span>Updated</span>
            <strong>{new Date(run.updatedAt).toLocaleTimeString()}</strong>
          </div>
        </div>
      </section>

      {waiting.length > 0 && (
        <section className="example-section">
          <div className="example-label">Needs your action</div>
          {waiting.map((n) => (
            <ActionCard key={n.id} action={run.nodes[n.id].pendingAction!} nodeTitle={n.title} onAct={onAct} onShow={() => open(n.id)} />
          ))}
        </section>
      )}

      <section className="example-section">
        <div className="example-label">Steps</div>
        <ul className="example-steps">
          {workflow.nodes.map((n) => {
            const s = run.nodes[n.id];
            return (
              <li key={n.id}>
                <button onClick={() => open(n.id)} className={`example-steps__item is-${s.status}`}>
                  <span className={`ws-dot ws-dot--node-${s.status === 'succeeded' ? 'success' : s.status}`} />
                  <span className="example-steps__title">{n.title}</span>
                  <span className="example-steps__status">{STATUS_TEXT[s.status]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

function NodeState({ nodeId, run, workflow, onBack, onAct }: { nodeId: string; run: RunStateDto; workflow: WorkflowDto; onBack: () => void; onAct: ActFn }) {
  const def = workflow.nodes.find((n) => n.id === nodeId)!;
  const s = run.nodes[nodeId];
  const { snapshot } = toSnapshot(run);
  const incoming = workflow.edges.filter((e) => e.target === nodeId);
  const outgoing = workflow.edges.filter((e) => e.source === nodeId);
  const dur = s.startedAt ? Date.parse(s.finishedAt ?? run.updatedAt) - Date.parse(s.startedAt) : undefined;

  return (
    <>
      <section className="example-section">
        <Button size="small" startIcon={<ArrowBackIcon />} onClick={onBack} className="example-back">
          Run overview
        </Button>
        <div className="example-nodehead">
          <NodeIcon icon={(def.icon as StudioNode['data']['icon']) ?? 'zap'} kind={def.type === 'approval' ? 'human' : def.type} size="lg" />
          <div>
            <h2>{def.title}</h2>
            <p>{def.description}</p>
          </div>
        </div>
        <div className="example-kv">
          <span>Status</span>
          <span>
            <StatusChip run={snapshot.nodes[nodeId]} /> {s.status === 'pending' && 'Not reached yet'}
          </span>
          <span>Started</span>
          <span>{s.startedAt ? new Date(s.startedAt).toLocaleTimeString() : '–'}</span>
          <span>Duration</span>
          <span>{dur !== undefined ? formatDuration(dur) : '–'}</span>
          <span>Attempt</span>
          <span>{s.attempt ?? '–'}</span>
          {s.selectedBranch && (
            <>
              <span>Branch taken</span>
              <span>{def.branches?.find((b) => b.id === s.selectedBranch)?.label}</span>
            </>
          )}
          <span>Edges</span>
          <span>
            {incoming.map((e) => `${e.id}: ${run.edges[e.id].status}`).join(', ') || 'none in'} → {outgoing.map((e) => `${e.id}: ${run.edges[e.id].status}`).join(', ') || 'none out'}
          </span>
        </div>
        {s.error && <Alert severity={s.status === 'failed' ? 'error' : 'warning'}>{s.error}</Alert>}
      </section>

      {s.pendingAction && (
        <section className="example-section">
          <div className="example-label">Needs your action</div>
          <ActionCard action={s.pendingAction} onAct={onAct} />
        </section>
      )}

      {s.output !== undefined && (
        <section className="example-section">
          <div className="example-label">Output</div>
          <PayloadView payload={s.output as never} />
        </section>
      )}
    </>
  );
}

/** A pending action from the API: description, optional fields, and one button per option. */
function ActionCard({ action, nodeTitle, onAct, onShow }: { action: PendingActionDto; nodeTitle?: string; onAct: ActFn; onShow?: () => void }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const missing = (action.fields ?? []).some((f) => f.required && !values[f.name]?.trim());

  return (
    <div className={`example-action example-action--${action.kind}`}>
      {nodeTitle && (
        <button className="example-action__node" onClick={onShow}>
          {nodeTitle} ↗
        </button>
      )}
      <div className="example-action__title">{action.title}</div>
      <p className="example-action__desc">{action.description}</p>
      <div className="example-action__meta">
        {action.assignee && <span>Assignee: {action.assignee}</span>}
        <span>Requested {relativeTime(Date.parse(action.requestedAt))}</span>
        {action.dueAt && <span>Due {new Date(action.dueAt).toLocaleDateString()}</span>}
      </div>
      {action.fields?.map((f) => (
        <TextField
          key={f.name}
          label={f.label}
          required={f.required}
          placeholder={f.placeholder}
          fullWidth
          multiline={f.type === 'textarea'}
          minRows={f.type === 'textarea' ? 2 : undefined}
          type={f.type === 'number' ? 'number' : 'text'}
          value={values[f.name] ?? ''}
          onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
        />
      ))}
      <div className="example-action__buttons">
        {action.options.map((o) => (
          <Button
            key={o.id}
            variant={o.intent === 'primary' ? 'contained' : 'outlined'}
            color={o.intent === 'danger' ? 'error' : o.intent === 'primary' ? 'primary' : 'inherit'}
            disabled={Boolean(busy) || (o.intent === 'primary' && missing)}
            onClick={async () => {
              setBusy(o.id);
              await onAct(action, o.id, values);
              setBusy(null);
            }}
          >
            {busy === o.id ? <CircularProgress size={16} color="inherit" /> : o.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

function ApiJson({ workflow, run }: { workflow: WorkflowDto; run: RunStateDto }) {
  return (
    <>
      <section className="example-section">
        <div className="example-endpoint">
          <b>GET</b> /api/runs/{run.runId}/state
        </div>
        <p className="example-hint">Polled every second while the run is live. Node and edge ids match the workflow below.</p>
        <PayloadView payload={run as never} />
      </section>
      <section className="example-section">
        <div className="example-endpoint">
          <b>GET</b> /api/workflows/{workflow.id}
        </div>
        <p className="example-hint">
          {workflow.nodes.every((n) => n.position) ? 'Every node has a position.' : 'No node has a position: the screen lays the graph out itself.'}
        </p>
        <PayloadView payload={workflow as never} />
      </section>
    </>
  );
}
