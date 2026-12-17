import type { EdgeLineType, EdgeStroke, FlowShape } from '@/types/flow';

/** Delimitadores con los que el serializador escribe cada forma. */
export const SHAPE_DELIMITERS: Record<FlowShape, readonly [open: string, close: string]> = {
  terminal: ['([', '])'],
  process: ['[', ']'],
  decision: ['{', '}'],
  io: ['[/', '/]'],
};

export interface ShapeSyntax {
  open: string;
  /** Posibles cierres válidos para la apertura (p. ej. trapecios `[/ … \]`). */
  closes: readonly string[];
  shape: FlowShape;
  /** Nombre de la forma Mermaid original cuando se convierte a otra del editor. */
  convertedFrom?: string;
}

/**
 * Tabla de aperturas reconocidas por el parser, ordenadas de la más larga a la más corta
 * para que `([` gane a `(` y `[/` gane a `[`.
 */
export const SHAPE_SYNTAX: readonly ShapeSyntax[] = [
  { open: '(((', closes: [')))'], shape: 'terminal', convertedFrom: 'círculo doble' },
  { open: '([', closes: ['])'], shape: 'terminal' },
  { open: '((', closes: ['))'], shape: 'terminal', convertedFrom: 'círculo' },
  { open: '[[', closes: [']]'], shape: 'process', convertedFrom: 'subrutina' },
  { open: '[(', closes: [')]'], shape: 'process', convertedFrom: 'base de datos' },
  { open: '[/', closes: ['/]', '\\]'], shape: 'io' },
  { open: '[\\', closes: ['\\]', '/]'], shape: 'io' },
  { open: '{{', closes: ['}}'], shape: 'decision', convertedFrom: 'hexágono' },
  { open: '[', closes: [']'], shape: 'process' },
  { open: '(', closes: [')'], shape: 'terminal', convertedFrom: 'rectángulo redondeado' },
  { open: '{', closes: ['}'], shape: 'decision' },
  { open: '>', closes: [']'], shape: 'io', convertedFrom: 'asimétrica' },
];

/** Operadores de arista que escribe el serializador. */
export function edgeOperator(stroke: EdgeStroke, arrow: boolean): string {
  switch (stroke) {
    case 'dashed':
      return arrow ? '-.->' : '-.-';
    case 'thick':
      return arrow ? '==>' : '===';
    case 'solid':
      return arrow ? '-->' : '---';
  }
}

/** Metadatos de disposición guardados en un comentario `%% @layout {...}` que Mermaid ignora. */
export interface LayoutMeta {
  nodes: Record<string, [number, number]>;
  edges: Record<string, EdgeLineType>;
}

export const LAYOUT_PREFIX = '%% @layout ';
