import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type IsValidConnection,
  type NodeChange,
  type OnConnect,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import { Crosshair, LayoutGrid, Loader2, Maximize2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import { EdgeMarkers, ExecutionEdge } from '../edges/ExecutionEdge';
import { OutputNode } from '../nodes/OutputNode';
import { RouterNode } from '../nodes/RouterNode';
import { StepNode } from '../nodes/StepNode';
import { useStudio } from '../StudioContext';
import type { NodeRunStatus, StepNodeData, StudioEdge, StudioNode } from '../types';
import './components.less';

// note: avoid React Flow's built-in type names ('input', 'output', 'default'), they carry default styles
const nodeTypes = { step: StepNode, router: RouterNode, visualize: OutputNode };
const edgeTypes = { execution: ExecutionEdge };

const MINIMAP_COLORS: Record<'light' | 'dark', Record<NodeRunStatus, string>> = {
  light: { idle: '#cbd5e1', running: '#6366f1', retrying: '#f59e0b', waiting: '#f59e0b', success: '#22c55e', failed: '#ef4444', skipped: '#e2e8f0' },
  dark: { idle: '#3b4254', running: '#818cf8', retrying: '#fbbf24', waiting: '#fbbf24', success: '#22c55e', failed: '#f87171', skipped: '#262b38' },
};

export const DRAG_MIME = 'application/x-workflow-node';

/** Smoothly center the viewport on a node (used by log rows, inspector, follow mode). */
export function useFocusNode() {
  const { getInternalNode, setCenter, getZoom } = useReactFlow();
  return useCallback(
    (id: string, zoom?: number) => {
      const n = getInternalNode(id);
      if (!n) return;
      const w = n.measured.width ?? 240;
      const h = n.measured.height ?? 100;
      setCenter(n.internals.positionAbsolute.x + w / 2, n.internals.positionAbsolute.y + h / 2, {
        zoom: zoom ?? Math.max(getZoom(), 0.85),
        duration: 700,
      });
    },
    [getInternalNode, setCenter, getZoom],
  );
}

interface CanvasProps {
  nodes: StudioNode[];
  edges: StudioEdge[];
  onNodesChange: OnNodesChange<StudioNode>;
  onEdgesChange: OnEdgesChange<StudioEdge>;
  onAddNode: (node: StudioNode) => void;
  /** Editing on: drop from the library, drag nodes, connect, delete, auto-layout */
  editable: boolean;
  onConnect?: OnConnect;
  onAutoLayout?: () => Promise<void>;
  follow: boolean;
  setFollow: (v: boolean) => void;
  theme: 'light' | 'dark';
  runKey: string;
}

export function Canvas(props: CanvasProps) {
  const { nodes, edges, onNodesChange, onEdgesChange, onAddNode, editable, onConnect, onAutoLayout, follow, setFollow, theme, runKey } = props;
  const { snapshot, selectedNodeId, selectNode, showExecution } = useStudio();
  const { fitView, getInternalNode, setCenter, screenToFlowPosition } = useReactFlow();

  // Selection is owned by the studio (so log rows / inspector can select too).
  const displayNodes = useMemo(
    () => nodes.map((n) => (n.selected === (n.id === selectedNodeId) ? n : { ...n, selected: n.id === selectedNodeId })),
    [nodes, selectedNodeId],
  );
  const handleNodesChange = useCallback(
    (changes: NodeChange<StudioNode>[]) => onNodesChange(changes.filter((c) => c.type !== 'select')),
    [onNodesChange],
  );

  /* ---------------- follow the execution with the camera ---------------- */
  const busyKey = Object.entries(snapshot.nodes)
    .filter(([, n]) => n.status === 'running' || n.status === 'retrying' || n.status === 'waiting')
    .map(([id]) => id)
    .sort()
    .join(',');

  useEffect(() => {
    if (!follow || !showExecution || !busyKey) return;
    const boxes = busyKey
      .split(',')
      .map((id) => getInternalNode(id))
      .filter((n): n is NonNullable<typeof n> => Boolean(n))
      .map((n) => ({
        x: n.internals.positionAbsolute.x,
        y: n.internals.positionAbsolute.y,
        w: n.measured.width ?? 240,
        h: n.measured.height ?? 100,
      }));
    if (!boxes.length) return;
    const minX = Math.min(...boxes.map((b) => b.x));
    const minY = Math.min(...boxes.map((b) => b.y));
    const maxX = Math.max(...boxes.map((b) => b.x + b.w));
    const maxY = Math.max(...boxes.map((b) => b.y + b.h));
    setCenter((minX + maxX) / 2, (minY + maxY) / 2, { zoom: 0.85, duration: 800 });
  }, [busyKey, follow, showExecution, getInternalNode, setCenter]);

  // Zoom back out to show the full path once the run settles.
  const settled = snapshot.status === 'completed' || snapshot.status === 'failed';
  useEffect(() => {
    if (follow && settled) {
      const t = setTimeout(() => fitView({ padding: 0.08, duration: 900 }), 350);
      return () => clearTimeout(t);
    }
  }, [follow, settled, runKey, fitView]);

  /* ------------------------ drag from library ------------------------ */
  const onDragOver = useCallback((e: DragEvent) => {
    if (editable && e.dataTransfer.types.includes(DRAG_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  }, [editable]);

  const onDrop = useCallback(
    (e: DragEvent) => {
      const raw = e.dataTransfer.getData(DRAG_MIME);
      if (!raw || !editable) return;
      e.preventDefault();
      const data = JSON.parse(raw) as StepNodeData;
      const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      onAddNode({
        id: `${data.icon}-${Date.now().toString(36)}`,
        type: data.kind === 'router' ? 'router' : data.kind === 'output' ? 'visualize' : 'step',
        position: { x: pos.x - 120, y: pos.y - 40 },
        data,
      });
    },
    [screenToFlowPosition, onAddNode, editable],
  );

  /* --------------------- connect & auto-layout --------------------- */
  const isValidConnection: IsValidConnection<StudioEdge> = useCallback(
    (c: Connection | StudioEdge) =>
      c.source !== c.target &&
      !edges.some((e) => e.source === c.source && e.target === c.target && (e.sourceHandle ?? null) === (c.sourceHandle ?? null)),
    [edges],
  );

  const [layingOut, setLayingOut] = useState(false);
  const runAutoLayout = useCallback(async () => {
    if (!onAutoLayout) return;
    setLayingOut(true);
    try {
      await onAutoLayout();
      // wait a frame so React Flow sees the new positions before fitting
      requestAnimationFrame(() => fitView({ padding: 0.12, duration: 600 }));
    } finally {
      setLayingOut(false);
    }
  }, [onAutoLayout, fitView]);

  const colors = MINIMAP_COLORS[theme];

  return (
    <div className="ws-canvas" onDragOver={onDragOver} onDrop={onDrop}>
      <EdgeMarkers />
      <ReactFlow<StudioNode, StudioEdge>
        nodes={displayNodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        defaultEdgeOptions={{ type: 'execution' }}
        onNodeClick={(_, n) => selectNode(n.id)}
        onPaneClick={() => selectNode(null)}
        colorMode={theme}
        fitView
        fitViewOptions={{ padding: 0.08, maxZoom: 1 }}
        minZoom={0.25}
        maxZoom={1.75}
        proOptions={{ hideAttribution: false }}
        nodesConnectable={editable}
        nodesDraggable={editable}
        edgesReconnectable={false}
        deleteKeyCode={editable ? ['Backspace', 'Delete'] : null}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1.3} className="ws-canvas__bg" />
        <Controls position="bottom-left" showInteractive={false} className="ws-controls" />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          className="ws-minimap"
          style={{ width: 156, height: 100 }}
          nodeBorderRadius={6}
          nodeColor={(n) => (showExecution ? colors[snapshot.nodes[n.id]?.status ?? 'idle'] : colors.idle)}
          maskColor={theme === 'dark' ? 'rgba(8,10,14,0.65)' : 'rgba(241,243,247,0.7)'}
        />
      </ReactFlow>

      <div className="ws-canvas__toolbar">
        {showExecution && (
          <>
            <button
              className={`ws-tbtn${follow ? ' is-on' : ''}`}
              onClick={() => setFollow(!follow)}
              title="Keep the running step in view"
            >
              <Crosshair size={14} />
              <span>Follow run</span>
            </button>
            <span className="ws-tdivider" />
          </>
        )}
        {editable && onAutoLayout && (
          <button className="ws-tbtn" onClick={runAutoLayout} disabled={layingOut} title="Arrange nodes left to right">
            {layingOut ? <Loader2 size={14} className="ws-spin" /> : <LayoutGrid size={14} />}
            <span>Auto-layout</span>
          </button>
        )}
        <button className="ws-tbtn" onClick={() => fitView({ padding: 0.12, duration: 600 })} title="Fit whole workflow">
          <Maximize2 size={14} />
          <span>Fit</span>
        </button>
      </div>
    </div>
  );
}
