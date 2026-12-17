import type { EdgeLineType, EdgeStroke } from '@/types/flow';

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

export interface EdgeLayoutMeta {
  /** Trazado, si no es el predeterminado. */
  t?: EdgeLineType;
  /** Puntos intermedios absolutos. */
  p?: [number, number][];
}

/** Metadatos de disposición guardados en un comentario `%% @layout {...}` que Mermaid ignora. */
export interface LayoutMeta {
  /** Posición de cada nodo o grupo (relativa a su grupo padre, como en el lienzo). */
  nodes: Record<string, [number, number]>;
  /** Tamaño de los grupos. */
  sizes: Record<string, [number, number]>;
  /** Grupos mostrados como carriles (swimlanes). */
  lanes: string[];
  edges: Record<string, EdgeLayoutMeta>;
}

export const LAYOUT_PREFIX = '%% @layout ';

export function emptyLayoutMeta(): LayoutMeta {
  return { nodes: {}, sizes: {}, lanes: [], edges: {} };
}
