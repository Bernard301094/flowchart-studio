import type { Edge, Node, XYPosition } from '@xyflow/react';
import type { ShapeId } from '@/lib/shapes/registry';
import type { Message } from '@/lib/i18n';

export type { ShapeId } from '@/lib/shapes/registry';

/** Estilo visual opcional de un nodo; se serializa como `style id fill:…,stroke:…` en Mermaid. */
export interface NodeStyle {
  fill?: string;
  stroke?: string;
  color?: string;
  fontSize?: number;
}

export type GroupVariant = 'group' | 'lane';

export type FlowNodeData = {
  label: string;
  style?: NodeStyle;
  /** Solo para nodos de tipo grupo. */
  variant?: GroupVariant;
  /** Solo grupos: dirección propia del contenido (`direction LR` dentro del subgraph). Sin valor, hereda la del diagrama. */
  direction?: Direction;
};

/** Tipo de nodo de React Flow: una forma del catálogo o un grupo (subgraph). */
export type FlowNodeType = ShapeId | 'group';

export type FlowNode = Node<FlowNodeData, FlowNodeType>;

/** Trazado visual de la conexión (Mermaid no lo distingue por arista; se guarda en el comentario @layout). */
export type EdgeLineType = 'smoothstep' | 'bezier' | 'straight' | 'step';

/** Estilo de línea: se corresponde 1:1 con los operadores de Mermaid (-->, -.->, ==>). */
export type EdgeStroke = 'solid' | 'dashed' | 'thick';

export type FlowEdgeData = {
  label: string;
  lineType: EdgeLineType;
  stroke: EdgeStroke;
  arrow: boolean;
  /** Color de la línea (`linkStyle n stroke:#…`). */
  color?: string;
  /** Puntos intermedios en coordenadas absolutas del lienzo. */
  waypoints?: XYPosition[];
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

export type Language = 'es' | 'pt' | 'en';

export const LANGUAGES: readonly Language[] = ['es', 'pt', 'en'];

export type PanelTab = 'properties' | 'code';

/** Quién originó el último cambio del documento: evita bucles en la sincronización bidireccional. */
export type ChangeOrigin = 'init' | 'canvas' | 'code' | 'remote';

export interface CodeError {
  msg: Message;
  /** Detalle adicional (p. ej. el motivo por el que el lienzo no puede representar código válido). */
  cause?: Message;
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

export const LINE_TYPES: readonly EdgeLineType[] = ['smoothstep', 'step', 'bezier', 'straight'];

export const STROKES: readonly EdgeStroke[] = ['solid', 'dashed', 'thick'];

export function isGroupNode(node: Pick<FlowNode, 'type'>): boolean {
  return node.type === 'group';
}
