import { DEFAULT_EDGE_DATA, type FlowDocument, type FlowEdge, type FlowEdgeData, type FlowNode } from '@/types/flow';
import { applyBoxes, computeLayout, type LaidOutBox } from '@/lib/layout/dagre';
import { absolutePosition, byId, fitGroupsToChildren, orderByParent } from '@/lib/groups';
import { GROUP_MIN_SIZE } from '@/lib/layout/nodeSize';
import { nextEdgeId } from '@/lib/ids';
import { msg, type Message } from '@/lib/i18n';
import type { ParsedGraph } from './parse';
import { edgeLayoutKey } from './serialize';
import { buildIdMap } from './text';

export interface MergeResult {
  doc: FlowDocument;
  warnings: Message[];
}

function sameStyle(a: object | undefined, b: object | undefined): boolean {
  return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
}

/**
 * Fusiona un grafo parseado desde Mermaid con el documento actual del lienzo.
 *
 * Prioridad de posiciones: nodo existente con el mismo padre > comentario @layout > layout automático.
 * Así, editar el código no "salta" el diagrama: solo se colocan solos los nodos nuevos o movidos de grupo.
 * Las aristas se identifican por (origen, destino, nº de aparición) para conservar id, trazado y puntos.
 */
export function mergeParsedGraph(parsed: ParsedGraph, current: FlowDocument): MergeResult {
  const warnings: Message[] = [];
  const toMermaid = buildIdMap(current.nodes.map((node) => node.id));
  const fromMermaid = new Map<string, string>();
  for (const [storeId, mermaidId] of toMermaid) fromMermaid.set(mermaidId, storeId);
  const resolveId = (mermaidId: string) => fromMermaid.get(mermaidId) ?? mermaidId;
  const resolveParent = (mermaidId: string | null) => (mermaidId ? resolveId(mermaidId) : undefined);

  const currentNodes = byId(current.nodes);
  const needsLayout = new Set<string>();
  const lanes = new Set(parsed.layout?.lanes ?? []);

  const groups: FlowNode[] = parsed.groups.map((group) => {
    const id = resolveId(group.id);
    const parentId = resolveParent(group.parent);
    const existing = currentNodes.get(id);
    const variant = parsed.layout ? (lanes.has(group.id) ? 'lane' : 'group') : existing?.data.variant ?? 'group';
    if (existing && existing.type === 'group' && existing.parentId === parentId) {
      const unchanged =
        existing.data.label === group.label &&
        existing.data.variant === variant &&
        existing.data.direction === group.direction &&
        sameStyle(existing.data.style, group.style);
      if (unchanged) return existing;
      const data = { ...existing.data, label: group.label, variant };
      if (group.style) data.style = group.style;
      else delete data.style;
      if (group.direction) data.direction = group.direction;
      else delete data.direction;
      return { ...existing, data };
    }
    const metaPosition = parsed.layout?.nodes[group.id];
    const metaSize = parsed.layout?.sizes[group.id];
    if (!metaPosition) needsLayout.add(id);
    return {
      id,
      type: 'group',
      parentId,
      position: metaPosition ? { x: metaPosition[0], y: metaPosition[1] } : { x: 0, y: 0 },
      width: metaSize?.[0] ?? GROUP_MIN_SIZE.width,
      height: metaSize?.[1] ?? GROUP_MIN_SIZE.height,
      data: {
        label: group.label,
        variant,
        ...(group.style ? { style: group.style } : {}),
        ...(group.direction ? { direction: group.direction } : {}),
      },
    };
  });

  const shapes: FlowNode[] = parsed.nodes.map((parsedNode) => {
    const id = resolveId(parsedNode.id);
    const parentId = resolveParent(parsedNode.parent);
    const existing = currentNodes.get(id);
    if (existing && existing.type !== 'group' && existing.parentId === parentId) {
      if (existing.type === parsedNode.shape && existing.data.label === parsedNode.label && sameStyle(existing.data.style, parsedNode.style)) {
        return existing;
      }
      const data = { ...existing.data, label: parsedNode.label };
      if (parsedNode.style) data.style = parsedNode.style;
      else delete data.style;
      return { ...existing, type: parsedNode.shape, data };
    }
    const metaPosition = parsed.layout?.nodes[parsedNode.id];
    if (!metaPosition) needsLayout.add(id);
    return {
      id,
      type: parsedNode.shape,
      parentId,
      position: metaPosition ? { x: metaPosition[0], y: metaPosition[1] } : { x: 0, y: 0 },
      data: { label: parsedNode.label, ...(parsedNode.style ? { style: parsedNode.style } : {}) },
    };
  });

  let nodes = orderByParent([...groups, ...shapes]);

  const existingByPair = new Map<string, FlowEdge[]>();
  for (const edge of current.edges) {
    const pair = `${edge.source}->${edge.target}`;
    const list = existingByPair.get(pair) ?? [];
    list.push(edge);
    existingByPair.set(pair, list);
  }

  const edges: FlowEdge[] = [];
  const occurrences = new Map<string, number>();
  let skippedLoops = 0;
  for (const parsedEdge of parsed.edges) {
    const source = resolveId(parsedEdge.source);
    const target = resolveId(parsedEdge.target);
    if (source === target) {
      skippedLoops += 1;
      continue;
    }
    const pair = `${source}->${target}`;
    const occurrence = occurrences.get(pair) ?? 0;
    occurrences.set(pair, occurrence + 1);

    const existing = existingByPair.get(pair)?.[occurrence];
    const meta = parsed.layout?.edges[edgeLayoutKey(parsedEdge.source, parsedEdge.target, occurrence)];
    const baseData: FlowEdgeData = { ...DEFAULT_EDGE_DATA, ...existing?.data };
    const data: FlowEdgeData = {
      ...baseData,
      label: parsedEdge.label,
      stroke: parsedEdge.stroke,
      arrow: parsedEdge.arrow,
      lineType: existing?.data?.lineType ?? meta?.t ?? DEFAULT_EDGE_DATA.lineType,
    };
    if (parsedEdge.color) data.color = parsedEdge.color;
    else delete data.color;
    const waypoints = existing?.data?.waypoints ?? meta?.p?.map(([x, y]) => ({ x, y }));
    if (waypoints?.length) data.waypoints = waypoints;
    else delete data.waypoints;

    if (existing) {
      edges.push(JSON.stringify(existing.data) === JSON.stringify(data) ? existing : { ...existing, data });
    } else {
      edges.push({ id: nextEdgeId([...current.edges, ...edges], source, target), type: 'editable', source, target, data });
    }
  }
  if (skippedLoops > 0) warnings.push(msg('warn.selfLoops', { count: skippedLoops }));

  if (needsLayout.size > 0) {
    const boxes = computeLayout(nodes, edges, parsed.direction);
    if (needsLayout.size === nodes.length) {
      nodes = applyBoxes(nodes, boxes);
    } else {
      // Alinea el layout automático con lo que ya está colocado: desplazamiento medio de los nodos anclados.
      const lookup = byId(nodes);
      let dx = 0;
      let dy = 0;
      let count = 0;
      for (const node of nodes) {
        if (needsLayout.has(node.id) || node.type === 'group') continue;
        const box = boxes.get(node.id);
        if (!box) continue;
        const abs = absolutePosition(node, lookup);
        dx += abs.x - box.x;
        dy += abs.y - box.y;
        count += 1;
      }
      if (count > 0) {
        dx /= count;
        dy /= count;
      }
      const shifted = new Map<string, LaidOutBox>();
      for (const id of needsLayout) {
        const box = boxes.get(id);
        if (box) shifted.set(id, { ...box, x: box.x + dx, y: box.y + dy });
      }
      nodes = applyBoxes(nodes, shifted, needsLayout);
    }
  }
  nodes = fitGroupsToChildren(nodes);

  return { doc: { nodes: orderByParent(nodes), edges, direction: parsed.direction }, warnings };
}
