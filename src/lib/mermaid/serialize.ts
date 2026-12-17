import { DEFAULT_EDGE_DATA, type FlowDocument } from '@/types/flow';
import { buildIdMap, formatLabel } from './text';
import { edgeOperator, LAYOUT_PREFIX, SHAPE_DELIMITERS, type LayoutMeta } from './shapes';

export interface SerializeOptions {
  /** Incluye el comentario `%% @layout` con posiciones y trazados (por defecto: true). */
  includeLayout?: boolean;
}

/** Clave estable de una arista dentro del código: origen, destino y nº de aparición del par. */
export function edgeLayoutKey(source: string, target: string, occurrence: number): string {
  return `${source}->${target}#${occurrence}`;
}

/**
 * Convierte el documento del editor en código Mermaid `flowchart`.
 * Es una función pura: el código es siempre una proyección del estado, nunca una segunda fuente de verdad.
 */
export function serializeToMermaid(doc: FlowDocument, options: SerializeOptions = {}): string {
  const includeLayout = options.includeLayout ?? true;
  const idMap = buildIdMap(doc.nodes.map((node) => node.id));
  const lines: string[] = [`flowchart ${doc.direction}`];
  const layout: LayoutMeta = { nodes: {}, edges: {} };

  for (const node of doc.nodes) {
    const mermaidId = idMap.get(node.id);
    if (!mermaidId) continue;
    const [open, close] = SHAPE_DELIMITERS[node.type ?? 'process'];
    lines.push(`    ${mermaidId}${open}${formatLabel(node.data.label)}${close}`);
    layout.nodes[mermaidId] = [Math.round(node.position.x), Math.round(node.position.y)];
  }

  const occurrences = new Map<string, number>();
  for (const edge of doc.edges) {
    const source = idMap.get(edge.source);
    const target = idMap.get(edge.target);
    if (!source || !target) continue;
    const data = edge.data ?? DEFAULT_EDGE_DATA;
    const pair = `${source}->${target}`;
    const occurrence = occurrences.get(pair) ?? 0;
    occurrences.set(pair, occurrence + 1);

    const operator = edgeOperator(data.stroke, data.arrow);
    const label = data.label.trim();
    lines.push(
      label
        ? `    ${source} ${operator}|${formatLabel(label)}| ${target}`
        : `    ${source} ${operator} ${target}`,
    );
    if (data.lineType !== DEFAULT_EDGE_DATA.lineType) {
      layout.edges[edgeLayoutKey(source, target, occurrence)] = data.lineType;
    }
  }

  if (includeLayout && doc.nodes.length > 0) {
    const meta: Partial<LayoutMeta> = { nodes: layout.nodes };
    if (Object.keys(layout.edges).length > 0) meta.edges = layout.edges;
    lines.push('');
    lines.push(`${LAYOUT_PREFIX}${JSON.stringify(meta)}`);
  }

  return `${lines.join('\n')}\n`;
}
