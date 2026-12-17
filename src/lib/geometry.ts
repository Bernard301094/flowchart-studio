import {
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  Position,
  type InternalNode,
} from '@xyflow/react';
import type { XYPosition } from '@xyflow/react';
import type { Direction, EdgeLineType, FlowNode } from '@/types/flow';
import { getShape } from '@/lib/shapes/registry';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  inset: number;
}

function rectOf(node: InternalNode<FlowNode>): Rect {
  return {
    x: node.internals.positionAbsolute.x,
    y: node.internals.positionAbsolute.y,
    width: node.measured.width ?? node.width ?? 0,
    height: node.measured.height ?? node.height ?? 0,
    inset: 0,
  };
}

function withInset(rect: Rect, node: InternalNode<FlowNode>): Rect {
  const shape = node.type === 'group' ? null : getShape(node.type);
  return { ...rect, inset: shape?.sideInset ? shape.sideInset(rect.width, rect.height) : 0 };
}

function anchor(rect: Rect, position: Position, offset: number): { x: number; y: number } {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const inset = rect.inset;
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
  const source = withInset(rectOf(sourceNode), sourceNode);
  const target = withInset(rectOf(targetNode), targetNode);
  const nested = nestedEndpoints(source, target, offset);
  if (nested) return nested;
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

const OPPOSITE: Record<Position, Position> = {
  [Position.Top]: Position.Bottom,
  [Position.Bottom]: Position.Top,
  [Position.Left]: Position.Right,
  [Position.Right]: Position.Left,
};

const containsRect = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

/**
 * Conexión entre un nodo y el grupo que lo contiene: sale por el lado del nodo más cercano al borde
 * del grupo y termina en ese borde.
 */
function nestedEndpoints(source: Rect, target: Rect, offset: number): EdgeEndpoints | null {
  const sourceInside = containsRect(target, source);
  if (!sourceInside && !containsRect(source, target)) return null;
  const inner = sourceInside ? source : target;
  const outer = sourceInside ? target : source;
  const candidates: [Position, number][] = [
    [Position.Top, inner.y - outer.y],
    [Position.Bottom, outer.y + outer.height - (inner.y + inner.height)],
    [Position.Left, inner.x - outer.x],
    [Position.Right, outer.x + outer.width - (inner.x + inner.width)],
  ];
  const [side] = candidates.reduce((best, candidate) => (candidate[1] < best[1] ? candidate : best));
  const innerPoint = anchor(inner, side, offset);
  const outerPoint = isVertical(side)
    ? { x: innerPoint.x, y: side === Position.Top ? outer.y : outer.y + outer.height }
    : { x: side === Position.Left ? outer.x : outer.x + outer.width, y: innerPoint.y };
  const [start, end] = sourceInside ? [innerPoint, outerPoint] : [outerPoint, innerPoint];
  return {
    sourceX: start.x,
    sourceY: start.y,
    targetX: end.x,
    targetY: end.y,
    sourcePosition: sourceInside ? side : OPPOSITE[side],
    targetPosition: sourceInside ? OPPOSITE[side] : side,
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

/** Lado de un nodo más adecuado para salir hacia un punto (usado con puntos intermedios). */
function sideTowards(rect: Rect, point: XYPosition): Position {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const dx = (point.x - cx) / Math.max(1, rect.width / 2);
  const dy = (point.y - cy) / Math.max(1, rect.height / 2);
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? Position.Right : Position.Left;
  return dy > 0 ? Position.Bottom : Position.Top;
}

export interface WaypointRoute {
  path: string;
  labelX: number;
  labelY: number;
  start: XYPosition;
  end: XYPosition;
  /** Puntos de toda la ruta (extremos incluidos), para dibujar asas de inserción. */
  points: XYPosition[];
}

/**
 * Ruta que pasa por puntos intermedios: tramos rectos con esquinas suavizadas
 * (o curva continua si el trazado es "curva").
 */
export function buildWaypointRoute(
  sourceNode: InternalNode<FlowNode>,
  targetNode: InternalNode<FlowNode>,
  waypoints: readonly XYPosition[],
  lineType: EdgeLineType,
): WaypointRoute {
  const source = withInset(rectOf(sourceNode), sourceNode);
  const target = withInset(rectOf(targetNode), targetNode);
  const first = waypoints[0] as XYPosition;
  const last = waypoints[waypoints.length - 1] as XYPosition;
  const start = anchor(source, sideTowards(source, first), 0);
  const end = anchor(target, sideTowards(target, last), 0);
  const points = [start, ...waypoints, end];

  let path: string;
  if (lineType === 'bezier') {
    // Catmull-Rom convertida a Bézier cúbica para una curva suave que pasa por todos los puntos.
    path = `M${points[0]?.x},${points[0]?.y}`;
    for (let index = 0; index < points.length - 1; index += 1) {
      const p0 = points[Math.max(0, index - 1)] as XYPosition;
      const p1 = points[index] as XYPosition;
      const p2 = points[index + 1] as XYPosition;
      const p3 = points[Math.min(points.length - 1, index + 2)] as XYPosition;
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
      const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      path += ` C${c1.x},${c1.y} ${c2.x},${c2.y} ${p2.x},${p2.y}`;
    }
  } else {
    const radius = lineType === 'smoothstep' ? 10 : 0;
    path = `M${start.x},${start.y}`;
    for (let index = 1; index < points.length - 1; index += 1) {
      const previous = points[index - 1] as XYPosition;
      const current = points[index] as XYPosition;
      const next = points[index + 1] as XYPosition;
      if (radius === 0) {
        path += ` L${current.x},${current.y}`;
        continue;
      }
      const inLength = Math.hypot(current.x - previous.x, current.y - previous.y);
      const outLength = Math.hypot(next.x - current.x, next.y - current.y);
      const r = Math.min(radius, inLength / 2, outLength / 2);
      const before = { x: current.x - ((current.x - previous.x) / (inLength || 1)) * r, y: current.y - ((current.y - previous.y) / (inLength || 1)) * r };
      const after = { x: current.x + ((next.x - current.x) / (outLength || 1)) * r, y: current.y + ((next.y - current.y) / (outLength || 1)) * r };
      path += ` L${before.x},${before.y} Q${current.x},${current.y} ${after.x},${after.y}`;
    }
    path += ` L${end.x},${end.y}`;
  }

  // Etiqueta en el punto medio de la longitud de la polilínea.
  const lengths = points.slice(1).map((point, index) => Math.hypot(point.x - (points[index] as XYPosition).x, point.y - (points[index] as XYPosition).y));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let remaining = total / 2;
  let labelX = start.x;
  let labelY = start.y;
  for (let index = 0; index < lengths.length; index += 1) {
    const length = lengths[index] as number;
    const a = points[index] as XYPosition;
    const b = points[index + 1] as XYPosition;
    if (remaining <= length || index === lengths.length - 1) {
      const ratio = length === 0 ? 0 : remaining / length;
      labelX = a.x + (b.x - a.x) * Math.min(1, ratio);
      labelY = a.y + (b.y - a.y) * Math.min(1, ratio);
      break;
    }
    remaining -= length;
  }
  return { path, labelX, labelY, start, end, points };
}
