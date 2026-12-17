import { DEFAULT_EDGE_DATA, type FlowDocument, type FlowNode, type NodeStyle } from '@/types/flow';
import { getShape } from '@/lib/shapes/registry';
import { buildIdMap, encodeLabel, formatLabel } from './text';
import { edgeOperator, LAYOUT_PREFIX, type LayoutMeta } from './syntax';

export interface SerializeOptions {
  /** Incluye el comentario `%% @layout` con posiciones, tamaños y trazados (por defecto: true). */
  includeLayout?: boolean;
}

/** Clave estable de una arista dentro del código: origen, destino y nº de aparición del par. */
export function edgeLayoutKey(source: string, target: string, occurrence: number): string {
  return `${source}->${target}#${occurrence}`;
}

export function styleToMermaid(style: NodeStyle | undefined): string {
  if (!style) return '';
  const parts: string[] = [];
  if (style.fill) parts.push(`fill:${style.fill}`);
  if (style.stroke) parts.push(`stroke:${style.stroke}`);
  if (style.color) parts.push(`color:${style.color}`);
  if (style.fontSize) parts.push(`font-size:${style.fontSize}px`);
  return parts.join(',');
}

function nodeDeclaration(node: FlowNode, mermaidId: string): string {
  const shape = getShape(node.type);
  if (shape.classic) {
    const [open, close] = shape.classic;
    return `${mermaidId}${open}${formatLabel(node.data.label)}${close}`;
  }
  const label = node.data.label.trim();
  return `${mermaidId}@{ shape: ${shape.mermaid}, label: "${encodeLabel(label === '' ? ' ' : label)}" }`;
}

const round = (value: number) => Math.round(value);

/**
 * Convierte el documento del editor en código Mermaid `flowchart`.
 * Función pura: el código es siempre una proyección del estado, nunca una segunda fuente de verdad.
 */
export function serializeToMermaid(doc: FlowDocument, options: SerializeOptions = {}): string {
  const includeLayout = options.includeLayout ?? true;
  const idMap = buildIdMap(doc.nodes.map((node) => node.id));
  const lines: string[] = [`flowchart ${doc.direction}`];
  const layout: LayoutMeta = { nodes: {}, sizes: {}, lanes: [], edges: {} };
  const styleLines: string[] = [];

  const known = new Set(doc.nodes.map((node) => node.id));
  const children = new Map<string | null, FlowNode[]>();
  for (const node of doc.nodes) {
    const parent = node.parentId && known.has(node.parentId) ? node.parentId : null;
    const list = children.get(parent) ?? [];
    list.push(node);
    children.set(parent, list);
  }

  const emit = (parent: string | null, depth: number) => {
    const indent = '    '.repeat(depth);
    for (const node of children.get(parent) ?? []) {
      const mermaidId = idMap.get(node.id);
      if (!mermaidId) continue;
      layout.nodes[mermaidId] = [round(node.position.x), round(node.position.y)];
      const style = styleToMermaid(node.data.style);
      if (style) styleLines.push(`    style ${mermaidId} ${style}`);
      if (node.type === 'group') {
        lines.push(`${indent}subgraph ${mermaidId} [${formatLabel(node.data.label)}]`);
        emit(node.id, depth + 1);
        lines.push(`${indent}end`);
        const width = node.width ?? node.measured?.width;
        const height = node.height ?? node.measured?.height;
        if (width && height) layout.sizes[mermaidId] = [round(width), round(height)];
        if (node.data.variant === 'lane') layout.lanes.push(mermaidId);
      } else {
        lines.push(`${indent}${nodeDeclaration(node, mermaidId)}`);
      }
    }
  };
  emit(null, 1);

  const isGroup = new Set(doc.nodes.filter((node) => node.type === 'group').map((node) => node.id));
  const occurrences = new Map<string, number>();
  let edgeIndex = 0;
  for (const edge of doc.edges) {
    const source = idMap.get(edge.source);
    const target = idMap.get(edge.target);
    if (!source || !target || isGroup.has(edge.source) || isGroup.has(edge.target)) continue;
    const data = { ...DEFAULT_EDGE_DATA, ...edge.data };
    const pair = `${source}->${target}`;
    const occurrence = occurrences.get(pair) ?? 0;
    occurrences.set(pair, occurrence + 1);

    const operator = edgeOperator(data.stroke, data.arrow);
    const label = data.label.trim();
    lines.push(label ? `    ${source} ${operator}|${formatLabel(label)}| ${target}` : `    ${source} ${operator} ${target}`);
    if (data.color) styleLines.push(`    linkStyle ${edgeIndex} stroke:${data.color}`);

    const key = edgeLayoutKey(source, target, occurrence);
    const lineType = data.lineType !== DEFAULT_EDGE_DATA.lineType ? data.lineType : undefined;
    const points = data.waypoints?.length ? data.waypoints.map((point) => [round(point.x), round(point.y)] as [number, number]) : undefined;
    if (lineType || points) layout.edges[key] = { ...(lineType ? { t: lineType } : {}), ...(points ? { p: points } : {}) };
    edgeIndex += 1;
  }

  lines.push(...styleLines);

  if (includeLayout && doc.nodes.length > 0) {
    const meta: Partial<LayoutMeta> = { nodes: layout.nodes };
    if (Object.keys(layout.sizes).length > 0) meta.sizes = layout.sizes;
    if (layout.lanes.length > 0) meta.lanes = layout.lanes;
    if (Object.keys(layout.edges).length > 0) meta.edges = layout.edges;
    lines.push('');
    lines.push(`${LAYOUT_PREFIX}${JSON.stringify(meta)}`);
  }

  return `${lines.join('\n')}\n`;
}
