import { DEFAULT_EDGE_DATA, type FlowDocument, type FlowEdge, type FlowNode } from '@/types/flow';
import { computeLayout } from '@/lib/layout/dagre';
import { nextEdgeId } from '@/lib/ids';
import type { ParsedGraph } from './parse';
import { edgeLayoutKey } from './serialize';
import { buildIdMap } from './text';

export interface MergeResult {
  doc: FlowDocument;
  warnings: string[];
}

/**
 * Fusiona un grafo parseado desde Mermaid con el documento actual del lienzo.
 *
 * Prioridad de posiciones: nodo existente en el lienzo > comentario @layout > layout automático (dagre).
 * Así, editar el código no "salta" el diagrama: solo los nodos nuevos sin posición se colocan solos.
 * Las aristas se identifican por (origen, destino, nº de aparición) para conservar su id y su trazado.
 */
export function mergeParsedGraph(parsed: ParsedGraph, current: FlowDocument): MergeResult {
  const warnings: string[] = [];
  const toMermaid = buildIdMap(current.nodes.map((node) => node.id));
  const fromMermaid = new Map<string, string>();
  for (const [storeId, mermaidId] of toMermaid) fromMermaid.set(mermaidId, storeId);
  const resolveId = (mermaidId: string) => fromMermaid.get(mermaidId) ?? mermaidId;

  const currentNodes = new Map(current.nodes.map((node) => [node.id, node]));
  const needsLayout = new Set<string>();

  const nodes: FlowNode[] = parsed.nodes.map((parsedNode) => {
    const id = resolveId(parsedNode.id);
    const existing = currentNodes.get(id);
    if (existing) {
      if (existing.type === parsedNode.shape && existing.data.label === parsedNode.label) return existing;
      return { ...existing, type: parsedNode.shape, data: { ...existing.data, label: parsedNode.label } };
    }
    const metaPosition = parsed.layout?.nodes[parsedNode.id];
    if (!metaPosition) needsLayout.add(id);
    return {
      id,
      type: parsedNode.shape,
      position: metaPosition ? { x: metaPosition[0], y: metaPosition[1] } : { x: 0, y: 0 },
      data: { label: parsedNode.label },
    };
  });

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
    const baseData = existing?.data ?? DEFAULT_EDGE_DATA;
    const lineType =
      existing?.data?.lineType ??
      parsed.layout?.edges[edgeLayoutKey(parsedEdge.source, parsedEdge.target, occurrence)] ??
      DEFAULT_EDGE_DATA.lineType;
    const data = {
      ...baseData,
      label: parsedEdge.label,
      stroke: parsedEdge.stroke,
      arrow: parsedEdge.arrow,
      lineType,
    };

    if (existing) {
      const unchanged =
        existing.data?.label === data.label &&
        existing.data?.stroke === data.stroke &&
        existing.data?.arrow === data.arrow &&
        existing.data?.lineType === data.lineType;
      edges.push(unchanged ? existing : { ...existing, data });
    } else {
      edges.push({
        id: nextEdgeId([...current.edges, ...edges], source, target),
        type: 'editable',
        source,
        target,
        data,
      });
    }
  }
  if (skippedLoops > 0) {
    warnings.push(`Se omitieron ${skippedLoops} conexión(es) de un nodo consigo mismo: el lienzo no las representa.`);
  }

  if (needsLayout.size > 0) {
    const auto = computeLayout(nodes, edges, parsed.direction);
    const anchored = nodes.filter((node) => !needsLayout.has(node.id));
    let dx = 0;
    let dy = 0;
    if (anchored.length > 0) {
      for (const node of anchored) {
        const laid = auto.get(node.id);
        if (!laid) continue;
        dx += node.position.x - laid.x;
        dy += node.position.y - laid.y;
      }
      dx /= anchored.length;
      dy /= anchored.length;
    }
    for (let index = 0; index < nodes.length; index += 1) {
      const node = nodes[index];
      if (!node || !needsLayout.has(node.id)) continue;
      const laid = auto.get(node.id);
      if (laid) nodes[index] = { ...node, position: { x: Math.round(laid.x + dx), y: Math.round(laid.y + dy) } };
    }
  }

  return { doc: { nodes, edges, direction: parsed.direction }, warnings };
}
