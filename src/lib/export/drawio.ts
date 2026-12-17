import { DEFAULT_EDGE_DATA, DIRECTIONS, type Direction, type FlowDocument, type FlowEdge, type FlowEdgeData, type FlowNode, type NodeStyle } from '@/types/flow';
import { getShape, isShapeId, type ShapeId } from '@/lib/shapes/registry';
import { getNodeSize } from '@/lib/layout/nodeSize';
import { nextEdgeId, nextGroupId, nextNodeId } from '@/lib/ids';
import { fitGroupsToChildren, orderByParent } from '@/lib/groups';
import { msg, type Message } from '@/lib/i18n';

/* ---------- exportación ---------- */

const DRAWIO_SHAPES: Record<ShapeId, string> = {
  process: 'rounded=0;',
  rounded: 'rounded=1;arcSize=30;',
  terminal: 'shape=mxgraph.flowchart.terminator;',
  decision: 'rhombus;',
  io: 'shape=parallelogram;perimeter=parallelogramPerimeter;',
  circle: 'ellipse;',
  text: 'text;strokeColor=none;fillColor=none;',
  subroutine: 'shape=process;backgroundOutline=1;',
  'lined-process': 'shape=mxgraph.flowchart.predefined_process;',
  'divided-process': 'rounded=0;',
  'multi-process': 'rounded=0;shadow=1;',
  'tagged-process': 'rounded=0;',
  hexagon: 'shape=hexagon;perimeter=hexagonPerimeter2;',
  trapezoid: 'shape=trapezoid;perimeter=trapezoidPerimeter;',
  'trapezoid-alt': 'shape=mxgraph.flowchart.manual_operation;',
  'manual-input': 'shape=mxgraph.flowchart.manual_input;',
  delay: 'shape=mxgraph.flowchart.delay;',
  'loop-limit': 'shape=mxgraph.flowchart.loop_limit;',
  odd: 'shape=offPageConnector;rotation=0;',
  card: 'shape=card;',
  database: 'shape=cylinder3;boundedLbl=1;size=10;',
  'lined-cylinder': 'shape=cylinder3;boundedLbl=1;size=10;',
  'h-cylinder': 'shape=mxgraph.flowchart.direct_data;',
  'internal-storage': 'shape=internalStorage;',
  'stored-data': 'shape=mxgraph.flowchart.stored_data;',
  display: 'shape=mxgraph.flowchart.display;',
  'lean-l': 'shape=parallelogram;perimeter=parallelogramPerimeter;flipH=1;',
  document: 'shape=document;boundedLbl=1;',
  'lined-document': 'shape=document;boundedLbl=1;',
  'multi-document': 'shape=mxgraph.flowchart.multi-document;',
  'tagged-document': 'shape=document;boundedLbl=1;',
  'paper-tape': 'shape=tape;',
  'manual-file': 'shape=mxgraph.flowchart.merge_or_storage;',
  start: 'ellipse;fillColor=#000000;',
  stop: 'ellipse;shape=doubleEllipse;',
  'double-circle': 'ellipse;shape=doubleEllipse;',
  junction: 'ellipse;fillColor=#000000;',
  fork: 'rounded=0;fillColor=#000000;',
  hourglass: 'shape=mxgraph.flowchart.collate;',
  summary: 'shape=mxgraph.flowchart.summing_function;',
  triangle: 'triangle;direction=north;',
  bolt: 'shape=mxgraph.flowchart.annotation_2;',
  comment: 'shape=mxgraph.flowchart.annotation_1;align=left;',
  'comment-right': 'shape=mxgraph.flowchart.annotation_1;flipH=1;align=right;',
  braces: 'shape=mxgraph.flowchart.annotation_2;',
};

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const htmlLabel = (label: string) =>
  label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');

function styleSuffix(style: NodeStyle | undefined): string {
  if (!style) return '';
  return [
    style.fill ? `fillColor=${style.fill};` : '',
    style.stroke ? `strokeColor=${style.stroke};` : '',
    style.color ? `fontColor=${style.color};` : '',
    style.fontSize ? `fontSize=${style.fontSize};` : '',
  ].join('');
}

function edgeStyle(data: FlowEdgeData): string {
  const route =
    data.lineType === 'straight'
      ? 'edgeStyle=none;'
      : data.lineType === 'bezier'
        ? 'edgeStyle=orthogonalEdgeStyle;curved=1;'
        : data.lineType === 'step'
          ? 'edgeStyle=orthogonalEdgeStyle;rounded=0;'
          : 'edgeStyle=orthogonalEdgeStyle;rounded=1;';
  return [
    route,
    'html=1;',
    `fsLine=${data.lineType};`,
    data.stroke === 'dashed' ? 'dashed=1;' : '',
    data.stroke === 'thick' ? 'strokeWidth=3;' : '',
    data.arrow ? '' : 'endArrow=none;',
    data.color ? `strokeColor=${data.color};` : '',
  ].join('');
}

/** Genera un archivo .drawio (XML sin comprimir) que diagrams.net abre directamente. */
export function exportDrawio(doc: FlowDocument, name: string): string {
  const cells: string[] = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>'];
  const cellId = (id: string) => `fs-${id}`;
  for (const node of orderByParent(doc.nodes)) {
    const parent = node.parentId ? cellId(node.parentId) : '1';
    const x = Math.round(node.position.x);
    const y = Math.round(node.position.y);
    if (node.type === 'group') {
      const lane = node.data.variant === 'lane';
      const style = lane
        ? 'swimlane;horizontal=0;startSize=32;html=1;fsGroup=lane;'
        : 'rounded=1;arcSize=4;dashed=1;fillColor=none;verticalAlign=top;align=left;spacingLeft=10;container=1;collapsible=0;html=1;fsGroup=group;';
      const directionKey = node.data.direction ? `fsDirection=${node.data.direction};` : '';
      cells.push(
        `<mxCell id="${cellId(node.id)}" value="${escapeXml(htmlLabel(node.data.label))}" style="${escapeXml(style + directionKey + styleSuffix(node.data.style))}" vertex="1" parent="${parent}"><mxGeometry x="${x}" y="${y}" width="${Math.round(node.width ?? 240)}" height="${Math.round(node.height ?? 160)}" as="geometry"/></mxCell>`,
      );
      continue;
    }
    const shape = getShape(node.type);
    const size = getNodeSize(node);
    const labelBelow = shape.label === 'below' ? 'labelPosition=center;verticalLabelPosition=bottom;verticalAlign=top;' : '';
    const style = `${DRAWIO_SHAPES[shape.id]}whiteSpace=wrap;html=1;${labelBelow}fsShape=${shape.id};${styleSuffix(node.data.style)}`;
    cells.push(
      `<mxCell id="${cellId(node.id)}" value="${escapeXml(htmlLabel(node.data.label))}" style="${escapeXml(style)}" vertex="1" parent="${parent}"><mxGeometry x="${x}" y="${y}" width="${Math.round(size.width)}" height="${Math.round(size.height)}" as="geometry"/></mxCell>`,
    );
  }
  for (const edge of doc.edges) {
    const data = { ...DEFAULT_EDGE_DATA, ...edge.data };
    const points = data.waypoints?.length
      ? `<Array as="points">${data.waypoints.map((p) => `<mxPoint x="${Math.round(p.x)}" y="${Math.round(p.y)}"/>`).join('')}</Array>`
      : '';
    cells.push(
      `<mxCell id="${cellId(edge.id)}" value="${escapeXml(htmlLabel(data.label))}" style="${escapeXml(edgeStyle(data))}" edge="1" parent="1" source="${cellId(edge.source)}" target="${cellId(edge.target)}"><mxGeometry relative="1" as="geometry">${points}</mxGeometry></mxCell>`,
    );
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="Flowchart Studio" type="device">
  <diagram name="${escapeXml(name)}" id="flowchart-studio">
    <mxGraphModel grid="1" gridSize="16" guides="1" connect="1" arrows="1" page="0">
      <root>
        ${cells.join('\n        ')}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
`;
}

/* ---------- importación ---------- */

export interface DrawioImport {
  doc: FlowDocument;
  name: string;
  warnings: Message[];
}

export class DrawioError extends Error {
  readonly msg: Message;
  constructor(message: Message) {
    super(message.key);
    this.msg = message;
  }
}

function parseStyle(style: string): { base: Set<string>; values: Map<string, string> } {
  const base = new Set<string>();
  const values = new Map<string, string>();
  for (const token of style.split(';')) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) base.add(trimmed);
    else values.set(trimmed.slice(0, eq), trimmed.slice(eq + 1));
  }
  return { base, values };
}

/** Deduce la forma del editor a partir del estilo de una celda de draw.io. */
function shapeFromStyle(base: Set<string>, values: Map<string, string>): ShapeId {
  const own = values.get('fsShape');
  if (own && isShapeId(own)) return own;
  const shape = (values.get('shape') ?? '').toLowerCase();
  const flowchart = shape.startsWith('mxgraph.flowchart.') ? shape.slice('mxgraph.flowchart.'.length) : '';
  const byFlowchart: Record<string, ShapeId> = {
    terminator: 'terminal', decision: 'decision', data: 'io', process: 'process', predefined_process: 'subroutine',
    database: 'database', document: 'document', 'multi-document': 'multi-document', manual_input: 'manual-input',
    manual_operation: 'trapezoid-alt', delay: 'delay', display: 'display', extract_or_measurement: 'triangle',
    merge_or_storage: 'manual-file', stored_data: 'stored-data', direct_data: 'h-cylinder', internal_storage: 'internal-storage',
    paper_tape: 'paper-tape', loop_limit: 'loop-limit', preparation: 'hexagon', summing_function: 'summary', or: 'summary',
    collate: 'hourglass', sort: 'decision', card: 'card', start_1: 'circle', start_2: 'circle', 'on-page_reference': 'junction',
    'off-page_reference': 'odd', annotation_1: 'comment', annotation_2: 'braces', sequential_data: 'h-cylinder',
  };
  if (flowchart && byFlowchart[flowchart]) return byFlowchart[flowchart];
  const byShape: Record<string, ShapeId> = {
    parallelogram: values.get('flipH') === '1' ? 'lean-l' : 'io', hexagon: 'hexagon', trapezoid: 'trapezoid', cylinder: 'database',
    cylinder3: 'database', document: 'document', process: 'subroutine', card: 'card', tape: 'paper-tape', internalstorage: 'internal-storage',
    doubleellipse: 'double-circle', offpageconnector: 'odd', step: 'odd', note: 'document', datastorage: 'stored-data',
  };
  if (shape && byShape[shape]) return byShape[shape];
  if (base.has('rhombus')) return 'decision';
  if (base.has('ellipse')) return values.get('fillColor') === '#000000' ? 'start' : 'circle';
  if (base.has('triangle')) return 'triangle';
  if (base.has('text')) return 'text';
  if (base.has('hexagon')) return 'hexagon';
  if (values.get('rounded') === '1') {
    const arc = Number(values.get('arcSize') ?? '10');
    return arc >= 40 ? 'terminal' : 'rounded';
  }
  return 'process';
}

function cleanColor(value: string | undefined): string | undefined {
  if (!value || value === 'none' || value === 'default' || value.startsWith('light-dark')) return undefined;
  return /^#[0-9a-f]{3,8}$/i.test(value) || /^[a-z]+$/i.test(value) ? value : undefined;
}

function labelFromValue(value: string, doc: Document): string {
  if (!value) return '';
  const container = doc.createElement('div');
  container.innerHTML = value.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p)>/gi, '\n');
  return (container.textContent ?? '').replace(/\u00a0/g, ' ').replace(/\n{2,}/g, '\n').trim();
}

async function inflateDiagram(text: string): Promise<string> {
  const binary = atob(text.trim());
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const inflated = await new Response(stream).text();
  return decodeURIComponent(inflated);
}

/** Importa un archivo .drawio / .xml de diagrams.net (comprimido o no). */
export async function importDrawio(xml: string): Promise<DrawioImport> {
  const parser = new DOMParser();
  let dom = parser.parseFromString(xml, 'application/xml');
  if (dom.querySelector('parsererror')) throw new DrawioError(msg('import.drawioInvalid'));
  const diagram = dom.querySelector('diagram');
  const name = diagram?.getAttribute('name') ?? 'draw.io';
  if (diagram && !diagram.querySelector('mxGraphModel')) {
    try {
      dom = parser.parseFromString(await inflateDiagram(diagram.textContent ?? ''), 'application/xml');
    } catch {
      throw new DrawioError(msg('import.drawioInvalid'));
    }
  }
  const cells = [...dom.querySelectorAll('mxCell')];
  if (cells.length === 0) throw new DrawioError(msg('import.drawioEmpty'));

  const warnings: Message[] = [];
  const htmlDoc = document.implementation.createHTMLDocument('');
  const idMap = new Map<string, string>();
  const sourceParent = new Map<string, string>();
  const nodes: FlowNode[] = [];
  const layerIds = new Set(cells.filter((cell) => !cell.getAttribute('parent') || (cell.getAttribute('vertex') !== '1' && cell.getAttribute('edge') !== '1')).map((cell) => cell.getAttribute('id') ?? ''));

  for (const cell of cells) {
    if (cell.getAttribute('vertex') !== '1') continue;
    const sourceId = cell.getAttribute('id') ?? '';
    const { base, values } = parseStyle(cell.getAttribute('style') ?? '');
    const geometry = cell.querySelector('mxGeometry');
    const x = Number(geometry?.getAttribute('x') ?? 0) || 0;
    const y = Number(geometry?.getAttribute('y') ?? 0) || 0;
    const width = Number(geometry?.getAttribute('width') ?? 0) || undefined;
    const height = Number(geometry?.getAttribute('height') ?? 0) || undefined;
    const isGroup = base.has('swimlane') || values.get('container') === '1' || values.has('fsGroup') || base.has('group');
    const id = isGroup ? nextGroupId(nodes) : nextNodeId(nodes);
    idMap.set(sourceId, id);
    const style: NodeStyle = {};
    const fill = cleanColor(values.get('fillColor'));
    const stroke = cleanColor(values.get('strokeColor'));
    const color = cleanColor(values.get('fontColor'));
    const fontSize = Number(values.get('fontSize'));
    const shape = isGroup ? null : shapeFromStyle(base, values);
    const solidDefault = shape === 'start' || shape === 'junction' || shape === 'fork';
    if (fill && !solidDefault) style.fill = fill;
    if (stroke) style.stroke = stroke;
    if (color) style.color = color;
    if (Number.isFinite(fontSize) && fontSize > 0 && fontSize !== 12) style.fontSize = Math.round(fontSize);
    const data = { label: labelFromValue(cell.getAttribute('value') ?? '', htmlDoc), ...(Object.keys(style).length ? { style } : {}) };
    if (isGroup) {
      const lane = base.has('swimlane') || values.get('fsGroup') === 'lane';
      const rawDirection = values.get('fsDirection');
      const direction = rawDirection && (DIRECTIONS as readonly string[]).includes(rawDirection) ? (rawDirection as Direction) : undefined;
      nodes.push({
        id,
        type: 'group',
        position: { x, y },
        width: width ?? 240,
        height: height ?? 160,
        data: { ...data, variant: lane ? 'lane' : 'group', ...(direction ? { direction } : {}) },
      });
    } else {
      nodes.push({ id, type: shape ?? 'process', position: { x, y }, data });
    }
    const parentAttr = cell.getAttribute('parent');
    if (parentAttr) sourceParent.set(id, parentAttr);
  }

  for (const node of nodes) {
    const parent = sourceParent.get(node.id);
    if (parent && !layerIds.has(parent)) {
      const mapped = idMap.get(parent);
      if (mapped && nodes.find((candidate) => candidate.id === mapped)?.type === 'group') node.parentId = mapped;
    }
  }

  const edges: FlowEdge[] = [];
  let dangling = 0;
  for (const cell of cells) {
    if (cell.getAttribute('edge') !== '1') continue;
    const source = idMap.get(cell.getAttribute('source') ?? '');
    const target = idMap.get(cell.getAttribute('target') ?? '');
    if (!source || !target || source === target) {
      dangling += 1;
      continue;
    }
    const { values } = parseStyle(cell.getAttribute('style') ?? '');
    const ownLine = values.get('fsLine');
    const lineType: FlowEdgeData['lineType'] =
      ownLine === 'smoothstep' || ownLine === 'step' || ownLine === 'bezier' || ownLine === 'straight'
        ? ownLine
        : values.get('edgeStyle') === 'none'
          ? 'straight'
          : values.get('curved') === '1'
            ? 'bezier'
            : values.get('rounded') === '0'
              ? 'step'
              : 'smoothstep';
    const strokeWidth = Number(values.get('strokeWidth') ?? '1');
    const points = [...cell.querySelectorAll('Array[as="points"] mxPoint')].map((point) => ({
      x: Number(point.getAttribute('x') ?? 0) || 0,
      y: Number(point.getAttribute('y') ?? 0) || 0,
    }));
    const data: FlowEdgeData = {
      label: labelFromValue(cell.getAttribute('value') ?? '', htmlDoc),
      lineType,
      stroke: values.get('dashed') === '1' ? 'dashed' : strokeWidth >= 3 ? 'thick' : 'solid',
      arrow: values.get('endArrow') !== 'none',
      ...(cleanColor(values.get('strokeColor')) ? { color: cleanColor(values.get('strokeColor')) } : {}),
      ...(points.length ? { waypoints: points } : {}),
    };
    edges.push({ id: nextEdgeId(edges, source, target), type: 'editable', source, target, data });
  }
  if (dangling > 0) warnings.push(msg('warn.drawioDangling', { count: dangling }));

  return { doc: { nodes: fitGroupsToChildren(orderByParent(nodes)), edges, direction: 'TD' }, name, warnings };
}
