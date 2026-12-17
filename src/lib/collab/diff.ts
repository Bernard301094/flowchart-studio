import type { Direction, FlowDocument } from '@/types/flow';
import { documentSchema, fromPlainDocument, toPlainDocument, type PlainDocument } from '@/lib/schema';

export type PlainNode = PlainDocument['nodes'][number];
export type PlainEdge = PlainDocument['edges'][number];

/** Representación estable (sin selección ni medidas) de cada elemento, indexada por id y serializada. */
export interface ElementSnapshot {
  nodes: Map<string, string>;
  edges: Map<string, string>;
  direction: Direction;
}

export function snapshotDocument(doc: FlowDocument): ElementSnapshot {
  const plain = toPlainDocument(doc);
  return {
    nodes: new Map(plain.nodes.map((node) => [node.id, JSON.stringify(node)])),
    edges: new Map(plain.edges.map((edge) => [edge.id, JSON.stringify(edge)])),
    direction: plain.direction,
  };
}

export interface MapDiff {
  set: [id: string, json: string][];
  remove: string[];
}

export function diffMaps(previous: Map<string, string>, next: Map<string, string>): MapDiff {
  const set: [string, string][] = [];
  const remove: string[] = [];
  for (const [id, json] of next) if (previous.get(id) !== json) set.push([id, json]);
  for (const id of previous.keys()) if (!next.has(id)) remove.push(id);
  return { set, remove };
}

export function isEmptyDiff(diff: MapDiff): boolean {
  return diff.set.length === 0 && diff.remove.length === 0;
}

/** Reconstruye un documento a partir del contenido de la sala; descarta elementos inválidos. */
export function documentFromRoom(
  nodes: readonly unknown[],
  edges: readonly unknown[],
  direction: unknown,
): FlowDocument | null {
  const parsed = documentSchema.safeParse({
    direction: direction === 'LR' || direction === 'RL' || direction === 'BT' ? direction : 'TD',
    nodes,
    edges,
  });
  if (!parsed.success) {
    // Valida elemento a elemento para no perder toda la sala por un registro corrupto.
    const validNodes = nodes.filter((node) => documentSchema.shape.nodes.element.safeParse(node).success);
    const validEdges = edges.filter((edge) => documentSchema.shape.edges.element.safeParse(edge).success);
    const retry = documentSchema.safeParse({ direction: 'TD', nodes: validNodes, edges: validEdges });
    return retry.success ? fromPlainDocument(retry.data).doc : null;
  }
  return fromPlainDocument(parsed.data).doc;
}
