import {
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  Position,
  type InternalNode,
} from '@xyflow/react';
import type { Direction, EdgeLineType, FlowNode, FlowShape } from '@/types/flow';

/** Inclinación horizontal del paralelogramo de Entrada/Salida (compartida por el dibujo y las aristas). */
export function ioSkew(width: number, height: number): number {
  return Math.max(0, Math.min(26, width * 0.18, height * 0.6));
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  shape: FlowShape;
}

function rectOf(node: InternalNode<FlowNode>): Rect {
  return {
    x: node.internals.positionAbsolute.x,
    y: node.internals.positionAbsolute.y,
    width: node.measured.width ?? node.width ?? 0,
    height: node.measured.height ?? node.height ?? 0,
    shape: node.type ?? 'process',
  };
}

function anchor(rect: Rect, position: Position, offset: number): { x: number; y: number } {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const inset = rect.shape === 'io' ? ioSkew(rect.width, rect.height) / 2 : 0;
  switch (position) {
    case Position.Left:
      return { x: rect.x + inset, y: cy + offset };
    case Position.Right:
      return { x: rect.x + rect.width - inset, y: cy + offset };
    case Position.Top:
      return { x: cx + offset, y: rect.y };
    case Position.Bottom:
      return { x: cx + offset, y: rect.y + rect.height };
  }
}

export interface EdgeEndpoints {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
}

/** Diferencia máxima (px) entre extremos casi alineados que se corrige para evitar "escalones" de 2-3 px. */
const ALIGN_TOLERANCE = 12;

const isVertical = (position: Position) => position === Position.Top || position === Position.Bottom;

/**
 * Elige los lados por los que se conectan dos nodos según su posición relativa:
 * - En general gana el eje con mayor separación libre (Z u horizontal/vertical recta).
 * - Las conexiones de retorno en diagonal (contra el sentido del flujo) salen hacia atrás
 *   y entran por el lateral del destino (forma de L), para no solaparse con las de avance.
 * `offset` desplaza ambos extremos en perpendicular para separar aristas opuestas entre el mismo par.
 */
export function getEdgeEndpoints(
  sourceNode: InternalNode<FlowNode>,
  targetNode: InternalNode<FlowNode>,
  direction: Direction,
  offset = 0,
): EdgeEndpoints {
  const source = rectOf(sourceNode);
  const target = rectOf(targetNode);
  const dx = target.x + target.width / 2 - (source.x + source.width / 2);
  const dy = target.y + target.height / 2 - (source.y + source.height / 2);
  const gapX = Math.abs(dx) - (source.width + target.width) / 2;
  const gapY = Math.abs(dy) - (source.height + target.height) / 2;
  const diagonal = gapX > 0 && gapY > 0;

  let sourcePosition: Position;
  let targetPosition: Position;
  const backward =
    diagonal &&
    ((direction === 'TD' && dy < 0) ||
      (direction === 'BT' && dy > 0) ||
      (direction === 'LR' && dx < 0) ||
      (direction === 'RL' && dx > 0));

  if (backward && (direction === 'TD' || direction === 'BT')) {
    sourcePosition = direction === 'TD' ? Position.Top : Position.Bottom;
    targetPosition = dx >= 0 ? Position.Left : Position.Right;
  } else if (backward) {
    sourcePosition = direction === 'LR' ? Position.Left : Position.Right;
    targetPosition = dy >= 0 ? Position.Top : Position.Bottom;
  } else if (gapX > gapY) {
    sourcePosition = dx >= 0 ? Position.Right : Position.Left;
    targetPosition = dx >= 0 ? Position.Left : Position.Right;
  } else {
    sourcePosition = dy >= 0 ? Position.Bottom : Position.Top;
    targetPosition = dy >= 0 ? Position.Top : Position.Bottom;
  }

  const start = anchor(source, sourcePosition, offset);
  const end = anchor(target, targetPosition, offset);
  if (isVertical(sourcePosition) && isVertical(targetPosition) && Math.abs(start.x - end.x) <= ALIGN_TOLERANCE) {
    start.x = end.x = (start.x + end.x) / 2;
  } else if (!isVertical(sourcePosition) && !isVertical(targetPosition) && Math.abs(start.y - end.y) <= ALIGN_TOLERANCE) {
    start.y = end.y = (start.y + end.y) / 2;
  }
  return {
    sourceX: start.x,
    sourceY: start.y,
    targetX: end.x,
    targetY: end.y,
    sourcePosition,
    targetPosition,
  };
}

/** Devuelve [path, labelX, labelY] según el trazado elegido. */
export function buildEdgePath(lineType: EdgeLineType, endpoints: EdgeEndpoints): [string, number, number] {
  switch (lineType) {
    case 'straight': {
      const [path, labelX, labelY] = getStraightPath(endpoints);
      return [path, labelX, labelY];
    }
    case 'bezier': {
      const [path, labelX, labelY] = getBezierPath(endpoints);
      return [path, labelX, labelY];
    }
    case 'step': {
      const [path, labelX, labelY] = getSmoothStepPath({ ...endpoints, borderRadius: 0 });
      return [path, labelX, labelY];
    }
    case 'smoothstep': {
      const [path, labelX, labelY] = getSmoothStepPath({ ...endpoints, borderRadius: 10 });
      return [path, labelX, labelY];
    }
  }
}
