import dagre from '@dagrejs/dagre';
import type { Direction, FlowEdge, FlowNode } from '@/types/flow';
import { byId, depthOf, paddingOf } from '@/lib/groups';
import { getNodeSize, GROUP_MIN_SIZE } from './nodeSize';

const RANKDIR: Record<Direction, 'TB' | 'LR' | 'BT' | 'RL'> = { TD: 'TB', LR: 'LR', BT: 'BT', RL: 'RL' };

export interface LaidOutBox {
  /** Esquina superior izquierda en coordenadas absolutas. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Layout automático con dagre en modo compuesto (los grupos son clusters).
 * Devuelve cajas absolutas para todos los nodos y grupos; los grupos se recalculan a partir de sus hijos
 * para dejar sitio al título.
 */
export function computeLayout(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  direction: Direction,
): Map<string, LaidOutBox> {
  const hasGroups = nodes.some((node) => node.type === 'group');
  const graph = new dagre.graphlib.Graph({ multigraph: true, compound: hasGroups });
  graph.setGraph({
    rankdir: RANKDIR[direction],
    nodesep: hasGroups ? 70 : 56,
    ranksep: hasGroups ? 90 : 72,
    marginx: 24,
    marginy: 24,
  });
  graph.setDefaultEdgeLabel(() => ({}));

  const lookup = byId(nodes);
  const sizes = new Map<string, { width: number; height: number }>();
  for (const node of nodes) {
    if (node.type === 'group') {
      graph.setNode(node.id, {});
    } else {
      const size = getNodeSize(node);
      sizes.set(node.id, size);
      graph.setNode(node.id, { width: size.width, height: size.height });
    }
  }
  if (hasGroups) {
    for (const node of nodes) {
      if (node.parentId && lookup.get(node.parentId)?.type === 'group') graph.setParent(node.id, node.parentId);
    }
  }
  for (const edge of edges) {
    if (graph.hasNode(edge.source) && graph.hasNode(edge.target) && edge.source !== edge.target) {
      const hasLabel = Boolean(edge.data?.label.trim());
      graph.setEdge(edge.source, edge.target, hasLabel ? { width: 60, height: 24, labelpos: 'c' } : {}, edge.id);
    }
  }

  dagre.layout(graph);

  const boxes = new Map<string, LaidOutBox>();
  for (const node of nodes) {
    if (node.type === 'group') continue;
    const laid = graph.node(node.id) as { x: number; y: number } | undefined;
    const size = sizes.get(node.id);
    if (!laid || !size) continue;
    boxes.set(node.id, { x: laid.x - size.width / 2, y: laid.y - size.height / 2, width: size.width, height: size.height });
  }

  // Grupos: de los más profundos a los más externos, caja = hijos + márgenes.
  const groups = nodes.filter((node) => node.type === 'group').sort((a, b) => depthOf(b, lookup) - depthOf(a, lookup));
  for (const group of groups) {
    const kids = nodes.filter((node) => node.parentId === group.id).map((node) => boxes.get(node.id)).filter((box): box is LaidOutBox => Boolean(box));
    const padding = paddingOf(group);
    if (kids.length === 0) {
      const laid = graph.node(group.id) as { x: number; y: number } | undefined;
      boxes.set(group.id, { x: (laid?.x ?? 0) - GROUP_MIN_SIZE.width / 2, y: (laid?.y ?? 0) - GROUP_MIN_SIZE.height / 2, ...GROUP_MIN_SIZE });
      continue;
    }
    const minX = Math.min(...kids.map((box) => box.x));
    const minY = Math.min(...kids.map((box) => box.y));
    const maxX = Math.max(...kids.map((box) => box.x + box.width));
    const maxY = Math.max(...kids.map((box) => box.y + box.height));
    boxes.set(group.id, {
      x: minX - padding.left,
      y: minY - padding.top,
      width: Math.max(GROUP_MIN_SIZE.width, maxX - minX + padding.left + padding.right),
      height: Math.max(GROUP_MIN_SIZE.height, maxY - minY + padding.top + padding.bottom),
    });
  }

  alignLanes(nodes, boxes, direction);
  return boxes;
}

/**
 * Los carriles del mismo nivel se convierten en bandas paralelas del mismo largo, apiladas en el eje
 * perpendicular al flujo (filas en LR/RL, columnas en TD/BT).
 */
function alignLanes(nodes: readonly FlowNode[], boxes: Map<string, LaidOutBox>, direction: Direction): void {
  const lanes = nodes.filter((node) => node.type === 'group' && node.data.variant === 'lane' && !node.parentId);
  if (lanes.length < 2) return;
  const horizontalFlow = direction === 'LR' || direction === 'RL';
  const laneBoxes = lanes.map((lane) => ({ id: lane.id, box: boxes.get(lane.id) })).filter((entry): entry is { id: string; box: LaidOutBox } => Boolean(entry.box));
  const start = Math.min(...laneBoxes.map(({ box }) => (horizontalFlow ? box.x : box.y)));
  const end = Math.max(...laneBoxes.map(({ box }) => (horizontalFlow ? box.x + box.width : box.y + box.height)));
  const ordered = [...laneBoxes].sort((a, b) => (horizontalFlow ? a.box.y - b.box.y : a.box.x - b.box.x));
  let cursor = horizontalFlow ? (ordered[0]?.box.y ?? 0) : (ordered[0]?.box.x ?? 0);
  for (const { id, box } of ordered) {
    const shift = cursor - (horizontalFlow ? box.y : box.x);
    const aligned: LaidOutBox = horizontalFlow
      ? { x: start, y: cursor, width: end - start, height: box.height }
      : { x: cursor, y: start, width: box.width, height: end - start };
    boxes.set(id, aligned);
    // Desplaza el contenido del carril junto con él para que no quede huecos entre bandas.
    for (const node of nodes) {
      if (node.id === id || !isInside(node, id, nodes)) continue;
      const child = boxes.get(node.id);
      if (child) boxes.set(node.id, horizontalFlow ? { ...child, y: child.y + shift } : { ...child, x: child.x + shift });
    }
    cursor += (horizontalFlow ? box.height : box.width);
  }
}

function isInside(node: FlowNode, ancestorId: string, nodes: readonly FlowNode[]): boolean {
  const lookup = byId(nodes);
  let current = node.parentId ? lookup.get(node.parentId) : undefined;
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    if (current.id === ancestorId) return true;
    seen.add(current.id);
    current = current.parentId ? lookup.get(current.parentId) : undefined;
  }
  return false;
}

/** Aplica cajas absolutas al documento: posiciones relativas al padre y tamaño de los grupos. */
export function applyBoxes(nodes: readonly FlowNode[], boxes: Map<string, LaidOutBox>, only?: Set<string>): FlowNode[] {
  const lookup = byId(nodes);
  const absolute = new Map<string, { x: number; y: number }>();
  const resolveAbsolute = (id: string): { x: number; y: number } | null => {
    if (absolute.has(id)) return absolute.get(id) ?? null;
    const node = lookup.get(id);
    if (!node) return null;
    const box = !only || only.has(id) ? boxes.get(id) : undefined;
    if (box) {
      absolute.set(id, { x: box.x, y: box.y });
      return { x: box.x, y: box.y };
    }
    const parentAbs = node.parentId ? resolveAbsolute(node.parentId) : { x: 0, y: 0 };
    const abs = { x: (parentAbs?.x ?? 0) + node.position.x, y: (parentAbs?.y ?? 0) + node.position.y };
    absolute.set(id, abs);
    return abs;
  };
  return nodes.map((node) => {
    if (only && !only.has(node.id)) return node;
    const box = boxes.get(node.id);
    if (!box) return node;
    const parentAbs = node.parentId ? resolveAbsolute(node.parentId) : { x: 0, y: 0 };
    const position = { x: Math.round(box.x - (parentAbs?.x ?? 0)), y: Math.round(box.y - (parentAbs?.y ?? 0)) };
    return node.type === 'group'
      ? { ...node, position, width: Math.round(box.width), height: Math.round(box.height) }
      : { ...node, position };
  });
}

/** Reorganiza todo el documento automáticamente. */
export function layoutNodes(nodes: readonly FlowNode[], edges: readonly FlowEdge[], direction: Direction): FlowNode[] {
  return applyBoxes(nodes, computeLayout(nodes, edges, direction));
}
