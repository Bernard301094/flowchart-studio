import type { FlowNode, FlowShape } from '@/types/flow';

/** Tamaño mínimo de cada forma; debe coincidir con los mínimos CSS de ShapeNode. */
export const SHAPE_MIN_SIZE: Record<FlowShape, { width: number; height: number }> = {
  terminal: { width: 120, height: 48 },
  process: { width: 140, height: 56 },
  decision: { width: 160, height: 96 },
  io: { width: 150, height: 56 },
};

const CHAR_WIDTH = 7.6;
const LINE_HEIGHT = 20;
const MAX_TEXT_WIDTH = 220;

/** Estimación del tamaño cuando el nodo aún no se ha medido en el DOM (p. ej. justo tras importar). */
export function estimateNodeSize(shape: FlowShape, label: string): { width: number; height: number } {
  const min = SHAPE_MIN_SIZE[shape];
  const lines = label.split('\n');
  let wrappedLines = 0;
  let textWidth = 0;
  for (const line of lines) {
    const raw = Math.max(1, line.length) * CHAR_WIDTH;
    wrappedLines += Math.max(1, Math.ceil(raw / MAX_TEXT_WIDTH));
    textWidth = Math.max(textWidth, Math.min(raw, MAX_TEXT_WIDTH));
  }
  const paddingX = shape === 'decision' ? 80 : shape === 'io' ? 56 : 40;
  const paddingY = shape === 'decision' ? 48 : 24;
  return {
    width: Math.max(min.width, Math.ceil(textWidth + paddingX)),
    height: Math.max(min.height, Math.ceil(wrappedLines * LINE_HEIGHT + paddingY)),
  };
}

export function getNodeSize(node: FlowNode): { width: number; height: number } {
  const width = node.measured?.width ?? node.width;
  const height = node.measured?.height ?? node.height;
  if (width && height) return { width, height };
  return estimateNodeSize(node.type ?? 'process', node.data.label);
}
