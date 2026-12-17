import type { FlowNode } from '@/types/flow';
import { getShape } from '@/lib/shapes/registry';

const CHAR_WIDTH = 7.6;
const LINE_HEIGHT = 20;
const MAX_TEXT_WIDTH = 220;

export const GROUP_MIN_SIZE = { width: 240, height: 160 };

/** Estimación del tamaño de una forma cuando aún no se ha medido en el DOM (p. ej. justo tras importar). */
export function estimateNodeSize(type: string | undefined, label: string): { width: number; height: number } {
  if (type === 'group') return { ...GROUP_MIN_SIZE };
  const shape = getShape(type);
  if (shape.fixed) return { ...shape.fixed };
  const lines = label.split('\n');
  let wrappedLines = 0;
  let textWidth = 0;
  for (const line of lines) {
    const raw = Math.max(1, line.length) * CHAR_WIDTH;
    wrappedLines += Math.max(1, Math.ceil(raw / MAX_TEXT_WIDTH));
    textWidth = Math.max(textWidth, Math.min(raw, MAX_TEXT_WIDTH));
  }
  const [top, right, bottom, left] = shape.padding;
  let width = Math.max(shape.minWidth, Math.ceil(textWidth + left + right));
  let height = Math.max(shape.minHeight, Math.ceil(wrappedLines * LINE_HEIGHT + top + bottom));
  if (shape.square) width = height = Math.max(width, height);
  return { width, height };
}

export function getNodeSize(node: FlowNode): { width: number; height: number } {
  const width = node.measured?.width ?? node.width;
  const height = node.measured?.height ?? node.height;
  if (width && height) return { width, height };
  return estimateNodeSize(node.type, node.data.label);
}
