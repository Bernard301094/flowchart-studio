import type { Direction, EdgeLineType, EdgeStroke, NodeStyle } from '@/types/flow';
import { msg, type Message } from '@/lib/i18n';
import { CLASSIC_SYNTAX, shapeFromMermaidName, type ShapeId } from '@/lib/shapes/registry';
import { LAYOUT_PREFIX, type EdgeLayoutMeta, type LayoutMeta } from './syntax';
import { readLabel } from './text';

export interface ParsedNode {
  id: string;
  shape: ShapeId;
  label: string;
  style?: NodeStyle;
  /** Id del subgraph al que pertenece, o null si está en el nivel superior. */
  parent: string | null;
}

export interface ParsedGroup {
  id: string;
  label: string;
  parent: string | null;
  style?: NodeStyle;
  /** `direction X` dentro del subgraph. */
  direction?: Direction;
}

export interface ParsedEdge {
  source: string;
  target: string;
  label: string;
  stroke: EdgeStroke;
  arrow: boolean;
  color?: string;
}

export interface ParsedGraph {
  direction: Direction;
  nodes: ParsedNode[];
  groups: ParsedGroup[];
  edges: ParsedEdge[];
  layout: LayoutMeta | null;
  warnings: Message[];
}

export class MermaidSyntaxError extends Error {
  readonly line: number | null;
  readonly msg: Message;

  constructor(message: Message, line: number | null) {
    super(message.key);
    this.name = 'MermaidSyntaxError';
    this.msg = message;
    this.line = line;
  }
}

interface LinkToken {
  stroke: EdgeStroke;
  arrow: boolean;
  label: string;
}

interface NodeRef {
  id: string;
  shape?: ShapeId;
  label?: string;
  className?: string;
}

const HEADER = /^(flowchart|graph)\b[ \t]*(TD|TB|LR|RL|BT)?[ \t]*;?/i;
const OTHER_DIAGRAM =
  /^(sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|gantt|pie|journey|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|C4\w+|sankey(-beta)?|xychart(-beta)?|block(-beta)?|architecture(-beta)?|kanban|packet(-beta)?|radar(-beta)?)\b/;
const NODE_ID = /^[\p{L}\p{N}_]+/u;
const EDGE_ID_PREFIX = /^[\p{L}\p{N}_]+@(?=[-=<])/u;
const ARROW_LINK = /^<?(?:-{2,}|={2,}|-\.+-)>/;
const OX_LINK = /^<?(?:-{2,}|={2,}|-\.+-)[ox](?=\s|$)/;
const OPEN_LINK = /^(?:-{3,}|={3,}|-\.+-)(?![->.=])/;
const LABELED_LINK = /^(<)?(--|==|-\.)(?![->.=])\s*(.+?)\s*(-{2,}>|-{3,}|={2,}>|={3,}|\.+->|\.+-)(?![->=.])/;
const PIPE_LABEL = /^\|([^|]*)\|/;
const CLASS_SUFFIX = /^:::([\w-]+)/;
const LINE_TYPES: readonly EdgeLineType[] = ['smoothstep', 'bezier', 'straight', 'step'];

function normalizeDirection(raw: string | undefined): Direction {
  const value = (raw ?? 'TD').toUpperCase();
  if (value === 'TB') return 'TD';
  if (value === 'LR' || value === 'RL' || value === 'BT' || value === 'TD') return value;
  return 'TD';
}

function strokeFromOperator(operator: string): EdgeStroke {
  if (operator.includes('=')) return 'thick';
  if (operator.includes('.')) return 'dashed';
  return 'solid';
}

/** Divide una línea en sentencias por `;`, respetando comillas y delimitadores. */
function splitStatements(line: string): string[] {
  const parts: string[] = [];
  let current = '';
  let inQuote = false;
  let depth = 0;
  for (const char of line) {
    if (char === '"') inQuote = !inQuote;
    if (!inQuote) {
      if (char === '[' || char === '(' || char === '{') depth += 1;
      if (char === ']' || char === ')' || char === '}') depth = Math.max(0, depth - 1);
      if (char === ';' && depth === 0) {
        parts.push(current);
        current = '';
        continue;
      }
    }
    current += char;
  }
  parts.push(current);
  return parts;
}

/** Convierte `fill:#fff,stroke:#000,color:#111,font-size:14px` en un NodeStyle. */
export function parseStyleProps(raw: string): NodeStyle {
  const style: NodeStyle = {};
  for (const declaration of raw.split(',')) {
    const separator = declaration.indexOf(':');
    if (separator === -1) continue;
    const key = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration.slice(separator + 1).trim().replace(/;$/, '');
    if (!value) continue;
    if (key === 'fill') style.fill = value;
    else if (key === 'stroke') style.stroke = value;
    else if (key === 'color') style.color = value;
    else if (key === 'font-size') {
      const size = Number.parseFloat(value);
      if (Number.isFinite(size) && size > 0) style.fontSize = Math.round(size);
    }
  }
  return style;
}

function isEmptyStyle(style: NodeStyle | undefined): boolean {
  return !style || Object.keys(style).length === 0;
}

function parseLayoutComment(json: string, warnings: Message[]): LayoutMeta | null {
  try {
    const raw: unknown = JSON.parse(json);
    if (typeof raw !== 'object' || raw === null) throw new Error('not an object');
    const record = raw as Record<string, unknown>;
    const meta: LayoutMeta = { nodes: {}, sizes: {}, lanes: [], edges: {} };
    const isPair = (value: unknown): value is [number, number] =>
      Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === 'number' && Number.isFinite(item));
    if (typeof record.nodes === 'object' && record.nodes !== null) {
      for (const [id, value] of Object.entries(record.nodes as Record<string, unknown>)) {
        if (isPair(value)) meta.nodes[id] = [value[0], value[1]];
      }
    }
    if (typeof record.sizes === 'object' && record.sizes !== null) {
      for (const [id, value] of Object.entries(record.sizes as Record<string, unknown>)) {
        if (isPair(value) && value[0] > 0 && value[1] > 0) meta.sizes[id] = [value[0], value[1]];
      }
    }
    if (Array.isArray(record.lanes)) {
      meta.lanes = record.lanes.filter((value): value is string => typeof value === 'string');
    }
    if (typeof record.edges === 'object' && record.edges !== null) {
      for (const [key, value] of Object.entries(record.edges as Record<string, unknown>)) {
        if (typeof value === 'string' && (LINE_TYPES as readonly string[]).includes(value)) {
          meta.edges[key] = { t: value as EdgeLineType };
        } else if (typeof value === 'object' && value !== null) {
          const entry = value as Record<string, unknown>;
          const edgeMeta: EdgeLayoutMeta = {};
          if (typeof entry.t === 'string' && (LINE_TYPES as readonly string[]).includes(entry.t)) edgeMeta.t = entry.t as EdgeLineType;
          if (Array.isArray(entry.p)) {
            const points = entry.p.filter(isPair).map(([x, y]) => [x, y] as [number, number]);
            if (points.length > 0) edgeMeta.p = points;
          }
          if (edgeMeta.t || edgeMeta.p) meta.edges[key] = edgeMeta;
        }
      }
    }
    return meta;
  } catch {
    warnings.push(msg('warn.layoutInvalid'));
    return null;
  }
}

/** Lee `key: valor, key: "valor"` de un bloque `@{ … }`. */
function parseAttributes(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  let index = 0;
  while (index < raw.length) {
    while (index < raw.length && /[\s,]/.test(raw[index] ?? '')) index += 1;
    const keyMatch = /^[\w-]+/.exec(raw.slice(index));
    if (!keyMatch) break;
    const key = keyMatch[0];
    index += key.length;
    while (index < raw.length && /\s/.test(raw[index] ?? '')) index += 1;
    if (raw[index] !== ':') break;
    index += 1;
    while (index < raw.length && /\s/.test(raw[index] ?? '')) index += 1;
    let value = '';
    const quote = raw[index];
    if (quote === '"' || quote === "'") {
      const end = raw.indexOf(quote, index + 1);
      value = raw.slice(index + 1, end === -1 ? raw.length : end);
      index = end === -1 ? raw.length : end + 1;
    } else {
      const end = raw.indexOf(',', index);
      value = raw.slice(index, end === -1 ? raw.length : end).trim();
      index = end === -1 ? raw.length : end;
    }
    result[key.toLowerCase()] = value;
  }
  return result;
}

class StatementParser {
  private pos = 0;

  constructor(
    private readonly src: string,
    private readonly line: number,
    private readonly warn: (message: Message) => void,
  ) {}

  private get rest(): string {
    return this.src.slice(this.pos);
  }

  private skipWhitespace(): void {
    while (this.pos < this.src.length && /\s/.test(this.src[this.pos] ?? '')) this.pos += 1;
  }

  private fail(message: Message): never {
    throw new MermaidSyntaxError(message, this.line);
  }

  private excerpt(): string {
    const text = this.rest.trim();
    return text.length > 24 ? `${text.slice(0, 24)}…` : text;
  }

  parse(onNode: (ref: NodeRef) => void, onEdge: (from: string, to: string, link: LinkToken) => void): void {
    this.skipWhitespace();
    let previous = this.parseGroup();
    previous.forEach(onNode);
    for (;;) {
      this.skipWhitespace();
      if (this.pos >= this.src.length) break;
      const link = this.parseLink();
      if (!link) this.fail(msg('parse.unrecognized', { near: this.excerpt() }));
      this.skipWhitespace();
      if (this.pos >= this.src.length) this.fail(msg('parse.missingTarget'));
      const next = this.parseGroup();
      next.forEach(onNode);
      for (const from of previous) {
        for (const to of next) onEdge(from.id, to.id, link);
      }
      previous = next;
    }
  }

  private parseGroup(): NodeRef[] {
    const refs = [this.parseNode()];
    for (;;) {
      this.skipWhitespace();
      if (this.src[this.pos] !== '&') break;
      this.pos += 1;
      this.skipWhitespace();
      refs.push(this.parseNode());
    }
    return refs;
  }

  private parseNode(): NodeRef {
    const idMatch = NODE_ID.exec(this.rest);
    if (!idMatch) this.fail(msg('parse.expectedNode', { near: this.excerpt() }));
    const id = idMatch[0];
    this.pos += id.length;
    const ref: NodeRef = { id };

    if (this.rest.startsWith('@{')) {
      const end = this.findAttributesEnd(this.pos + 2);
      if (end === -1) this.fail(msg('parse.unclosedAttributes', { id }));
      const attributes = parseAttributes(this.src.slice(this.pos + 2, end));
      this.pos = end + 1;
      if (attributes.shape !== undefined) {
        const shape = shapeFromMermaidName(attributes.shape);
        if (shape) ref.shape = shape;
        else {
          ref.shape = 'process';
          this.warn(msg('warn.unknownShape', { line: this.line, name: attributes.shape, id }));
        }
      }
      if (attributes.label !== undefined) ref.label = readLabel(`"${attributes.label}"`);
    } else {
      const syntax = CLASSIC_SYNTAX.find((candidate) => this.rest.startsWith(candidate.open));
      if (syntax) {
        this.pos += syntax.open.length;
        const { label, shape } = this.readShapeText(id, syntax.open, syntax.closes);
        ref.label = label;
        ref.shape = shape;
      }
    }

    const classMatch = CLASS_SUFFIX.exec(this.rest);
    if (classMatch) {
      this.pos += classMatch[0].length;
      ref.className = classMatch[1];
    }
    return ref;
  }

  private findAttributesEnd(from: number): number {
    let quote: string | null = null;
    for (let index = from; index < this.src.length; index += 1) {
      const char = this.src[index];
      if (quote) {
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === '}') {
        return index;
      }
    }
    return -1;
  }

  private readShapeText(
    id: string,
    open: string,
    closes: readonly { close: string; shape: ShapeId }[],
  ): { label: string; shape: ShapeId } {
    if (this.src[this.pos] === '"') {
      const end = this.src.indexOf('"', this.pos + 1);
      if (end === -1) this.fail(msg('parse.unclosedQuote', { id }));
      const text = this.src.slice(this.pos, end + 1);
      this.pos = end + 1;
      const match = closes.find((candidate) => this.rest.startsWith(candidate.close));
      if (!match) this.fail(msg('parse.unclosedShape', { open, id }));
      this.pos += match.close.length;
      return { label: readLabel(text), shape: match.shape };
    }

    let best = -1;
    let bestMatch: { close: string; shape: ShapeId } | null = null;
    for (const candidate of closes) {
      const index = this.src.indexOf(candidate.close, this.pos);
      if (index !== -1 && (best === -1 || index < best)) {
        best = index;
        bestMatch = candidate;
      }
    }
    if (best === -1 || !bestMatch) this.fail(msg('parse.unclosedShape', { open, id }));
    const text = this.src.slice(this.pos, best);
    this.pos = best + bestMatch.close.length;
    return { label: readLabel(text), shape: bestMatch.shape };
  }

  private parseLink(): LinkToken | null {
    const edgeId = EDGE_ID_PREFIX.exec(this.rest);
    if (edgeId) {
      this.pos += edgeId[0].length;
      this.warn(msg('warn.edgeId', { line: this.line, id: edgeId[0] }));
    }

    const simple = ARROW_LINK.exec(this.rest) ?? OX_LINK.exec(this.rest) ?? OPEN_LINK.exec(this.rest);
    if (simple) {
      const operator = simple[0];
      this.pos += operator.length;
      if (operator.startsWith('<')) this.warn(msg('warn.bidirectional', { line: this.line }));
      if (/[ox]$/.test(operator)) this.warn(msg('warn.arrowEnding', { line: this.line, end: operator.slice(-1) }));
      const arrow = /[>ox]$/.test(operator) || operator.startsWith('<');
      this.skipWhitespace();
      let label = '';
      const pipe = PIPE_LABEL.exec(this.rest);
      if (pipe) {
        label = readLabel(pipe[1] ?? '');
        this.pos += pipe[0].length;
      }
      return { stroke: strokeFromOperator(operator), arrow, label };
    }

    const labeled = LABELED_LINK.exec(this.rest);
    if (labeled) {
      const [whole, bidirectional, open = '--', text = '', close = ''] = labeled;
      this.pos += whole.length;
      if (bidirectional) this.warn(msg('warn.bidirectional', { line: this.line }));
      return {
        stroke: strokeFromOperator(open),
        arrow: close.endsWith('>') || Boolean(bidirectional),
        label: readLabel(text),
      };
    }
    return null;
  }
}

/** Interpreta la línea `subgraph …` y devuelve id y título. */
function parseSubgraphHeader(rest: string, autoId: () => string): { id: string; label: string } {
  const text = rest.trim();
  const withTitle = /^([\p{L}\p{N}_-]+)\s*\[(.*)\]$/u.exec(text);
  if (withTitle) return { id: withTitle[1] ?? autoId(), label: readLabel(withTitle[2] ?? '') };
  if (/^".*"$/.test(text)) return { id: autoId(), label: readLabel(text) };
  if (/^[\p{L}\p{N}_-]+$/u.test(text)) return { id: text, label: text };
  return { id: autoId(), label: readLabel(text) };
}

/**
 * Parser del subconjunto flowchart de Mermaid que el editor representa: formas clásicas y `@{ shape }`,
 * subgraphs anidados, estilos (`style`, `classDef`, `class`, `:::`, `linkStyle`) y aristas en cadena.
 * La validez frente a Mermaid se comprueba aparte con `mermaid.parse()`.
 */
export function parseMermaid(code: string): ParsedGraph {
  const lines = code.split(/\r?\n/);
  const warningKeys = new Set<string>();
  const warnings: Message[] = [];
  const warn = (message: Message) => {
    const key = `${message.key}|${JSON.stringify(message.params ?? {})}`;
    if (warningKeys.has(key)) return;
    warningKeys.add(key);
    warnings.push(message);
  };

  const nodes = new Map<string, ParsedNode & { classNames: string[] }>();
  /** Nodos declarados con forma o texto (no solo mencionados en una conexión). */
  const declaredNodes = new Set<string>();
  const groups = new Map<string, ParsedGroup>();
  const groupOrder: string[] = [];
  const edges: ParsedEdge[] = [];
  const classDefs = new Map<string, NodeStyle>();
  const explicitStyles = new Map<string, NodeStyle>();
  const linkStyles = new Map<number | 'default', string>();
  const groupStack: string[] = [];
  let layout: LayoutMeta | null = null;
  let direction: Direction | null = null;
  let autoGroupCounter = 0;
  const layoutWarnings: Message[] = [];

  const currentGroup = () => groupStack[groupStack.length - 1] ?? null;

  const registerNode = (ref: NodeRef, line: number) => {
    if (groups.has(ref.id)) {
      if (ref.shape || ref.label !== undefined) warn(msg('warn.groupAsNode', { line, id: ref.id }));
      return;
    }
    const parent = currentGroup();
    if (ref.shape || ref.label !== undefined) declaredNodes.add(ref.id);
    const existing = nodes.get(ref.id);
    if (existing) {
      if (ref.shape) existing.shape = ref.shape;
      if (ref.label !== undefined) existing.label = ref.label;
      if (ref.className) existing.classNames.push(ref.className);
      if (existing.parent === null && parent !== null) existing.parent = parent;
      return;
    }
    nodes.set(ref.id, {
      id: ref.id,
      shape: ref.shape ?? 'process',
      label: ref.label ?? ref.id,
      parent,
      classNames: ref.className ? [ref.className] : [],
    });
  };

  for (let index = 0; index < lines.length; index += 1) {
    const lineNumber = index + 1;
    let text = (lines[index] ?? '').trim();
    if (text === '') continue;

    if (text.startsWith('%%')) {
      if (text.startsWith(LAYOUT_PREFIX.trim())) {
        layout = parseLayoutComment(text.slice(LAYOUT_PREFIX.trim().length).trim(), layoutWarnings);
      }
      continue;
    }

    if (direction === null) {
      const header = HEADER.exec(text);
      if (!header) {
        if (OTHER_DIAGRAM.test(text)) throw new MermaidSyntaxError(msg('parse.otherDiagram'), lineNumber);
        throw new MermaidSyntaxError(msg('parse.headerMissing'), lineNumber);
      }
      direction = normalizeDirection(header[2]);
      text = text.slice(header[0].length).trim();
      if (text === '') continue;
    }

    for (const rawStatement of splitStatements(text)) {
      const statement = rawStatement.trim();
      if (statement === '') continue;

      const subgraph = /^subgraph\b(.*)$/.exec(statement);
      if (subgraph) {
        const header = parseSubgraphHeader(subgraph[1] ?? '', () => {
          autoGroupCounter += 1;
          return `subgraph_${autoGroupCounter}`;
        });
        if (nodes.has(header.id)) {
          // Una conexión puede nombrar el subgraph antes de declararlo: si solo se mencionó, es el grupo.
          if (declaredNodes.has(header.id)) throw new MermaidSyntaxError(msg('parse.groupIdTaken', { id: header.id }), lineNumber);
          nodes.delete(header.id);
        }
        if (!groups.has(header.id)) {
          groups.set(header.id, { id: header.id, label: header.label, parent: currentGroup() });
          groupOrder.push(header.id);
        }
        groupStack.push(header.id);
        continue;
      }
      if (statement === 'end') {
        if (groupStack.length === 0) throw new MermaidSyntaxError(msg('parse.endWithoutSubgraph'), lineNumber);
        groupStack.pop();
        continue;
      }
      const directionMatch = /^direction\s+(\w+)$/.exec(statement);
      if (directionMatch) {
        const groupId = currentGroup();
        const group = groupId ? groups.get(groupId) : undefined;
        if (!group) throw new MermaidSyntaxError(msg('parse.directionOutside'), lineNumber);
        group.direction = normalizeDirection(directionMatch[1]);
        continue;
      }

      const styleMatch = /^style\s+([\p{L}\p{N}_-]+)\s+(.+)$/u.exec(statement);
      if (styleMatch) {
        explicitStyles.set(styleMatch[1] ?? '', parseStyleProps(styleMatch[2] ?? ''));
        continue;
      }
      const classDefMatch = /^classDef\s+([\w,-]+)\s+(.+)$/.exec(statement);
      if (classDefMatch) {
        const style = parseStyleProps(classDefMatch[2] ?? '');
        for (const name of (classDefMatch[1] ?? '').split(',')) if (name) classDefs.set(name, style);
        continue;
      }
      const classMatch = /^class\s+([\p{L}\p{N}_,-]+)\s+([\w-]+)$/u.exec(statement);
      if (classMatch) {
        for (const id of (classMatch[1] ?? '').split(',')) {
          const node = nodes.get(id);
          if (node) node.classNames.push(classMatch[2] ?? '');
        }
        continue;
      }
      const linkStyleMatch = /^linkStyle\s+([\d,\s]+|default)\s+(.+)$/.exec(statement);
      if (linkStyleMatch) {
        const color = parseStyleProps(linkStyleMatch[2] ?? '').stroke;
        if (color) {
          const target = (linkStyleMatch[1] ?? '').trim();
          if (target === 'default') linkStyles.set('default', color);
          else for (const part of target.split(',')) {
            const value = Number(part.trim());
            if (Number.isInteger(value)) linkStyles.set(value, color);
          }
        }
        continue;
      }
      if (/^click\b/.test(statement)) {
        warn(msg('warn.clickIgnored'));
        continue;
      }

      new StatementParser(statement, lineNumber, warn).parse(
        (ref) => registerNode(ref, lineNumber),
        (from, to, link) => {
          edges.push({ source: from, target: to, label: link.label, stroke: link.stroke, arrow: link.arrow });
        },
      );
    }
  }

  if (direction === null) throw new MermaidSyntaxError(msg('parse.empty'), 1);
  if (groupStack.length > 0) throw new MermaidSyntaxError(msg('parse.missingEnd'), lines.length);

  // Estilos: classDef default < clases asignadas < style explícito.
  const defaultClass = classDefs.get('default');
  const resultNodes: ParsedNode[] = [...nodes.values()].map(({ classNames, ...node }) => {
    let style: NodeStyle = { ...defaultClass };
    for (const name of classNames) {
      const classStyle = classDefs.get(name);
      if (classStyle) style = { ...style, ...classStyle };
      else warn(msg('warn.classUnknown', { name }));
    }
    const explicit = explicitStyles.get(node.id);
    if (explicit) style = { ...style, ...explicit };
    return isEmptyStyle(style) ? node : { ...node, style };
  });
  const resultGroups: ParsedGroup[] = groupOrder.map((id) => {
    const group = groups.get(id) as ParsedGroup;
    const explicit = explicitStyles.get(id);
    return explicit && !isEmptyStyle(explicit) ? { ...group, style: explicit } : group;
  });

  const defaultColor = linkStyles.get('default');
  edges.forEach((edge, edgeIndex) => {
    const color = linkStyles.get(edgeIndex) ?? defaultColor;
    if (color) edge.color = color;
  });
  for (const key of linkStyles.keys()) {
    if (typeof key === 'number' && key >= edges.length) warn(msg('warn.linkStyleIndex', { index: key }));
  }

  return {
    direction,
    nodes: resultNodes,
    groups: resultGroups,
    edges,
    layout,
    warnings: [...warnings, ...layoutWarnings],
  };
}
