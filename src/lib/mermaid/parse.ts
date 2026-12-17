import type { Direction, EdgeLineType, EdgeStroke, FlowShape } from '@/types/flow';
import { LAYOUT_PREFIX, SHAPE_SYNTAX, type LayoutMeta } from './shapes';
import { readLabel } from './text';

export interface ParsedNode {
  id: string;
  shape: FlowShape;
  label: string;
}

export interface ParsedEdge {
  source: string;
  target: string;
  label: string;
  stroke: EdgeStroke;
  arrow: boolean;
}

export interface ParsedGraph {
  direction: Direction;
  nodes: ParsedNode[];
  edges: ParsedEdge[];
  layout: LayoutMeta | null;
  warnings: string[];
}

export class MermaidSyntaxError extends Error {
  readonly line: number | null;

  constructor(message: string, line: number | null) {
    super(message);
    this.name = 'MermaidSyntaxError';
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
  shape?: FlowShape;
  label?: string;
}

const HEADER = /^(flowchart|graph)\b[ \t]*(TD|TB|LR|RL|BT)?[ \t]*;?/i;
const OTHER_DIAGRAM = /^(sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|gantt|pie|journey|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|C4\w+|sankey(-beta)?|xychart(-beta)?|block(-beta)?|architecture(-beta)?|kanban|packet(-beta)?|radar(-beta)?)\b/;
const NODE_ID = /^[\p{L}\p{N}_]+/u;
const EDGE_ID_PREFIX = /^[\p{L}\p{N}_]+@(?=[-=<])/u;
const ARROW_LINK = /^<?(?:-{2,}|={2,}|-\.+-)>/;
const OX_LINK = /^<?(?:-{2,}|={2,}|-\.+-)[ox](?=\s|$)/;
const OPEN_LINK = /^(?:-{3,}|={3,}|-\.+-)(?![->.=])/;
const LABELED_LINK = /^(<)?(--|==|-\.)(?![->.=])\s*(.+?)\s*(-{2,}>|-{3,}|={2,}>|={3,}|\.+->|\.+-)(?![->=.])/;
const PIPE_LABEL = /^\|([^|]*)\|/;
const CLASS_SUFFIX = /^:::[\w-]+/;
const IGNORED_STATEMENT = /^(classDef|class|style|linkStyle|click)\b/;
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

/** Divide una línea en sentencias por `;`, respetando comillas y delimitadores de forma. */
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

function parseLayoutComment(json: string, warnings: string[]): LayoutMeta | null {
  try {
    const raw: unknown = JSON.parse(json);
    if (typeof raw !== 'object' || raw === null) throw new Error('no es un objeto');
    const record = raw as Record<string, unknown>;
    const meta: LayoutMeta = { nodes: {}, edges: {} };
    if (typeof record.nodes === 'object' && record.nodes !== null) {
      for (const [id, value] of Object.entries(record.nodes as Record<string, unknown>)) {
        if (
          Array.isArray(value) &&
          value.length === 2 &&
          typeof value[0] === 'number' &&
          typeof value[1] === 'number' &&
          Number.isFinite(value[0]) &&
          Number.isFinite(value[1])
        ) {
          meta.nodes[id] = [value[0], value[1]];
        }
      }
    }
    if (typeof record.edges === 'object' && record.edges !== null) {
      for (const [key, value] of Object.entries(record.edges as Record<string, unknown>)) {
        if (typeof value === 'string' && (LINE_TYPES as readonly string[]).includes(value)) {
          meta.edges[key] = value as EdgeLineType;
        }
      }
    }
    return meta;
  } catch {
    warnings.push('El comentario @layout no es JSON válido: se ignora y los nodos se reorganizan automáticamente.');
    return null;
  }
}

class StatementParser {
  private pos = 0;

  constructor(
    private readonly src: string,
    private readonly line: number,
    private readonly warn: (message: string) => void,
  ) {}

  private get rest(): string {
    return this.src.slice(this.pos);
  }

  private skipWhitespace(): void {
    while (this.pos < this.src.length && /\s/.test(this.src[this.pos] ?? '')) this.pos += 1;
  }

  private fail(message: string): never {
    throw new MermaidSyntaxError(message, this.line);
  }

  private excerpt(): string {
    const text = this.rest.trim();
    return text.length > 24 ? `${text.slice(0, 24)}…` : text;
  }

  parse(onNode: (ref: NodeRef) => void, onEdge: (edge: ParsedEdge) => void): void {
    this.skipWhitespace();
    let previous = this.parseGroup();
    previous.forEach(onNode);
    for (;;) {
      this.skipWhitespace();
      if (this.pos >= this.src.length) break;
      const link = this.parseLink();
      if (!link) this.fail(`Sintaxis no reconocida cerca de "${this.excerpt()}".`);
      this.skipWhitespace();
      if (this.pos >= this.src.length) this.fail('La conexión no tiene nodo de destino.');
      const next = this.parseGroup();
      next.forEach(onNode);
      for (const from of previous) {
        for (const to of next) {
          onEdge({ source: from.id, target: to.id, ...link });
        }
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
    if (!idMatch) this.fail(`Se esperaba el id de un nodo cerca de "${this.excerpt()}".`);
    const id = idMatch[0];
    this.pos += id.length;
    const ref: NodeRef = { id };

    const syntax = SHAPE_SYNTAX.find((candidate) => this.rest.startsWith(candidate.open));
    if (syntax) {
      this.pos += syntax.open.length;
      ref.label = this.readShapeText(id, syntax.open, syntax.closes);
      ref.shape = syntax.shape;
      if (syntax.convertedFrom) {
        this.warn(`Línea ${this.line}: la forma "${syntax.convertedFrom}" del nodo ${id} se convierte en ${syntax.shape === 'terminal' ? 'Inicio/Fin' : syntax.shape === 'decision' ? 'Decisión' : syntax.shape === 'io' ? 'Entrada/Salida' : 'Proceso'}.`);
      }
    }

    const classMatch = CLASS_SUFFIX.exec(this.rest);
    if (classMatch) {
      this.pos += classMatch[0].length;
      this.warn(`Línea ${this.line}: las clases de estilo (:::) se ignoran.`);
    }
    return ref;
  }

  private readShapeText(id: string, open: string, closes: readonly string[]): string {
    if (this.src[this.pos] === '"') {
      const end = this.src.indexOf('"', this.pos + 1);
      if (end === -1) this.fail(`Falta cerrar las comillas del texto del nodo ${id}.`);
      const text = this.src.slice(this.pos, end + 1);
      this.pos = end + 1;
      const close = closes.find((candidate) => this.rest.startsWith(candidate));
      if (!close) this.fail(`Falta cerrar la forma "${open}" del nodo ${id}.`);
      this.pos += close.length;
      return readLabel(text);
    }

    let best = -1;
    let bestClose = '';
    for (const close of closes) {
      const index = this.src.indexOf(close, this.pos);
      if (index !== -1 && (best === -1 || index < best)) {
        best = index;
        bestClose = close;
      }
    }
    if (best === -1) this.fail(`Falta cerrar la forma "${open}" del nodo ${id}.`);
    const text = this.src.slice(this.pos, best);
    this.pos = best + bestClose.length;
    return readLabel(text);
  }

  private parseLink(): LinkToken | null {
    const edgeId = EDGE_ID_PREFIX.exec(this.rest);
    if (edgeId) {
      this.pos += edgeId[0].length;
      this.warn(`Línea ${this.line}: los ids de arista (${edgeId[0]}) se ignoran.`);
    }

    const simple = ARROW_LINK.exec(this.rest) ?? OX_LINK.exec(this.rest) ?? OPEN_LINK.exec(this.rest);
    if (simple) {
      const operator = simple[0];
      this.pos += operator.length;
      if (operator.startsWith('<')) {
        this.warn(`Línea ${this.line}: la flecha bidireccional se convierte en unidireccional.`);
      }
      if (/[ox]$/.test(operator)) {
        this.warn(`Línea ${this.line}: la terminación "${operator.slice(-1)}" se convierte en flecha.`);
      }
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
      if (bidirectional) {
        this.warn(`Línea ${this.line}: la flecha bidireccional se convierte en unidireccional.`);
      }
      return {
        stroke: strokeFromOperator(open),
        arrow: close.endsWith('>') || Boolean(bidirectional),
        label: readLabel(text),
      };
    }
    return null;
  }
}

/**
 * Parser propio del subconjunto flowchart de Mermaid que el editor puede representar.
 * La validez frente a Mermaid se comprueba aparte con `mermaid.parse()`; aquí se construye el grafo
 * y se avisa (sin fallar) de lo que el lienzo no puede representar.
 */
export function parseMermaid(code: string): ParsedGraph {
  const lines = code.split(/\r?\n/);
  const warnings = new Set<string>();
  const warn = (message: string) => warnings.add(message);
  const nodes = new Map<string, ParsedNode>();
  const edges: ParsedEdge[] = [];
  let layout: LayoutMeta | null = null;
  let direction: Direction | null = null;
  let subgraphDepth = 0;
  const layoutWarnings: string[] = [];

  const registerNode = (ref: NodeRef) => {
    const existing = nodes.get(ref.id);
    if (existing) {
      if (ref.shape) existing.shape = ref.shape;
      if (ref.label !== undefined) existing.label = ref.label;
      return;
    }
    nodes.set(ref.id, {
      id: ref.id,
      shape: ref.shape ?? 'process',
      label: ref.label ?? ref.id,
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
        if (OTHER_DIAGRAM.test(text)) {
          throw new MermaidSyntaxError(
            'Solo se admiten diagramas de flujo: el código debe empezar por "flowchart" o "graph".',
            lineNumber,
          );
        }
        throw new MermaidSyntaxError(
          'El código debe empezar por "flowchart TD" (o graph/LR/RL/BT).',
          lineNumber,
        );
      }
      direction = normalizeDirection(header[2]);
      text = text.slice(header[0].length).trim();
      if (text === '') continue;
    }

    for (const rawStatement of splitStatements(text)) {
      const statement = rawStatement.trim();
      if (statement === '') continue;

      if (/^subgraph\b/.test(statement)) {
        subgraphDepth += 1;
        warn('Los subgrafos (subgraph) no se representan: sus nodos se importan sin agrupar.');
        continue;
      }
      if (statement === 'end') {
        if (subgraphDepth === 0) {
          throw new MermaidSyntaxError('"end" sin un "subgraph" que cerrar.', lineNumber);
        }
        subgraphDepth -= 1;
        continue;
      }
      if (/^direction\s+\w+$/.test(statement)) {
        if (subgraphDepth === 0) {
          throw new MermaidSyntaxError('"direction" solo es válido dentro de un subgraph.', lineNumber);
        }
        continue;
      }
      const ignored = IGNORED_STATEMENT.exec(statement);
      if (ignored) {
        warn(`Las sentencias "${ignored[1]}" se ignoran: el estilo se define en el editor.`);
        continue;
      }

      new StatementParser(statement, lineNumber, warn).parse(registerNode, (edge) => {
        edges.push(edge);
      });
    }
  }

  if (direction === null) {
    throw new MermaidSyntaxError('El código está vacío: empieza con "flowchart TD".', 1);
  }
  if (subgraphDepth > 0) {
    throw new MermaidSyntaxError('Falta un "end" para cerrar un subgraph.', lines.length);
  }

  return {
    direction,
    nodes: [...nodes.values()],
    edges,
    layout,
    warnings: [...warnings, ...layoutWarnings],
  };
}
