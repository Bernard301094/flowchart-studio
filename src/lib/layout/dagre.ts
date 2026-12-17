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

interface LayoutContext {
  nodes: readonly FlowNode[];
  edges: readonly FlowEdge[];
  lookup: Map<string, FlowNode>;
  /** Grupo con dirección propia más cercano por encima de cada nodo (null = el diagrama). */
  scopeOf: (id: string) => string | null;
}

const hasOwnDirection = (node: FlowNode) => node.type === 'group' && Boolean(node.data.direction);

function parentGroup(node: FlowNode, lookup: Map<string, FlowNode>): FlowNode | undefined {
  const parent = node.parentId ? lookup.get(node.parentId) : undefined;
  return parent?.type === 'group' ? parent : undefined;
}

function boundsOf(boxes: Iterable<LaidOutBox>): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let result: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  for (const box of boxes) {
    result = result
      ? {
          minX: Math.min(result.minX, box.x),
          minY: Math.min(result.minY, box.y),
          maxX: Math.max(result.maxX, box.x + box.width),
          maxY: Math.max(result.maxY, box.y + box.height),
        }
      : { minX: box.x, minY: box.y, maxX: box.x + box.width, maxY: box.y + box.height };
  }
  return result;
}

/**
 * Layout automático con dagre, jerárquico:
 * - Los grupos sin dirección propia son clusters de dagre dentro de su ámbito.
 * - Los grupos con `direction` se colocan por dentro con su propia dirección y, desde fuera, son una caja fija.
 * - Las conexiones que tocan un grupo se redirigen a un representante del ámbito (dagre no admite aristas a clusters).
 * Devuelve cajas absolutas para todos los nodos y grupos.
 */
export function computeLayout(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  direction: Direction,
): Map<string, LaidOutBox> {
  const lookup = byId(nodes);
  const scopes = new Map<string, string | null>();
  const scopeOf = (id: string): string | null => {
    if (scopes.has(id)) return scopes.get(id) ?? null;
    const seen = new Set<string>([id]);
    let current = lookup.get(id);
    let scope: string | null = null;
    while (current) {
      const parent = parentGroup(current, lookup);
      if (!parent || seen.has(parent.id)) break;
      if (hasOwnDirection(parent)) {
        scope = parent.id;
        break;
      }
      seen.add(parent.id);
      current = parent;
    }
    scopes.set(id, scope);
    return scope;
  };

  const boxes = layoutScope(null, direction, { nodes, edges, lookup, scopeOf });
  alignLanes(nodes, boxes, direction);
  return boxes;
}

function layoutScope(scopeId: string | null, direction: Direction, ctx: LayoutContext): Map<string, LaidOutBox> {
  const { lookup, scopeOf } = ctx;
  const members = ctx.nodes.filter((node) => node.id !== scopeId && scopeOf(node.id) === scopeId);
  const memberIds = new Set(members.map((node) => node.id));
  const clusters = new Set(members.filter((node) => node.type === 'group' && !node.data.direction).map((node) => node.id));

  // 1. Grupos con dirección propia: primero su interior, luego su tamaño como caja fija.
  const sizes = new Map<string, { width: number; height: number }>();
  const inner = new Map<string, { boxes: Map<string, LaidOutBox>; minX: number; minY: number }>();
  for (const node of members) {
    if (node.type !== 'group') {
      sizes.set(node.id, getNodeSize(node));
      continue;
    }
    if (clusters.has(node.id)) continue;
    const content = layoutScope(node.id, node.data.direction ?? direction, ctx);
    const bounds = boundsOf(content.values());
    const padding = paddingOf(node);
    if (!bounds) {
      sizes.set(node.id, { ...GROUP_MIN_SIZE });
      continue;
    }
    sizes.set(node.id, {
      width: Math.max(GROUP_MIN_SIZE.width, bounds.maxX - bounds.minX + padding.left + padding.right),
      height: Math.max(GROUP_MIN_SIZE.height, bounds.maxY - bounds.minY + padding.top + padding.bottom),
    });
    inner.set(node.id, { boxes: content, minX: bounds.minX, minY: bounds.minY });
  }

  const compound = clusters.size > 0;
  const graph = new dagre.graphlib.Graph({ multigraph: true, compound });
  const hasGroups = members.some((node) => node.type === 'group');
  graph.setGraph({
    rankdir: RANKDIR[direction],
    nodesep: hasGroups ? 70 : 56,
    ranksep: hasGroups ? 90 : 72,
    marginx: 24,
    marginy: 24,
  });
  graph.setDefaultEdgeLabel(() => ({}));

  for (const node of members) {
    const size = sizes.get(node.id);
    graph.setNode(node.id, size ? { width: size.width, height: size.height } : {});
  }
  if (compound) {
    for (const node of members) {
      const parent = parentGroup(node, lookup);
      if (parent && clusters.has(parent.id)) graph.setParent(node.id, parent.id);
    }
  }

  // 2. Conexiones: cada extremo se sustituye por su antepasado dentro del ámbito; un cluster, por su primera hoja.
  const firstLeaf = new Map<string, string | null>();
  const leafOf = (clusterId: string): string | null => {
    if (!firstLeaf.has(clusterId)) {
      const leaf = members.find((node) => !clusters.has(node.id) && isInside(node, clusterId, ctx.nodes));
      firstLeaf.set(clusterId, leaf?.id ?? null);
    }
    return firstLeaf.get(clusterId) ?? null;
  };
  const representative = (id: string): string | null => {
    const seen = new Set<string>();
    let current = lookup.get(id);
    while (current && !memberIds.has(current.id)) {
      if (seen.has(current.id)) return null;
      seen.add(current.id);
      current = parentGroup(current, lookup);
    }
    if (!current) return null;
    return clusters.has(current.id) ? leafOf(current.id) : current.id;
  };
  for (const edge of ctx.edges) {
    const source = representative(edge.source);
    const target = representative(edge.target);
    if (!source || !target || source === target) continue;
    const hasLabel = Boolean(edge.data?.label.trim());
    graph.setEdge(source, target, hasLabel ? { width: 60, height: 24, labelpos: 'c' } : {}, edge.id);
  }

  dagre.layout(graph);

  const boxes = new Map<string, LaidOutBox>();
  for (const node of members) {
    if (clusters.has(node.id)) continue;
    const laid = graph.node(node.id) as { x: number; y: number } | undefined;
    const size = sizes.get(node.id);
    if (!laid || !size) continue;
    boxes.set(node.id, { x: laid.x - size.width / 2, y: laid.y - size.height / 2, width: size.width, height: size.height });
  }

  // 3. Clusters: de los más profundos a los más externos, caja = hijos + márgenes.
  const clusterNodes = members.filter((node) => clusters.has(node.id)).sort((a, b) => depthOf(b, lookup) - depthOf(a, lookup));
  for (const group of clusterNodes) {
    const kids = members.filter((node) => node.parentId === group.id).map((node) => boxes.get(node.id)).filter((box): box is LaidOutBox => Boolean(box));
    const padding = paddingOf(group);
    const bounds = boundsOf(kids);
    if (!bounds) {
      const laid = graph.node(group.id) as { x: number; y: number } | undefined;
      boxes.set(group.id, { x: (laid?.x ?? 0) - GROUP_MIN_SIZE.width / 2, y: (laid?.y ?? 0) - GROUP_MIN_SIZE.height / 2, ...GROUP_MIN_SIZE });
      continue;
    }
    boxes.set(group.id, {
      x: bounds.minX - padding.left,
      y: bounds.minY - padding.top,
      width: Math.max(GROUP_MIN_SIZE.width, bounds.maxX - bounds.minX + padding.left + padding.right),
      height: Math.max(GROUP_MIN_SIZE.height, bounds.maxY - bounds.minY + padding.top + padding.bottom),
    });
  }

  // 4. Interior de los grupos con dirección propia, trasladado a su caja.
  for (const [groupId, content] of inner) {
    const box = boxes.get(groupId);
    const group = lookup.get(groupId);
    if (!box || !group) continue;
    const padding = paddingOf(group);
    const dx = box.x + padding.left - content.minX;
    const dy = box.y + padding.top - content.minY;
    for (const [id, child] of content.boxes) boxes.set(id, { ...child, x: child.x + dx, y: child.y + dy });
  }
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
