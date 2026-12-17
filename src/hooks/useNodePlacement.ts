import { useCallback } from 'react';
import { useReactFlow, type XYPosition } from '@xyflow/react';
import { useFlowStore } from '@/store/flowStore';
import { estimateNodeSize } from '@/lib/layout/nodeSize';
import { SHAPE_DEFAULT_TEXT, type FlowEdge, type FlowNode, type FlowShape } from '@/types/flow';

export const GRID_SIZE = 16;
export const DND_MIME = 'application/x-flowchart-shape';

const snap = (value: number) => Math.round(value / GRID_SIZE) * GRID_SIZE;

/** Coloca nodos nuevos centrados en un punto del lienzo (soltar) o en el centro visible (clic/tap). */
export function useNodePlacement() {
  const { screenToFlowPosition } = useReactFlow<FlowNode, FlowEdge>();

  const placeAt = useCallback((shape: FlowShape, center: XYPosition) => {
    const { addNode, snapToGrid, nodes } = useFlowStore.getState();
    const size = estimateNodeSize(shape, SHAPE_DEFAULT_TEXT[shape]);
    let x = center.x - size.width / 2;
    let y = center.y - size.height / 2;
    if (snapToGrid) {
      x = snap(x);
      y = snap(y);
    }
    // Evita apilar nodos exactamente en el mismo sitio al pulsar varias veces la paleta.
    const occupied = (px: number, py: number) =>
      nodes.some((node) => Math.abs(node.position.x - px) < 8 && Math.abs(node.position.y - py) < 8);
    let attempts = 0;
    while (occupied(x, y) && attempts < 20) {
      x += GRID_SIZE * 2;
      y += GRID_SIZE * 2;
      attempts += 1;
    }
    return addNode(shape, { x, y });
  }, []);

  const placeAtScreenPoint = useCallback(
    (shape: FlowShape, clientX: number, clientY: number) => placeAt(shape, screenToFlowPosition({ x: clientX, y: clientY })),
    [placeAt, screenToFlowPosition],
  );

  const placeAtViewportCenter = useCallback(
    (shape: FlowShape) => {
      const pane = document.querySelector('.react-flow')?.getBoundingClientRect();
      if (!pane) return placeAt(shape, { x: 0, y: 0 });
      return placeAtScreenPoint(shape, pane.left + pane.width / 2, pane.top + pane.height / 2);
    },
    [placeAt, placeAtScreenPoint],
  );

  return { placeAtScreenPoint, placeAtViewportCenter };
}
