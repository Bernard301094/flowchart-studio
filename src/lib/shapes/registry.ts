/**
 * Catálogo de formas: geometría SVG, sintaxis Mermaid (clásica y `@{ shape: … }` de Mermaid 11)
 * y metadatos de interfaz. Es la única fuente de verdad sobre formas para el lienzo, la paleta,
 * el serializador y el parser.
 */

export const SHAPE_IDS = [
  // Básicas
  'process',
  'rounded',
  'terminal',
  'decision',
  'io',
  'circle',
  'text',
  // Proceso
  'subroutine',
  'lined-process',
  'divided-process',
  'multi-process',
  'tagged-process',
  'hexagon',
  'trapezoid',
  'trapezoid-alt',
  'manual-input',
  'delay',
  'loop-limit',
  'odd',
  'card',
  // Datos y almacenamiento
  'database',
  'lined-cylinder',
  'h-cylinder',
  'internal-storage',
  'stored-data',
  'display',
  'lean-l',
  // Documentos
  'document',
  'lined-document',
  'multi-document',
  'tagged-document',
  'paper-tape',
  'manual-file',
  // Control y conectores
  'start',
  'stop',
  'double-circle',
  'junction',
  'fork',
  'hourglass',
  'summary',
  'triangle',
  'bolt',
  // Anotaciones
  'comment',
  'comment-right',
  'braces',
] as const;

export type ShapeId = (typeof SHAPE_IDS)[number];

export type ShapeCategory = 'basic' | 'process' | 'data' | 'documents' | 'control' | 'annotations';

export const SHAPE_CATEGORIES: readonly ShapeCategory[] = ['basic', 'process', 'data', 'documents', 'control', 'annotations'];

/** Tono de color por defecto (se resuelve con variables CSS `--fs-<tono>-bg/border`). */
export type ShapeTone = 'green' | 'blue' | 'amber' | 'purple' | 'teal' | 'rose' | 'slate' | 'none';

/** Cómo se rellena cada trazo: con el color de fondo, con el del borde o sin relleno. */
export type PartFill = 'fill' | 'stroke' | 'none';

export interface ShapePart {
  d: string;
  fill: PartFill;
}

export type LabelPlacement = 'inside' | 'below';

export interface ShapeDef {
  id: ShapeId;
  category: ShapeCategory;
  tone: ShapeTone;
  /** Nombre canónico en `id@{ shape: … }`. */
  mermaid: string;
  /** Delimitadores clásicos si existen (se prefieren al serializar por legibilidad). */
  classic?: readonly [open: string, close: string];
  minWidth: number;
  minHeight: number;
  /** Padding del texto en px: [arriba, derecha, abajo, izquierda]. */
  padding: readonly [number, number, number, number];
  label: LabelPlacement;
  /** Mantiene proporción 1:1 (círculos). */
  square?: boolean;
  /** Tamaño fijo (iconos pequeños sin texto dentro). */
  fixed?: { width: number; height: number };
  parts: (w: number, h: number) => ShapePart[];
  /** Desplazamiento horizontal de los anclajes laterales hacia dentro (formas inclinadas). */
  sideInset?: (w: number, h: number) => number;
}

/* ---------- utilidades geométricas ---------- */

const n = (value: number) => Math.round(value * 100) / 100;
const poly = (points: readonly (readonly [number, number])[]) =>
  `M${points.map(([x, y]) => `${n(x)},${n(y)}`).join(' L')} Z`;
const roundedRect = (x: number, y: number, w: number, h: number, r: number) => {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  return `M${n(x + radius)},${n(y)} H${n(x + w - radius)} A${n(radius)},${n(radius)} 0 0 1 ${n(x + w)},${n(y + radius)} V${n(y + h - radius)} A${n(radius)},${n(radius)} 0 0 1 ${n(x + w - radius)},${n(y + h)} H${n(x + radius)} A${n(radius)},${n(radius)} 0 0 1 ${n(x)},${n(y + h - radius)} V${n(y + radius)} A${n(radius)},${n(radius)} 0 0 1 ${n(x + radius)},${n(y)} Z`;
};
const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${n(cx - rx)},${n(cy)} A${n(rx)},${n(ry)} 0 1 0 ${n(cx + rx)},${n(cy)} A${n(rx)},${n(ry)} 0 1 0 ${n(cx - rx)},${n(cy)} Z`;
const line = (x1: number, y1: number, x2: number, y2: number) => `M${n(x1)},${n(y1)} L${n(x2)},${n(y2)}`;
const fillPart = (d: string): ShapePart => ({ d, fill: 'fill' });
const strokePart = (d: string): ShapePart => ({ d, fill: 'none' });
const solidPart = (d: string): ShapePart => ({ d, fill: 'stroke' });

const skewOf = (w: number, h: number) => Math.max(0, Math.min(26, w * 0.18, h * 0.6));
const waveOf = (h: number) => Math.min(10, h * 0.14);

/** Documento con borde inferior ondulado, desplazable para pilas. */
function documentPath(x: number, y: number, w: number, h: number): string {
  const a = waveOf(h);
  return `M${n(x)},${n(y)} H${n(x + w)} V${n(y + h - a)} Q${n(x + w * 0.75)},${n(y + h - a * 2.6)} ${n(x + w * 0.5)},${n(y + h - a)} T${n(x)},${n(y + h - a)} Z`;
}

function cylinderParts(w: number, h: number, extraLine: boolean): ShapePart[] {
  const rx = w / 2;
  const ry = Math.min(h * 0.12, 10);
  const body = `M0,${n(ry)} A${n(rx)},${n(ry)} 0 0 1 ${n(w)},${n(ry)} V${n(h - ry)} A${n(rx)},${n(ry)} 0 0 1 0,${n(h - ry)} Z`;
  const rim = `M0,${n(ry)} A${n(rx)},${n(ry)} 0 0 0 ${n(w)},${n(ry)}`;
  const parts = [fillPart(body), strokePart(rim)];
  if (extraLine) parts.push(strokePart(`M0,${n(ry + 7)} A${n(rx)},${n(ry)} 0 0 0 ${n(w)},${n(ry + 7)}`));
  return parts;
}

function bracePath(x: number, h: number, dir: 1 | -1): string {
  // dir = 1: llave izquierda "{"; dir = -1: llave derecha "}"
  const t = 10 * dir;
  const m = h / 2;
  return `M${n(x + t)},0 C${n(x)},0 ${n(x)},0 ${n(x)},8 V${n(m - 8)} C${n(x)},${n(m)} ${n(x - t * 0.6)},${n(m)} ${n(x - t * 0.6)},${n(m)} C${n(x)},${n(m)} ${n(x)},${n(m)} ${n(x)},${n(m + 8)} V${n(h - 8)} C${n(x)},${n(h)} ${n(x)},${n(h)} ${n(x + t)},${n(h)}`;
}

/* ---------- definiciones ---------- */

const P_STD = [12, 20, 12, 20] as const;

const DEFS: readonly ShapeDef[] = [
  // Básicas
  { id: 'process', category: 'basic', tone: 'blue', mermaid: 'rect', classic: ['[', ']'], minWidth: 140, minHeight: 56, padding: P_STD, label: 'inside', parts: (w, h) => [fillPart(roundedRect(0, 0, w, h, 6))] },
  { id: 'rounded', category: 'basic', tone: 'blue', mermaid: 'rounded', classic: ['(', ')'], minWidth: 140, minHeight: 56, padding: P_STD, label: 'inside', parts: (w, h) => [fillPart(roundedRect(0, 0, w, h, 16))] },
  { id: 'terminal', category: 'basic', tone: 'green', mermaid: 'stadium', classic: ['([', '])'], minWidth: 120, minHeight: 48, padding: [12, 24, 12, 24], label: 'inside', parts: (w, h) => [fillPart(roundedRect(0, 0, w, h, h / 2))] },
  { id: 'decision', category: 'basic', tone: 'amber', mermaid: 'diam', classic: ['{', '}'], minWidth: 160, minHeight: 96, padding: [28, 44, 28, 44], label: 'inside', parts: (w, h) => [fillPart(poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]))] },
  { id: 'io', category: 'basic', tone: 'purple', mermaid: 'lean-r', classic: ['[/', '/]'], minWidth: 150, minHeight: 56, padding: [12, 36, 12, 36], label: 'inside', sideInset: (w, h) => skewOf(w, h) / 2, parts: (w, h) => { const s = skewOf(w, h); return [fillPart(poly([[s, 0], [w, 0], [w - s, h], [0, h]]))]; } },
  { id: 'circle', category: 'basic', tone: 'green', mermaid: 'circle', classic: ['((', '))'], minWidth: 80, minHeight: 80, padding: [16, 16, 16, 16], label: 'inside', square: true, parts: (w, h) => [fillPart(ellipse(w / 2, h / 2, w / 2, h / 2))] },
  { id: 'text', category: 'basic', tone: 'none', mermaid: 'text', minWidth: 80, minHeight: 32, padding: [6, 8, 6, 8], label: 'inside', parts: (w, h) => [{ d: roundedRect(0, 0, w, h, 4), fill: 'none' }] },
  // Proceso
  { id: 'subroutine', category: 'process', tone: 'blue', mermaid: 'fr-rect', classic: ['[[', ']]'], minWidth: 150, minHeight: 56, padding: [12, 28, 12, 28], label: 'inside', parts: (w, h) => [fillPart(`M0,0 H${n(w)} V${n(h)} H0 Z`), strokePart(line(10, 0, 10, h)), strokePart(line(w - 10, 0, w - 10, h))] },
  { id: 'lined-process', category: 'process', tone: 'blue', mermaid: 'lin-rect', minWidth: 150, minHeight: 56, padding: [12, 20, 12, 28], label: 'inside', parts: (w, h) => [fillPart(`M0,0 H${n(w)} V${n(h)} H0 Z`), strokePart(line(10, 0, 10, h))] },
  { id: 'divided-process', category: 'process', tone: 'blue', mermaid: 'div-rect', minWidth: 150, minHeight: 64, padding: [24, 20, 10, 20], label: 'inside', parts: (w, h) => [fillPart(`M0,0 H${n(w)} V${n(h)} H0 Z`), strokePart(line(0, Math.min(16, h * 0.25), w, Math.min(16, h * 0.25)))] },
  { id: 'multi-process', category: 'process', tone: 'blue', mermaid: 'st-rect', minWidth: 150, minHeight: 62, padding: [18, 26, 12, 20], label: 'inside', parts: (w, h) => [fillPart(`M8,0 H${n(w)} V${n(h - 8)} H8 Z`), fillPart(`M4,4 H${n(w - 4)} V${n(h - 4)} H4 Z`), fillPart(`M0,8 H${n(w - 8)} V${n(h)} H0 Z`)] },
  { id: 'tagged-process', category: 'process', tone: 'blue', mermaid: 'tag-rect', minWidth: 150, minHeight: 56, padding: P_STD, label: 'inside', parts: (w, h) => [fillPart(`M0,0 H${n(w)} V${n(h)} H0 Z`), solidPart(poly([[w - 14, h], [w, h - 14], [w, h]]))] },
  { id: 'hexagon', category: 'process', tone: 'amber', mermaid: 'hex', classic: ['{{', '}}'], minWidth: 160, minHeight: 60, padding: [12, 36, 12, 36], label: 'inside', parts: (w, h) => { const s = Math.min(h / 2, w * 0.2); return [fillPart(poly([[s, 0], [w - s, 0], [w, h / 2], [w - s, h], [s, h], [0, h / 2]]))]; } },
  { id: 'trapezoid', category: 'process', tone: 'rose', mermaid: 'trap-b', classic: ['[/', '\\]'], minWidth: 160, minHeight: 56, padding: [12, 36, 12, 36], label: 'inside', sideInset: (w, h) => skewOf(w, h) / 2, parts: (w, h) => { const s = skewOf(w, h); return [fillPart(poly([[s, 0], [w - s, 0], [w, h], [0, h]]))]; } },
  { id: 'trapezoid-alt', category: 'process', tone: 'rose', mermaid: 'trap-t', classic: ['[\\', '/]'], minWidth: 160, minHeight: 56, padding: [12, 36, 12, 36], label: 'inside', sideInset: (w, h) => skewOf(w, h) / 2, parts: (w, h) => { const s = skewOf(w, h); return [fillPart(poly([[0, 0], [w, 0], [w - s, h], [s, h]]))]; } },
  { id: 'manual-input', category: 'process', tone: 'rose', mermaid: 'sl-rect', minWidth: 150, minHeight: 60, padding: [20, 20, 10, 20], label: 'inside', parts: (w, h) => [fillPart(poly([[0, Math.min(h * 0.35, 16)], [w, 0], [w, h], [0, h]]))] },
  { id: 'delay', category: 'process', tone: 'rose', mermaid: 'delay', minWidth: 140, minHeight: 56, padding: [12, 32, 12, 20], label: 'inside', parts: (w, h) => { const r = Math.min(h / 2, w / 2); return [fillPart(`M0,0 H${n(w - r)} A${n(r)},${n(h / 2)} 0 0 1 ${n(w - r)},${n(h)} H0 Z`)]; } },
  { id: 'loop-limit', category: 'process', tone: 'amber', mermaid: 'notch-pent', minWidth: 150, minHeight: 56, padding: [16, 24, 10, 24], label: 'inside', parts: (w, h) => { const c = Math.min(14, h * 0.3, w * 0.15); return [fillPart(poly([[c, 0], [w - c, 0], [w, c], [w, h], [0, h], [0, c]]))]; } },
  { id: 'odd', category: 'process', tone: 'purple', mermaid: 'odd', classic: ['>', ']'], minWidth: 150, minHeight: 56, padding: [12, 20, 12, 32], label: 'inside', parts: (w, h) => [fillPart(poly([[0, 0], [w, 0], [w, h], [0, h], [Math.min(h / 3, 18), h / 2]]))] },
  { id: 'card', category: 'process', tone: 'teal', mermaid: 'notch-rect', minWidth: 150, minHeight: 56, padding: P_STD, label: 'inside', parts: (w, h) => { const c = Math.min(14, h * 0.3); return [fillPart(poly([[c, 0], [w, 0], [w, h], [0, h], [0, c]]))]; } },
  // Datos y almacenamiento
  { id: 'database', category: 'data', tone: 'teal', mermaid: 'cyl', classic: ['[(', ')]'], minWidth: 120, minHeight: 72, padding: [22, 16, 12, 16], label: 'inside', parts: (w, h) => cylinderParts(w, h, false) },
  { id: 'lined-cylinder', category: 'data', tone: 'teal', mermaid: 'lin-cyl', minWidth: 120, minHeight: 76, padding: [28, 16, 12, 16], label: 'inside', parts: (w, h) => cylinderParts(w, h, true) },
  { id: 'h-cylinder', category: 'data', tone: 'teal', mermaid: 'h-cyl', minWidth: 160, minHeight: 56, padding: [12, 30, 12, 22], label: 'inside', parts: (w, h) => { const rx = Math.min(w * 0.12, 12); const ry = h / 2; return [fillPart(`M${n(rx)},0 H${n(w - rx)} A${n(rx)},${n(ry)} 0 0 1 ${n(w - rx)},${n(h)} H${n(rx)} A${n(rx)},${n(ry)} 0 0 1 ${n(rx)},0 Z`), strokePart(`M${n(w - rx)},0 A${n(rx)},${n(ry)} 0 0 0 ${n(w - rx)},${n(h)}`)]; } },
  { id: 'internal-storage', category: 'data', tone: 'teal', mermaid: 'win-pane', minWidth: 140, minHeight: 64, padding: [20, 16, 10, 24], label: 'inside', parts: (w, h) => [fillPart(`M0,0 H${n(w)} V${n(h)} H0 Z`), strokePart(line(10, 0, 10, h)), strokePart(line(0, 10, w, 10))] },
  { id: 'stored-data', category: 'data', tone: 'teal', mermaid: 'bow-rect', minWidth: 150, minHeight: 56, padding: [12, 28, 12, 24], label: 'inside', parts: (w, h) => { const r = Math.min(14, w * 0.12); return [fillPart(`M${n(r)},0 H${n(w)} A${n(r)},${n(h / 2)} 0 0 0 ${n(w)},${n(h)} H${n(r)} A${n(r)},${n(h / 2)} 0 0 1 ${n(r)},0 Z`)]; } },
  { id: 'display', category: 'data', tone: 'purple', mermaid: 'curv-trap', minWidth: 160, minHeight: 56, padding: [12, 30, 12, 34], label: 'inside', parts: (w, h) => { const s = Math.min(h / 2, w * 0.2); const r = Math.min(h / 2, w * 0.15); return [fillPart(`M${n(s)},0 H${n(w - r)} A${n(r)},${n(h / 2)} 0 0 1 ${n(w - r)},${n(h)} H${n(s)} L0,${n(h / 2)} Z`)]; } },
  { id: 'lean-l', category: 'data', tone: 'purple', mermaid: 'lean-l', classic: ['[\\', '\\]'], minWidth: 150, minHeight: 56, padding: [12, 36, 12, 36], label: 'inside', sideInset: (w, h) => skewOf(w, h) / 2, parts: (w, h) => { const s = skewOf(w, h); return [fillPart(poly([[0, 0], [w - s, 0], [w, h], [s, h]]))]; } },
  // Documentos
  { id: 'document', category: 'documents', tone: 'slate', mermaid: 'doc', minWidth: 140, minHeight: 64, padding: [12, 20, 20, 20], label: 'inside', parts: (w, h) => [fillPart(documentPath(0, 0, w, h))] },
  { id: 'lined-document', category: 'documents', tone: 'slate', mermaid: 'lin-doc', minWidth: 140, minHeight: 64, padding: [12, 20, 20, 28], label: 'inside', parts: (w, h) => [fillPart(documentPath(0, 0, w, h)), strokePart(line(10, 0, 10, h - waveOf(h) * 1.2))] },
  { id: 'multi-document', category: 'documents', tone: 'slate', mermaid: 'docs', minWidth: 150, minHeight: 72, padding: [20, 28, 22, 20], label: 'inside', parts: (w, h) => [fillPart(documentPath(8, 0, w - 8, h - 8)), fillPart(documentPath(4, 4, w - 8, h - 8)), fillPart(documentPath(0, 8, w - 8, h - 8))] },
  { id: 'tagged-document', category: 'documents', tone: 'slate', mermaid: 'tag-doc', minWidth: 140, minHeight: 64, padding: [12, 20, 20, 20], label: 'inside', parts: (w, h) => { const a = waveOf(h); return [fillPart(documentPath(0, 0, w, h)), solidPart(poly([[w - 14, h - a * 1.1], [w, h - a - 14], [w, h - a]]))]; } },
  { id: 'paper-tape', category: 'documents', tone: 'slate', mermaid: 'flag', minWidth: 150, minHeight: 64, padding: [20, 20, 20, 20], label: 'inside', parts: (w, h) => { const a = waveOf(h); return [fillPart(`M0,${n(a)} Q${n(w * 0.25)},${n(-a * 0.8)} ${n(w * 0.5)},${n(a)} T${n(w)},${n(a)} V${n(h - a)} Q${n(w * 0.75)},${n(h + a * 0.8)} ${n(w * 0.5)},${n(h - a)} T0,${n(h - a)} Z`)]; } },
  { id: 'manual-file', category: 'documents', tone: 'slate', mermaid: 'flip-tri', minWidth: 150, minHeight: 90, padding: [10, 36, 40, 36], label: 'inside', parts: (w, h) => [fillPart(poly([[0, 0], [w, 0], [w / 2, h]]))], sideInset: (w) => w / 4 },
  // Control y conectores
  { id: 'start', category: 'control', tone: 'green', mermaid: 'sm-circ', minWidth: 28, minHeight: 28, padding: [0, 0, 0, 0], label: 'below', square: true, fixed: { width: 28, height: 28 }, parts: (w, h) => [solidPart(ellipse(w / 2, h / 2, w / 2, h / 2))] },
  { id: 'stop', category: 'control', tone: 'rose', mermaid: 'fr-circ', minWidth: 32, minHeight: 32, padding: [0, 0, 0, 0], label: 'below', square: true, fixed: { width: 32, height: 32 }, parts: (w, h) => [fillPart(ellipse(w / 2, h / 2, w / 2, h / 2)), solidPart(ellipse(w / 2, h / 2, w / 2 - 6, h / 2 - 6))] },
  { id: 'double-circle', category: 'control', tone: 'rose', mermaid: 'dbl-circ', classic: ['(((', ')))'], minWidth: 84, minHeight: 84, padding: [18, 18, 18, 18], label: 'inside', square: true, parts: (w, h) => [fillPart(ellipse(w / 2, h / 2, w / 2, h / 2)), strokePart(ellipse(w / 2, h / 2, w / 2 - 5, h / 2 - 5))] },
  { id: 'junction', category: 'control', tone: 'slate', mermaid: 'f-circ', minWidth: 16, minHeight: 16, padding: [0, 0, 0, 0], label: 'below', square: true, fixed: { width: 16, height: 16 }, parts: (w, h) => [solidPart(ellipse(w / 2, h / 2, w / 2, h / 2))] },
  { id: 'fork', category: 'control', tone: 'slate', mermaid: 'fork', minWidth: 120, minHeight: 12, padding: [0, 0, 0, 0], label: 'below', fixed: { width: 120, height: 12 }, parts: (w, h) => [solidPart(roundedRect(0, 0, w, h, 2))] },
  { id: 'hourglass', category: 'control', tone: 'slate', mermaid: 'hourglass', minWidth: 40, minHeight: 48, padding: [0, 0, 0, 0], label: 'below', fixed: { width: 40, height: 48 }, parts: (w, h) => [fillPart(`M0,0 H${n(w)} L0,${n(h)} H${n(w)} Z`)] },
  { id: 'summary', category: 'control', tone: 'slate', mermaid: 'cross-circ', minWidth: 44, minHeight: 44, padding: [0, 0, 0, 0], label: 'below', square: true, fixed: { width: 44, height: 44 }, parts: (w, h) => { const r = w / 2; const d = r * Math.SQRT1_2; return [fillPart(ellipse(r, h / 2, r, h / 2)), strokePart(line(r - d, h / 2 - d, r + d, h / 2 + d)), strokePart(line(r + d, h / 2 - d, r - d, h / 2 + d))]; } },
  { id: 'triangle', category: 'control', tone: 'amber', mermaid: 'tri', minWidth: 150, minHeight: 90, padding: [40, 36, 10, 36], label: 'inside', sideInset: (w) => w / 4, parts: (w, h) => [fillPart(poly([[w / 2, 0], [w, h], [0, h]]))] },
  { id: 'bolt', category: 'control', tone: 'amber', mermaid: 'bolt', minWidth: 36, minHeight: 56, padding: [0, 0, 0, 0], label: 'below', fixed: { width: 36, height: 56 }, parts: (w, h) => [solidPart(poly([[w * 0.62, 0], [w * 0.1, h * 0.56], [w * 0.46, h * 0.56], [w * 0.3, h], [w * 0.9, h * 0.4], [w * 0.54, h * 0.4], [w * 0.78, 0]]))] },
  // Anotaciones
  { id: 'comment', category: 'annotations', tone: 'none', mermaid: 'brace', minWidth: 120, minHeight: 48, padding: [8, 10, 8, 22], label: 'inside', parts: (_w, h) => [strokePart(bracePath(8, h, 1))] },
  { id: 'comment-right', category: 'annotations', tone: 'none', mermaid: 'brace-r', minWidth: 120, minHeight: 48, padding: [8, 22, 8, 10], label: 'inside', parts: (w, h) => [strokePart(bracePath(w - 8, h, -1))] },
  { id: 'braces', category: 'annotations', tone: 'none', mermaid: 'braces', minWidth: 130, minHeight: 48, padding: [8, 22, 8, 22], label: 'inside', parts: (w, h) => [strokePart(bracePath(8, h, 1)), strokePart(bracePath(w - 8, h, -1))] },
];

export const SHAPES: Readonly<Record<ShapeId, ShapeDef>> = Object.fromEntries(DEFS.map((def) => [def.id, def])) as Record<ShapeId, ShapeDef>;

export function isShapeId(value: unknown): value is ShapeId {
  return typeof value === 'string' && (SHAPE_IDS as readonly string[]).includes(value);
}

export function getShape(id: string | undefined): ShapeDef {
  return isShapeId(id) ? SHAPES[id] : SHAPES.process;
}

/**
 * Nombres y alias que Mermaid 11 acepta en `@{ shape: … }`, resueltos a una forma del editor.
 */
const MERMAID_ALIASES: Readonly<Record<string, ShapeId>> = {
  rect: 'process', proc: 'process', process: 'process', rectangle: 'process',
  rounded: 'rounded', event: 'rounded',
  stadium: 'terminal', pill: 'terminal', terminal: 'terminal',
  diam: 'decision', decision: 'decision', diamond: 'decision', question: 'decision',
  'lean-r': 'io', 'lean-right': 'io', 'in-out': 'io',
  circle: 'circle', circ: 'circle',
  text: 'text',
  'fr-rect': 'subroutine', 'framed-rectangle': 'subroutine', subproc: 'subroutine', subprocess: 'subroutine', subroutine: 'subroutine',
  'lin-rect': 'lined-process', 'lin-proc': 'lined-process', 'lined-process': 'lined-process', 'lined-rectangle': 'lined-process', 'shaded-process': 'lined-process',
  'div-rect': 'divided-process', 'div-proc': 'divided-process', 'divided-process': 'divided-process', 'divided-rectangle': 'divided-process',
  'st-rect': 'multi-process', processes: 'multi-process', procs: 'multi-process', 'stacked-rectangle': 'multi-process',
  'tag-rect': 'tagged-process', 'tag-proc': 'tagged-process', 'tagged-process': 'tagged-process', 'tagged-rectangle': 'tagged-process',
  hex: 'hexagon', hexagon: 'hexagon', prepare: 'hexagon',
  'trap-b': 'trapezoid', priority: 'trapezoid', trapezoid: 'trapezoid', 'trapezoid-bottom': 'trapezoid',
  'trap-t': 'trapezoid-alt', 'inv-trapezoid': 'trapezoid-alt', manual: 'trapezoid-alt', 'trapezoid-top': 'trapezoid-alt',
  'sl-rect': 'manual-input', 'manual-input': 'manual-input', 'sloped-rectangle': 'manual-input',
  delay: 'delay', 'half-rounded-rectangle': 'delay',
  'notch-pent': 'loop-limit', 'loop-limit': 'loop-limit', 'notched-pentagon': 'loop-limit',
  odd: 'odd',
  'notch-rect': 'card', card: 'card', 'notched-rectangle': 'card',
  cyl: 'database', cylinder: 'database', database: 'database', db: 'database',
  'lin-cyl': 'lined-cylinder', disk: 'lined-cylinder', 'lined-cylinder': 'lined-cylinder',
  'h-cyl': 'h-cylinder', das: 'h-cylinder', 'horizontal-cylinder': 'h-cylinder',
  'win-pane': 'internal-storage', 'internal-storage': 'internal-storage', 'window-pane': 'internal-storage',
  'bow-rect': 'stored-data', 'bow-tie-rectangle': 'stored-data', 'stored-data': 'stored-data',
  'curv-trap': 'display', 'curved-trapezoid': 'display', display: 'display',
  'lean-l': 'lean-l', 'lean-left': 'lean-l', 'out-in': 'lean-l',
  doc: 'document', document: 'document',
  'lin-doc': 'lined-document', 'lined-document': 'lined-document',
  docs: 'multi-document', documents: 'multi-document', 'st-doc': 'multi-document', 'stacked-document': 'multi-document',
  'tag-doc': 'tagged-document', 'tagged-document': 'tagged-document',
  flag: 'paper-tape', 'paper-tape': 'paper-tape',
  'flip-tri': 'manual-file', 'flipped-triangle': 'manual-file', 'manual-file': 'manual-file',
  'sm-circ': 'start', 'small-circle': 'start', start: 'start',
  'fr-circ': 'stop', 'framed-circle': 'stop', stop: 'stop',
  'dbl-circ': 'double-circle', 'double-circle': 'double-circle',
  'f-circ': 'junction', 'filled-circle': 'junction', junction: 'junction',
  fork: 'fork', join: 'fork',
  hourglass: 'hourglass', collate: 'hourglass',
  'cross-circ': 'summary', 'crossed-circle': 'summary', summary: 'summary',
  tri: 'triangle', extract: 'triangle', triangle: 'triangle',
  bolt: 'bolt', 'com-link': 'bolt', 'lightning-bolt': 'bolt',
  brace: 'comment', 'brace-l': 'comment', comment: 'comment',
  'brace-r': 'comment-right',
  braces: 'braces',
};

export function shapeFromMermaidName(name: string): ShapeId | null {
  return MERMAID_ALIASES[name.trim().toLowerCase()] ?? null;
}

/** Sintaxis clásica: apertura → posibles cierres, cada uno con su forma. Ordenado de más largo a más corto. */
export interface ClassicSyntax {
  open: string;
  closes: readonly { close: string; shape: ShapeId }[];
}

export const CLASSIC_SYNTAX: readonly ClassicSyntax[] = [
  { open: '(((', closes: [{ close: ')))', shape: 'double-circle' }] },
  { open: '([', closes: [{ close: '])', shape: 'terminal' }] },
  { open: '((', closes: [{ close: '))', shape: 'circle' }] },
  { open: '[[', closes: [{ close: ']]', shape: 'subroutine' }] },
  { open: '[(', closes: [{ close: ')]', shape: 'database' }] },
  { open: '[/', closes: [{ close: '/]', shape: 'io' }, { close: '\\]', shape: 'trapezoid' }] },
  { open: '[\\', closes: [{ close: '\\]', shape: 'lean-l' }, { close: '/]', shape: 'trapezoid-alt' }] },
  { open: '{{', closes: [{ close: '}}', shape: 'hexagon' }] },
  { open: '[', closes: [{ close: ']', shape: 'process' }] },
  { open: '(', closes: [{ close: ')', shape: 'rounded' }] },
  { open: '{', closes: [{ close: '}', shape: 'decision' }] },
  { open: '>', closes: [{ close: ']', shape: 'odd' }] },
];

/** Formas por categoría, en el orden del catálogo. */
export function shapesByCategory(): Record<ShapeCategory, ShapeDef[]> {
  const result: Record<ShapeCategory, ShapeDef[]> = { basic: [], process: [], data: [], documents: [], control: [], annotations: [] };
  for (const def of DEFS) result[def.category].push(def);
  return result;
}
