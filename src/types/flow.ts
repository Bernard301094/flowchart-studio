import type { Edge, Node } from '@xyflow/react';

/** Formas estándar de diagrama de flujo soportadas por el editor. */
export type FlowShape = 'terminal' | 'process' | 'decision' | 'io';

export const FLOW_SHAPES: readonly FlowShape[] = ['terminal', 'process', 'decision', 'io'];

export type FlowNodeData = {
  label: string;
};

export type FlowNode = Node<FlowNodeData, FlowShape>;

/** Trazado visual de la conexión (Mermaid no lo distingue por arista; se guarda en el comentario @layout). */
export type EdgeLineType = 'smoothstep' | 'bezier' | 'straight' | 'step';

/** Estilo de línea: se corresponde 1:1 con los operadores de Mermaid (-->, -.->, ==>). */
export type EdgeStroke = 'solid' | 'dashed' | 'thick';

export type FlowEdgeData = {
  label: string;
  lineType: EdgeLineType;
  stroke: EdgeStroke;
  arrow: boolean;
};

export type FlowEdge = Edge<FlowEdgeData, 'editable'>;

export type Direction = 'TD' | 'LR' | 'BT' | 'RL';

export const DIRECTIONS: readonly Direction[] = ['TD', 'LR', 'BT', 'RL'];

export interface FlowDocument {
  nodes: FlowNode[];
  edges: FlowEdge[];
  direction: Direction;
}

export type ThemeMode = 'light' | 'dark';

export type PanelTab = 'properties' | 'code';

/** Quién originó el último cambio del documento: evita bucles en la sincronización bidireccional. */
export type ChangeOrigin = 'init' | 'canvas' | 'code';

export interface CodeError {
  message: string;
  /** Línea 1-based del error, si se pudo determinar. */
  line: number | null;
}

export type NoticeKind = 'info' | 'success' | 'error';

export interface Notice {
  id: number;
  kind: NoticeKind;
  text: string;
}

export const DEFAULT_EDGE_DATA: FlowEdgeData = {
  label: '',
  lineType: 'smoothstep',
  stroke: 'solid',
  arrow: true,
};

export const SHAPE_LABELS: Record<FlowShape, string> = {
  terminal: 'Inicio / Fin',
  process: 'Proceso',
  decision: 'Decisión',
  io: 'Entrada / Salida',
};

export const SHAPE_DEFAULT_TEXT: Record<FlowShape, string> = {
  terminal: 'Inicio',
  process: 'Proceso',
  decision: '¿Condición?',
  io: 'Datos',
};

export const LINE_TYPE_LABELS: Record<EdgeLineType, string> = {
  smoothstep: 'Ortogonal suave',
  step: 'Ortogonal',
  bezier: 'Curva',
  straight: 'Recta',
};

export const STROKE_LABELS: Record<EdgeStroke, string> = {
  solid: 'Continua',
  dashed: 'Discontinua',
  thick: 'Gruesa',
};

export const DIRECTION_LABELS: Record<Direction, string> = {
  TD: 'Arriba → abajo',
  LR: 'Izquierda → derecha',
  BT: 'Abajo → arriba',
  RL: 'Derecha → izquierda',
};
