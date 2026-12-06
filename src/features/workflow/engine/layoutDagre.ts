import { Graph, layout } from '@dagrejs/dagre';
import type { StudioEdge, StudioNode } from '../types';

const DEFAULT_W = 240;
const DEFAULT_H = 100;

/**
 * Left-to-right layered layout with dagre (MIT). Same contract as `layoutWithElk`:
 * returns new nodes with updated positions; edges are unchanged.
 * dagre has no ports, so router edges are added in branch order to keep "hot / warm / cold" top to bottom.
 */
export async function layoutWithDagre(nodes: StudioNode[], edges: StudioEdge[]): Promise<StudioNode[]> {
  const g = new Graph({ multigraph: true });
  g.setGraph({ rankdir: 'LR', ranksep: 90, nodesep: 50, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));

  const size = new Map<string, { width: number; height: number }>();
  for (const n of nodes) {
    const s = { width: n.measured?.width ?? n.width ?? DEFAULT_W, height: n.measured?.height ?? n.height ?? DEFAULT_H };
    size.set(n.id, s);
    g.setNode(n.id, s);
  }

  const branchIndex = (e: StudioEdge) => {
    const branches = nodes.find((n) => n.id === e.source)?.data.branches ?? [];
    const i = branches.findIndex((b) => b.id === e.sourceHandle);
    return i === -1 ? 0 : i;
  };
  [...edges]
    .filter((e) => size.has(e.source) && size.has(e.target))
    .sort((a, b) => (a.source === b.source ? branchIndex(a) - branchIndex(b) : 0))
    .forEach((e) => g.setEdge(e.source, e.target, {}, e.id));

  layout(g);

  // dagre returns node centres; React Flow positions are top-left corners
  const pos = new Map<string, { x: number; y: number }>();
  for (const n of nodes) {
    const p = g.node(n.id);
    const s = size.get(n.id)!;
    if (p) pos.set(n.id, { x: p.x - s.width / 2, y: p.y - s.height / 2 });
  }

  // dagre may stack a router's targets in any order: give them its slots top to bottom in branch order
  for (const router of nodes.filter((n) => n.data.branches?.length)) {
    const targets = edges
      .filter((e) => e.source === router.id && pos.has(e.target))
      .sort((a, b) => branchIndex(a) - branchIndex(b))
      .map((e) => e.target)
      .filter((id, i, all) => all.indexOf(id) === i);
    const slots = targets.map((id) => pos.get(id)!).sort((a, b) => a.y - b.y).map((p) => ({ ...p }));
    targets.forEach((id, i) => pos.set(id, slots[i]));
  }

  return nodes.map((n) => (pos.has(n.id) ? { ...n, position: pos.get(n.id)! } : n));
}
