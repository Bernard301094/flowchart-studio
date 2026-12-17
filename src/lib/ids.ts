import type { FlowEdge, FlowNode } from '@/types/flow';

/**
 * Siguiente id legible para un nodo nuevo (N1, N2, …). Ids cortos y válidos en Mermaid
 * hacen que el código generado sea fácil de leer y editar a mano.
 */
export function nextNodeId(nodes: readonly Pick<FlowNode, 'id'>[]): string {
  let max = 0;
  for (const node of nodes) {
    const match = /^N(\d+)$/.exec(node.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `N${max + 1}`;
}

/** Id único para una arista entre dos nodos; admite varias aristas paralelas. */
export function nextEdgeId(
  edges: readonly Pick<FlowEdge, 'id'>[],
  source: string,
  target: string,
): string {
  const used = new Set(edges.map((edge) => edge.id));
  let index = 0;
  while (used.has(`e-${source}-${target}-${index}`)) index += 1;
  return `e-${source}-${target}-${index}`;
}

/** Siguiente id legible para un grupo (G1, G2, …). */
export function nextGroupId(nodes: readonly Pick<FlowNode, 'id'>[]): string {
  let max = 0;
  for (const node of nodes) {
    const match = /^G(\d+)$/.exec(node.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `G${max + 1}`;
}

/** Id aleatorio corto (diagramas, salas de colaboración). */
export function randomId(length = 10): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}
