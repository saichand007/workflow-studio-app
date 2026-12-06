import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import type { StudioEdge, StudioNode } from '../types';

const elk = new ELK();

const DEFAULT_W = 240;
const DEFAULT_H = 100;

/**
 * Left-to-right layered layout with ELK. Router branches become ordered ports,
 * so the "hot / warm / cold" outputs stay top-to-bottom in the order they are declared.
 * Returns new nodes with updated positions; edges are unchanged.
 */
export async function layoutWithElk(nodes: StudioNode[], edges: StudioEdge[]): Promise<StudioNode[]> {
  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.layered.spacing.nodeNodeBetweenLayers': '90',
      'elk.spacing.nodeNode': '50',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.crossingMinimization.semiInteractive': 'true',
    },
    children: nodes.map((n) => {
      const width = n.measured?.width ?? n.width ?? DEFAULT_W;
      const height = n.measured?.height ?? n.height ?? DEFAULT_H;
      const branches = n.data.branches ?? [];
      return {
        id: n.id,
        width,
        height,
        layoutOptions: { 'elk.portConstraints': 'FIXED_ORDER' },
        ports: [
          { id: `${n.id}::in`, layoutOptions: { 'elk.port.side': 'WEST' } },
          ...(branches.length
            ? branches.map((b) => ({ id: `${n.id}::${b.id}`, layoutOptions: { 'elk.port.side': 'EAST' } }))
            : [{ id: `${n.id}::out`, layoutOptions: { 'elk.port.side': 'EAST' } }]),
        ],
      };
    }),
    edges: edges.map((e) => ({
      id: e.id,
      sources: [`${e.source}::${e.sourceHandle ?? 'out'}`],
      targets: [`${e.target}::in`],
    })),
  };

  // Edges whose handle id has no matching port would make ELK throw; fall back to the node itself.
  const portIds = new Set(graph.children!.flatMap((c) => c.ports!.map((p) => p.id)));
  for (const e of graph.edges!) {
    if (!portIds.has(e.sources[0])) e.sources = [e.sources[0].split('::')[0]];
  }

  const out = await elk.layout(graph);
  const pos = new Map(out.children?.map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }]));
  return nodes.map((n) => (pos.has(n.id) ? { ...n, position: pos.get(n.id)! } : n));
}
