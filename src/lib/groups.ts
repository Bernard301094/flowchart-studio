import type { XYPosition } from '@xyflow/react';
import type { FlowNode } from '@/types/flow';
import { getNodeSize, GROUP_MIN_SIZE } from '@/lib/layout/nodeSize';

/** Márgenes interiores de un grupo: la parte superior deja sitio al título (o la izquierda en carriles). */
export const GROUP_PADDING = { top: 44, right: 24, bottom: 24, left: 24 };
export const LANE_PADDING = { top: 24, right: 24, bottom: 24, left: 56 };

export function paddingOf(node: FlowNode) {
  return node.data.variant === 'lane' ? LANE_PADDING : GROUP_PADDING;
}

export function byId(nodes: readonly FlowNode[]): Map<string, FlowNode> {
  return new Map(nodes.map((node) => [node.id, node]));
}

/** Profundidad de anidamiento (0 = nivel superior). Protegido frente a ciclos. */
export function depthOf(node: FlowNode, lookup: Map<string, FlowNode>): number {
  let depth = 0;
  let current = node.parentId ? lookup.get(node.parentId) : undefined;
  const seen = new Set<string>([node.id]);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    depth += 1;
    current = current.parentId ? lookup.get(current.parentId) : undefined;
  }
  return depth;
}

/**
 * React Flow exige que los padres aparezcan antes que sus hijos en el array.
 * Orden topológico estable: conserva el orden original y solo adelanta a un padre cuando hace falta.
 * También elimina referencias a padres inexistentes o que no son grupos.
 */
export function orderByParent(nodes: readonly FlowNode[]): FlowNode[] {
  const lookup = byId(nodes);
  const cleaned = nodes.map((node) =>
    node.parentId && (!lookup.has(node.parentId) || lookup.get(node.parentId)?.type !== 'group')
      ? { ...node, parentId: undefined }
      : node,
  );
  const cleanedLookup = byId(cleaned);
  const result: FlowNode[] = [];
  const emitted = new Set<string>();
  const visiting = new Set<string>();
  const visit = (node: FlowNode) => {
    if (emitted.has(node.id) || visiting.has(node.id)) return;
    visiting.add(node.id);
    const parent = node.parentId ? cleanedLookup.get(node.parentId) : undefined;
    if (parent) visit(parent);
    visiting.delete(node.id);
    emitted.add(node.id);
    result.push(node);
  };
  cleaned.forEach(visit);
  return result;
}

export function absolutePosition(node: FlowNode, lookup: Map<string, FlowNode>): XYPosition {
  let x = node.position.x;
  let y = node.position.y;
  let current = node.parentId ? lookup.get(node.parentId) : undefined;
  const seen = new Set<string>([node.id]);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    x += current.position.x;
    y += current.position.y;
    current = current.parentId ? lookup.get(current.parentId) : undefined;
  }
  return { x, y };
}

/** Ids de todos los descendientes de un grupo. */
export function descendantIds(groupId: string, nodes: readonly FlowNode[]): Set<string> {
  const result = new Set<string>();
  let frontier = [groupId];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const node of nodes) {
      if (node.parentId && frontier.includes(node.parentId) && !result.has(node.id)) {
        result.add(node.id);
        next.push(node.id);
      }
    }
    frontier = next;
  }
  return result;
}

/**
 * Amplía los grupos para que contengan a sus hijos (nunca los encoge). Si un hijo queda por encima
 * o a la izquierda, se desplaza el grupo y se compensan los hijos para que nada se mueva en pantalla.
 */
export function fitGroupsToChildren(input: readonly FlowNode[]): FlowNode[] {
  let nodes = [...input];
  const lookup = byId(nodes);
  const groups = nodes
    .filter((node) => node.type === 'group')
    .sort((a, b) => depthOf(b, lookup) - depthOf(a, lookup));

  for (const groupRef of groups) {
    const current = byId(nodes);
    const group = current.get(groupRef.id);
    if (!group) continue;
    const kids = nodes.filter((node) => node.parentId === group.id);
    const padding = paddingOf(group);
    const size = { width: group.width ?? GROUP_MIN_SIZE.width, height: group.height ?? GROUP_MIN_SIZE.height };
    if (kids.length === 0) {
      if (group.width !== size.width || group.height !== size.height) {
        nodes = nodes.map((node) => (node.id === group.id ? { ...node, width: size.width, height: size.height } : node));
      }
      continue;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const kid of kids) {
      const kidSize = kid.type === 'group' ? { width: kid.width ?? GROUP_MIN_SIZE.width, height: kid.height ?? GROUP_MIN_SIZE.height } : getNodeSize(kid);
      minX = Math.min(minX, kid.position.x);
      minY = Math.min(minY, kid.position.y);
      maxX = Math.max(maxX, kid.position.x + kidSize.width);
      maxY = Math.max(maxY, kid.position.y + kidSize.height);
    }
    // Solo se corrige lo que se sale del grupo: hijos ya contenidos no alteran su posición ni tamaño.
    const shiftX = minX < 0 ? minX - padding.left : 0;
    const shiftY = minY < 0 ? minY - padding.top : 0;
    const width = maxX - shiftX > size.width ? maxX - shiftX + padding.right : size.width;
    const height = maxY - shiftY > size.height ? maxY - shiftY + padding.bottom : size.height;
    if (shiftX === 0 && shiftY === 0 && width === group.width && height === group.height) continue;
    nodes = nodes.map((node) => {
      if (node.id === group.id) {
        return {
          ...node,
          width: Math.round(width),
          height: Math.round(height),
          position: { x: Math.round(node.position.x + shiftX), y: Math.round(node.position.y + shiftY) },
        };
      }
      if (node.parentId === group.id && (shiftX !== 0 || shiftY !== 0)) {
        return { ...node, position: { x: Math.round(node.position.x - shiftX), y: Math.round(node.position.y - shiftY) } };
      }
      return node;
    });
  }
  return nodes;
}
