import { useCallback } from 'react';
import { useReactFlow, type XYPosition } from '@xyflow/react';
import { useFlowStore } from '@/store/flowStore';
import { estimateNodeSize, getNodeSize } from '@/lib/layout/nodeSize';
import { isShapeId, type ShapeId } from '@/lib/shapes/registry';
import type { FlowEdge, FlowNode, GroupVariant } from '@/types/flow';

export const GRID_SIZE = 16;
export const DND_MIME = 'application/x-flowchart-shape';

/** Lo que se puede soltar desde la paleta: una forma o un contenedor. */
export type PaletteItem = ShapeId | `group:${GroupVariant}`;

export function isPaletteItem(value: string): value is PaletteItem {
  return isShapeId(value) || value === 'group:group' || value === 'group:lane';
}

const snap = (value: number) => Math.round(value / GRID_SIZE) * GRID_SIZE;

/** Coloca elementos nuevos centrados en un punto del lienzo (soltar) o en el centro visible (clic/tap). */
export function useNodePlacement() {
  const { screenToFlowPosition } = useReactFlow<FlowNode, FlowEdge>();

  const placeAt = useCallback((item: PaletteItem, center: XYPosition) => {
    const { addNode, createGroup, snapToGrid, nodes } = useFlowStore.getState();
    const isGroup = item.startsWith('group:');
    const size = isGroup
      ? item === 'group:lane'
        ? { width: 640, height: 200 }
        : { width: 320, height: 220 }
      : estimateNodeSize(item, '');
    let x = center.x - size.width / 2;
    let y = center.y - size.height / 2;
    if (snapToGrid) {
      x = snap(x);
      y = snap(y);
    }
    // Busca el hueco libre más cercano en espiral para no tapar nodos existentes.
    const margin = 16;
    const boxes = nodes
      .filter((node) => !node.parentId && node.type !== 'group')
      .map((node) => ({ ...node.position, ...getNodeSize(node) }));
    const overlaps = (px: number, py: number) =>
      boxes.some((box) => px < box.x + box.width + margin && px + size.width + margin > box.x && py < box.y + box.height + margin && py + size.height + margin > box.y);
    if (!isGroup && overlaps(x, y)) {
      const step = GRID_SIZE * 3;
      search: for (let ring = 1; ring <= 12; ring += 1) {
        for (let dx = -ring; dx <= ring; dx += 1) {
          for (let dy = -ring; dy <= ring; dy += 1) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
            const candidateX = x + dx * step;
            const candidateY = y + dy * step;
            if (!overlaps(candidateX, candidateY)) {
              x = candidateX;
              y = candidateY;
              break search;
            }
          }
        }
      }
    }
    if (isGroup) return createGroup(item === 'group:lane' ? 'lane' : 'group', { x, y });
    return addNode(item as ShapeId, { x, y });
  }, []);

  const placeAtScreenPoint = useCallback(
    (item: PaletteItem, clientX: number, clientY: number) => placeAt(item, screenToFlowPosition({ x: clientX, y: clientY })),
    [placeAt, screenToFlowPosition],
  );

  const placeAtViewportCenter = useCallback(
    (item: PaletteItem) => {
      const pane = document.querySelector('.react-flow')?.getBoundingClientRect();
      if (!pane) return placeAt(item, { x: 0, y: 0 });
      return placeAtScreenPoint(item, pane.left + pane.width / 2, pane.top + pane.height / 2);
    },
    [placeAt, placeAtScreenPoint],
  );

  return { placeAt, placeAtScreenPoint, placeAtViewportCenter };
}
