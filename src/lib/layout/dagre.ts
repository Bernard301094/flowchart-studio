import dagre from '@dagrejs/dagre';
import type { Direction, FlowEdge, FlowNode } from '@/types/flow';
import { getNodeSize } from './nodeSize';

const RANKDIR: Record<Direction, 'TB' | 'LR' | 'BT' | 'RL'> = {
  TD: 'TB',
  LR: 'LR',
  BT: 'BT',
  RL: 'RL',
};

/**
 * Calcula posiciones (esquina superior izquierda, como espera React Flow) con dagre.
 * Devuelve un mapa id → posición; no modifica los nodos.
 */
export function computeLayout(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  direction: Direction,
): Map<string, { x: number; y: number }> {
  const graph = new dagre.graphlib.Graph({ multigraph: true });
  graph.setGraph({ rankdir: RANKDIR[direction], nodesep: 56, ranksep: 72, marginx: 24, marginy: 24 });
  graph.setDefaultEdgeLabel(() => ({}));

  const sizes = new Map<string, { width: number; height: number }>();
  for (const node of nodes) {
    const size = getNodeSize(node);
    sizes.set(node.id, size);
    graph.setNode(node.id, { width: size.width, height: size.height });
  }
  for (const edge of edges) {
    if (graph.hasNode(edge.source) && graph.hasNode(edge.target)) {
      const hasLabel = Boolean(edge.data?.label.trim());
      graph.setEdge(edge.source, edge.target, hasLabel ? { width: 60, height: 24, labelpos: 'c' } : {}, edge.id);
    }
  }

  dagre.layout(graph);

  const positions = new Map<string, { x: number; y: number }>();
  for (const node of nodes) {
    const laid = graph.node(node.id) as { x: number; y: number } | undefined;
    const size = sizes.get(node.id);
    if (!laid || !size) continue;
    positions.set(node.id, {
      x: Math.round(laid.x - size.width / 2),
      y: Math.round(laid.y - size.height / 2),
    });
  }
  return positions;
}

/** Devuelve los nodos reposicionados con el layout automático. */
export function layoutNodes(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  direction: Direction,
): FlowNode[] {
  const positions = computeLayout(nodes, edges, direction);
  return nodes.map((node) => {
    const position = positions.get(node.id);
    return position ? { ...node, position } : node;
  });
}
