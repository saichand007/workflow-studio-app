import AddIcon from '@mui/icons-material/Add';
import AutoAwesomeMosaicOutlinedIcon from '@mui/icons-material/AutoAwesomeMosaicOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import CloseIcon from '@mui/icons-material/Close';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import PublishOutlinedIcon from '@mui/icons-material/PublishOutlined';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  InputBase,
  ListItemText,
  Menu,
  MenuItem,
  Snackbar,
  Tab,
  Tabs,
  TextField,
  Tooltip,
} from '@mui/material';
import { addEdge, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow, type OnConnect } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toNodeData } from '../../api/mappers';
import { MarkdownEditor, MarkdownViewer } from '../../components/Markdown';
import { nodeLibrary } from '../../data';
import {
  Canvas,
  deriveRunState,
  KIND_LABEL,
  NodeIcon,
  NodesLibrary,
  relativeTime,
  StudioContext,
  type LibraryGroup,
  type StepNodeData,
  type StudioContextValue,
  type StudioEdge,
  type StudioNode,
} from '../../features/workflow';
import '../../features/workflow/workflow.less';
import { useUiStore } from '../../store/uiStore';
import { cloneGraph, useWorkflowStore, type StudioDraft } from '../../store/workflowStore';
import type { WorkflowGraph } from '../../types';
import { SaveTemplateDialog, TemplateGalleryDialog, type GalleryTab } from './TemplateDialogs';
import './workflow-studio.less';

type Meta = Omit<StudioDraft, 'nodes' | 'edges' | 'savedSignature'>;

const EMPTY_TRACE = { scenario: 'none', triggerLabel: '', events: [] };

/** Nodes Library groups, built from data/node-library.json */
const LIBRARY_GROUPS: LibraryGroup[] = nodeLibrary.groups.map((g) => ({ label: g.label, items: g.items.map(toNodeData) }));
const BLANK_META: Meta = { name: 'Untitled workflow', description: '' };

/** Everything that counts as a change worth saving (not selection or measured sizes). */
function signature(meta: Meta, nodes: StudioNode[], edges: StudioEdge[]) {
  return JSON.stringify([
    meta.name,
    meta.description,
    nodes.map((n) => [n.id, Math.round(n.position.x), Math.round(n.position.y), n.data]),
    edges.map((e) => [e.source, e.sourceHandle ?? null, e.target]),
  ]);
}

export type LayoutEngine = 'elk' | 'dagre';

const LAYOUT_LABEL: Record<LayoutEngine, string> = { elk: 'ELK', dagre: 'dagre' };

/**
 * Screen 2: build a workflow on the canvas, save it, publish it as a template, or start from someone else's.
 * The same screen is mounted twice (/studio and /studio-dagre); only the auto-layout engine differs.
 * Saved workflows and templates are shared between them; each keeps its own unsaved canvas.
 */
interface StudioProps {
  layout?: LayoutEngine;
  /** Template behind the empty canvas' "Load the example" button (set in data/navigation.json) */
  starterTemplateId?: string;
}

export default function WorkflowStudioPage({ layout = 'elk', starterTemplateId }: StudioProps) {
  return (
    <ReactFlowProvider key={layout}>
      <StudioEditor layout={layout} starterTemplateId={starterTemplateId} />
    </ReactFlowProvider>
  );
}

function StudioEditor({ layout, starterTemplateId }: { layout: LayoutEngine; starterTemplateId?: string }) {
  const theme = useUiStore((s) => s.theme);
  const store = useWorkflowStore();
  const { fitView } = useReactFlow();
  const [searchParams, setSearchParams] = useSearchParams();

  /* ----------------------------- canvas state ----------------------------- */
  const initial = useRef(store.drafts[layout]).current;
  const [meta, setMeta] = useState<Meta>(() => (initial ? { workflowId: initial.workflowId, name: initial.name, description: initial.description, fromTemplateId: initial.fromTemplateId } : BLANK_META));
  const [nodes, setNodes, onNodesChange] = useNodesState<StudioNode>(initial?.nodes ?? []);
  const [edges, setEdges, onEdgesChange] = useEdgesState<StudioEdge>(initial?.edges ?? []);
  const [savedSig, setSavedSig] = useState(() => initial?.savedSignature ?? signature(BLANK_META, [], []));
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  // The library starts open on an empty canvas; on a loaded graph it would hide the left of the workflow.
  const [libraryOpen, setLibraryOpen] = useState(() => !initial?.nodes.length);

  const sig = useMemo(() => signature(meta, nodes, edges), [meta, nodes, edges]);
  const dirty = sig !== savedSig;

  /* -------------------------------- dialogs ------------------------------- */
  const [gallery, setGallery] = useState<{ open: boolean; tab: GalleryTab }>({ open: false, tab: 'all' });
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<HTMLElement | null>(null);
  const [pending, setPending] = useState<{ label: string; run: () => void } | null>(null);
  const [toast, setToast] = useState<{ text: string; action?: 'templates' } | null>(null);

  // Keep the canvas in the store, so switching screens (or reloading) doesn't lose work.
  useEffect(() => {
    const t = setTimeout(() => store.setDraft(layout, { ...meta, ...cloneGraph({ nodes, edges }), savedSignature: savedSig }), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, nodes, edges, savedSig]);

  const loadGraph = useCallback(
    (g: WorkflowGraph, m: Meta) => {
      setNodes(g.nodes);
      setEdges(g.edges);
      setMeta(m);
      setSelectedNodeId(null);
      setSavedSig(signature(m, g.nodes, g.edges));
      setLibraryOpen(g.nodes.length === 0);
      setTimeout(() => fitView({ padding: 0.15, maxZoom: 1, duration: 400 }), 60);
    },
    [setNodes, setEdges, fitView],
  );

  /** Ask before replacing a canvas that has unsaved changes. */
  const guarded = useCallback(
    (label: string, run: () => void) => (dirty && nodes.length ? setPending({ label, run }) : run()),
    [dirty, nodes.length],
  );

  const startFromTemplate = useCallback(
    (id: string) => {
      const tpl = store.templates.find((t) => t.id === id);
      if (!tpl) return;
      guarded(`load “${tpl.name}”`, () => {
        const g = store.applyTemplate(id)!;
        loadGraph(g, { name: tpl.name, description: tpl.description, fromTemplateId: tpl.id });
        setGallery((s) => ({ ...s, open: false }));
        setToast({ text: `Started from “${tpl.name}”. Changes won’t affect the template.` });
      });
    },
    [store, guarded, loadGraph],
  );

  // /studio?template=<id> (used by "Open in Studio" on the example screen)
  useEffect(() => {
    const id = searchParams.get('template');
    if (!id) return;
    setSearchParams({}, { replace: true });
    startFromTemplate(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = useCallback(() => {
    if (!nodes.length) return setToast({ text: 'Add at least one node before saving.' });
    const saved = store.saveWorkflow({ id: meta.workflowId, name: meta.name.trim() || 'Untitled workflow', description: meta.description, fromTemplateId: meta.fromTemplateId, nodes, edges });
    const m = { ...meta, workflowId: saved.id, name: saved.name };
    setMeta(m);
    setSavedSig(signature(m, nodes, edges));
    setToast({ text: `Saved “${saved.name}”.` });
  }, [store, meta, nodes, edges]);

  // Ctrl/Cmd + S saves
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  /* ---------------------------- graph editing ----------------------------- */
  const onAddNode = useCallback((n: StudioNode) => {
    setNodes((ns) => [...ns, n]);
    setSelectedNodeId(n.id);
  }, [setNodes]);

  const onConnect: OnConnect = useCallback(
    (c) => setEdges((es) => addEdge<StudioEdge>({ ...c, type: 'execution', id: `e-${c.source}-${c.sourceHandle ?? 'out'}-${c.target}` }, es)),
    [setEdges],
  );

  const graphRef = useRef({ nodes, edges });
  graphRef.current = { nodes, edges };
  const onAutoLayout = useCallback(async () => {
    const { nodes: ns, edges: es } = graphRef.current;
    // Layout engines load the first time someone presses Auto-layout (ELK alone is ~1.4 MB)
    if (layout === 'dagre') {
      const { layoutWithDagre } = await import('../../features/workflow/engine/layoutDagre');
      setNodes(await layoutWithDagre(ns, es));
    } else {
      const { layoutWithElk } = await import('../../features/workflow/engine/layout');
      setNodes(await layoutWithElk(ns, es));
    }
  }, [setNodes, layout]);

  const updateNode = useCallback(
    (id: string, patch: Partial<StepNodeData>) => setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n))),
    [setNodes],
  );

  const deleteNode = useCallback(
    (id: string) => {
      setNodes((ns) => ns.filter((n) => n.id !== id));
      setEdges((es) => es.filter((e) => e.source !== id && e.target !== id));
      setSelectedNodeId(null);
    },
    [setNodes, setEdges],
  );

  const duplicateNode = useCallback(
    (id: string) => {
      const src = nodes.find((n) => n.id === id);
      if (!src) return;
      const copy: StudioNode = {
        id: `${src.id}-copy-${Date.now().toString(36)}`,
        type: src.type,
        position: { x: src.position.x + 40, y: src.position.y + 40 },
        data: { ...structuredClone(src.data), title: `${src.data.title} (copy)` },
      };
      onAddNode(copy);
    },
    [nodes, onAddNode],
  );

  /** Removing a router branch also removes the edges leaving from it. */
  const removeBranchEdges = useCallback(
    (nodeId: string, branchId: string) => setEdges((es) => es.filter((e) => !(e.source === nodeId && e.sourceHandle === branchId))),
    [setEdges],
  );

  /* ------------------------------- context -------------------------------- */
  const nodeIds = useMemo(() => nodes.map((n) => n.id), [nodes]);
  const snapshot = useMemo(() => deriveRunState(EMPTY_TRACE, 0, nodeIds), [nodeIds]);
  const ctx: StudioContextValue = useMemo(
    () => ({ snapshot, edgeStatuses: {}, elapsed: 0, showExecution: false, selectedNodeId, selectNode: setSelectedNodeId }),
    [snapshot, selectedNodeId],
  );

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const fromTemplate = meta.fromTemplateId ? store.templates.find((t) => t.id === meta.fromTemplateId) : undefined;

  return (
    <StudioContext.Provider value={ctx}>
      <div className="studio-page">
        {/* ------------------------------ toolbar ------------------------------ */}
        <header className="studio-toolbar">
          <div className="studio-toolbar__left">
            <InputBase
              className="studio-toolbar__name"
              value={meta.name}
              onChange={(e) => setMeta((m) => ({ ...m, name: e.target.value }))}
              inputProps={{ 'aria-label': 'Workflow name', size: Math.max(8, meta.name.length) }}
            />
            {dirty ? (
              <Chip size="small" color="warning" variant="outlined" label="Unsaved changes" />
            ) : (
              <Chip size="small" variant="outlined" label={meta.workflowId ? 'Saved' : 'Draft'} />
            )}
            <Tooltip title={`Auto-layout on this screen uses ${layout === 'elk' ? 'elkjs (EPL-2.0)' : '@dagrejs/dagre (MIT)'}`}>
              <Chip size="small" color="secondary" variant="outlined" label={`Layout: ${LAYOUT_LABEL[layout]}`} />
            </Tooltip>
            {fromTemplate && <Chip size="small" className="studio-toolbar__from" label={`From template: ${fromTemplate.name}`} />}
          </div>
          <div className="studio-toolbar__right">
            <Button startIcon={<AddIcon />} color="inherit" onClick={() => guarded('start a new workflow', () => loadGraph({ nodes: [], edges: [] }, BLANK_META))}>
              New
            </Button>
            <Button startIcon={<FolderOpenOutlinedIcon />} color="inherit" onClick={(e) => setOpenMenu(e.currentTarget)}>
              Open
            </Button>
            <Button startIcon={<AutoAwesomeMosaicOutlinedIcon />} variant="outlined" onClick={() => setGallery({ open: true, tab: 'all' })}>
              Templates
            </Button>
            <Divider orientation="vertical" flexItem className="studio-toolbar__divider" />
            <Tooltip title="Save (Ctrl/⌘ + S)">
              <Button startIcon={<SaveOutlinedIcon />} variant="outlined" onClick={save}>
                Save
              </Button>
            </Tooltip>
            <Button startIcon={<PublishOutlinedIcon />} variant="contained" onClick={() => setSaveTplOpen(true)} disabled={!nodes.length}>
              Save as template
            </Button>
          </div>
        </header>

        <Menu anchorEl={openMenu} open={Boolean(openMenu)} onClose={() => setOpenMenu(null)} slotProps={{ paper: { className: 'studio-openmenu' } }}>
          <div className="studio-openmenu__title">My workflows</div>
          {store.workflows.length === 0 && <div className="studio-openmenu__empty">Nothing saved yet. Press Save to keep a workflow here.</div>}
          {store.workflows.map((w) => (
            <MenuItem
              key={w.id}
              selected={w.id === meta.workflowId}
              onClick={() => {
                setOpenMenu(null);
                guarded(`open “${w.name}”`, () => loadGraph(cloneGraph(w), { workflowId: w.id, name: w.name, description: w.description, fromTemplateId: w.fromTemplateId }));
              }}
            >
              <ListItemText primary={w.name} secondary={`${w.nodes.length} nodes · saved ${relativeTime(w.updatedAt)}`} />
              <IconButton
                edge="end"
                aria-label={`Delete ${w.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  store.deleteWorkflow(w.id);
                  if (w.id === meta.workflowId) setMeta((m) => ({ ...m, workflowId: undefined }));
                }}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </MenuItem>
          ))}
        </Menu>

        {/* ------------------------------- body ------------------------------- */}
        <div className="studio-body">
          <div className="ws-root studio-stage" data-theme={theme}>
            <Canvas
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onAddNode={onAddNode}
              onConnect={onConnect}
              onAutoLayout={onAutoLayout}
              editable
              follow={false}
              setFollow={() => undefined}
              theme={theme}
              runKey="studio"
            />
            <NodesLibrary open={libraryOpen} setOpen={setLibraryOpen} groups={LIBRARY_GROUPS} />
            {nodes.length === 0 && (
              <div className="studio-empty">
                <div className="studio-empty__card">
                  <h2>Start building</h2>
                  <p>Drag a trigger from the Nodes Library, or start from a template someone already shared.</p>
                  <div className="studio-empty__actions">
                    <Button variant="contained" startIcon={<AutoAwesomeMosaicOutlinedIcon />} onClick={() => setGallery({ open: true, tab: 'all' })}>
                      Browse templates
                    </Button>
                    {starterTemplateId && (
                      <Button variant="outlined" onClick={() => startFromTemplate(starterTemplateId)}>
                        Load the example
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <PropertiesPanel
            theme={theme}
            meta={meta}
            setMeta={setMeta}
            nodes={nodes}
            edges={edges}
            node={selectedNode}
            onClose={() => setSelectedNodeId(null)}
            onSelect={setSelectedNodeId}
            onUpdate={updateNode}
            onDelete={deleteNode}
            onDuplicate={duplicateNode}
            onRemoveBranch={removeBranchEdges}
          />
        </div>
      </div>

      <TemplateGalleryDialog
        open={gallery.open}
        initialTab={gallery.tab}
        templates={store.templates}
        onClose={() => setGallery((s) => ({ ...s, open: false }))}
        onUse={startFromTemplate}
        onDelete={store.deleteTemplate}
      />

      <SaveTemplateDialog
        open={saveTplOpen}
        graph={{ nodes, edges }}
        defaultName={meta.name}
        defaultDescription={meta.description}
        existingTags={[...new Set(store.templates.flatMap((t) => t.tags))]}
        onClose={() => setSaveTplOpen(false)}
        onSave={(values) => {
          const tpl = store.saveTemplate({ ...values, nodes, edges });
          setSaveTplOpen(false);
          setToast({
            text: tpl.visibility === 'private' ? `Saved “${tpl.name}” as a private template.` : `Published “${tpl.name}”. Others can now start from it.`,
            action: 'templates',
          });
        }}
      />

      <Dialog open={Boolean(pending)} onClose={() => setPending(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Discard unsaved changes?</DialogTitle>
        <DialogContent>
          You have unsaved changes on the canvas. If you {pending?.label}, they will be lost.
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPending(null)} color="inherit">
            Keep editing
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              const run = pending?.run;
              setPending(null);
              run?.();
            }}
          >
            Discard and continue
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4500}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity="success"
          variant="filled"
          onClose={() => setToast(null)}
          action={
            toast?.action === 'templates' ? (
              <Button color="inherit" size="small" onClick={() => { setToast(null); setGallery({ open: true, tab: 'mine' }); }}>
                View
              </Button>
            ) : undefined
          }
        >
          {toast?.text}
        </Alert>
      </Snackbar>
    </StudioContext.Provider>
  );
}

/* -------------------------------------------------------------------------- */
/* Properties panel: workflow settings, or the selected node's settings        */
/* -------------------------------------------------------------------------- */

interface PropertiesPanelProps {
  theme: 'light' | 'dark';
  meta: Meta;
  setMeta: (fn: (m: Meta) => Meta) => void;
  nodes: StudioNode[];
  edges: StudioEdge[];
  node?: StudioNode;
  onClose: () => void;
  onSelect: (id: string) => void;
  onUpdate: (id: string, patch: Partial<StepNodeData>) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onRemoveBranch: (nodeId: string, branchId: string) => void;
}

function PropertiesPanel(props: PropertiesPanelProps) {
  const { theme, meta, setMeta, nodes, edges, node, onClose, onSelect, onUpdate, onDelete, onDuplicate, onRemoveBranch } = props;
  const [notesTab, setNotesTab] = useState<'write' | 'preview'>('write');

  /* --------------------------- workflow overview --------------------------- */
  if (!node) {
    const triggers = nodes.filter((n) => n.data.kind === 'trigger');
    const linked = new Set(edges.flatMap((e) => [e.source, e.target]));
    const loose = nodes.length > 1 ? nodes.filter((n) => !linked.has(n.id)) : [];
    const openBranches = nodes.flatMap((n) =>
      (n.data.branches ?? []).filter((b) => !edges.some((e) => e.source === n.id && e.sourceHandle === b.id)).map((b) => ({ node: n, branch: b })),
    );
    const checks = [
      { ok: triggers.length === 1, text: triggers.length === 0 ? 'Add a trigger to start the workflow' : triggers.length === 1 ? 'Has one trigger' : `${triggers.length} triggers: keep only one` },
      { ok: loose.length === 0, text: loose.length ? `${loose.length} node${loose.length > 1 ? 's are' : ' is'} not connected` : 'Every node is connected', ids: loose.map((n) => n.id) },
      { ok: openBranches.length === 0, text: openBranches.length ? `${openBranches.length} router branch${openBranches.length > 1 ? 'es lead' : ' leads'} nowhere` : 'Every router branch is connected', ids: openBranches.map((b) => b.node.id) },
    ];

    return (
      <aside className="studio-panel">
        <div className="studio-panel__head">
          <span className="studio-panel__title">Workflow</span>
        </div>
        <div className="studio-panel__scroll">
          <section className="studio-panel__section">
            <TextField label="Name" fullWidth value={meta.name} onChange={(e) => setMeta((m) => ({ ...m, name: e.target.value }))} />
            <TextField
              label="Description"
              fullWidth
              multiline
              minRows={3}
              value={meta.description}
              placeholder="What does this workflow do?"
              onChange={(e) => setMeta((m) => ({ ...m, description: e.target.value }))}
            />
          </section>

          <section className="studio-panel__section">
            <div className="studio-stats">
              <div><strong>{nodes.length}</strong>Nodes</div>
              <div><strong>{edges.length}</strong>Connections</div>
              <div><strong>{nodes.filter((n) => n.data.kind === 'ai').length}</strong>AI steps</div>
            </div>
          </section>

          {nodes.length > 0 && (
            <section className="studio-panel__section">
              <div className="studio-panel__label">Checks</div>
              <ul className="studio-checks">
                {checks.map((c) => (
                  <li key={c.text} className={c.ok ? 'is-ok' : 'is-warn'}>
                    {c.ok ? <CheckCircleOutlineIcon fontSize="small" /> : <ReportProblemOutlinedIcon fontSize="small" />}
                    <span>{c.text}</span>
                    {!c.ok && c.ids?.[0] && (
                      <Button size="small" onClick={() => onSelect(c.ids![0])}>
                        Show
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="studio-panel__section studio-panel__tips">
            <div className="studio-panel__label">How to edit</div>
            <ul>
              <li>Drag nodes from the <b>Nodes Library</b> onto the canvas.</li>
              <li>Drag from a node’s right handle to another node to connect them.</li>
              <li>Click a node to edit it. Select a node or edge and press <kbd>Delete</kbd> to remove it.</li>
              <li><b>Save as template</b> shares the workflow so others can start from it.</li>
            </ul>
          </section>
        </div>
      </aside>
    );
  }

  /* ------------------------------ node settings ----------------------------- */
  const { data } = node;
  const set = (patch: Partial<StepNodeData>) => onUpdate(node.id, patch);
  const incoming = edges.filter((e) => e.target === node.id).length;
  const outgoing = edges.filter((e) => e.source === node.id).length;

  return (
    <aside className="studio-panel">
      <div className="studio-panel__head">
        <NodeIcon icon={data.icon} kind={data.kind} />
        <div className="studio-panel__nodehead">
          <span className="studio-panel__kind">{KIND_LABEL[data.kind]}</span>
          <span className="studio-panel__id">{node.id}</span>
        </div>
        <IconButton onClick={onClose} aria-label="Back to workflow">
          <CloseIcon fontSize="small" />
        </IconButton>
      </div>

      <div className="studio-panel__scroll" key={node.id}>
        <section className="studio-panel__section">
          <TextField label="Title" fullWidth value={data.title} onChange={(e) => set({ title: e.target.value })} />
          <TextField label="Description" fullWidth multiline minRows={2} value={data.description} onChange={(e) => set({ description: e.target.value })} />
          <TextField label="Footer line" fullWidth value={data.meta ?? ''} placeholder="e.g. HTTP GET, model name" onChange={(e) => set({ meta: e.target.value })} />
          <div className="studio-panel__hint">
            {incoming} incoming · {outgoing} outgoing connection{outgoing === 1 ? '' : 's'}
          </div>
        </section>

        {data.branches && (
          <section className="studio-panel__section">
            <div className="studio-panel__label">Branches</div>
            {data.branches.map((b, i) => (
              <div key={b.id} className="studio-branch">
                <span className={`ws-branch__swatch ws-branch--${b.id}`} />
                <TextField
                  label="Label"
                  value={b.label}
                  onChange={(e) => set({ branches: data.branches!.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                />
                <TextField
                  label="Rule"
                  value={b.rule}
                  onChange={(e) => set({ branches: data.branches!.map((x, j) => (j === i ? { ...x, rule: e.target.value } : x)) })}
                />
                <IconButton
                  aria-label={`Remove ${b.label}`}
                  disabled={data.branches!.length <= 1}
                  onClick={() => {
                    onRemoveBranch(node.id, b.id);
                    set({ branches: data.branches!.filter((x) => x.id !== b.id) });
                  }}
                >
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </div>
            ))}
            <Button
              startIcon={<AddIcon />}
              onClick={() => set({ branches: [...data.branches!, { id: `b${Date.now().toString(36)}`, label: `Branch ${data.branches!.length + 1}`, rule: 'condition' }] })}
            >
              Add branch
            </Button>
          </section>
        )}

        {data.config && Object.keys(data.config).length > 0 && (
          <section className="studio-panel__section">
            <div className="studio-panel__label">Settings</div>
            {Object.entries(data.config).map(([k, v]) => (
              <TextField
                key={k}
                label={k}
                fullWidth
                multiline={String(v).length > 60}
                value={String(v)}
                onChange={(e) => set({ config: { ...data.config, [k]: e.target.value } })}
              />
            ))}
          </section>
        )}

        <section className="studio-panel__section">
          <div className="studio-panel__labelrow">
            <span className="studio-panel__label">Notes (markdown)</span>
            <Tabs value={notesTab} onChange={(_, v) => setNotesTab(v)} className="studio-panel__tabs">
              <Tab value="write" label="Write" />
              <Tab value="preview" label="Preview" />
            </Tabs>
          </div>
          <div className="studio-notes">
            {notesTab === 'write' ? (
              <MarkdownEditor value={data.notes ?? ''} onChange={(notes) => set({ notes })} theme={theme} height="180px" placeholder="Why this step exists, edge cases, owners…" />
            ) : data.notes?.trim() ? (
              <div className="studio-notes__preview">
                <MarkdownViewer source={data.notes} compact />
              </div>
            ) : (
              <div className="studio-notes__empty">No notes yet.</div>
            )}
          </div>
        </section>

        <section className="studio-panel__section studio-panel__actions">
          <Button startIcon={<ContentCopyIcon />} variant="outlined" onClick={() => onDuplicate(node.id)}>
            Duplicate
          </Button>
          <Button startIcon={<DeleteOutlineIcon />} variant="outlined" color="error" onClick={() => onDelete(node.id)}>
            Delete node
          </Button>
        </section>
      </div>
    </aside>
  );
}
