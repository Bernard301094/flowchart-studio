import type { XYPosition } from '@xyflow/react';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HelperResult {
  /** Posición ajustada (solo en los ejes con guía). */
  x?: number;
  y?: number;
  /** Coordenada de la guía vertical / horizontal, en el mismo sistema que las cajas. */
  lineX?: number;
  lineY?: number;
}

const THRESHOLD = 6;

/**
 * Guías magnéticas: compara bordes y centros del nodo arrastrado con los de sus hermanos
 * y devuelve el ajuste más cercano por eje (dentro del umbral).
 */
export function computeHelperLines(position: XYPosition, moving: { width: number; height: number }, others: readonly Box[], threshold = THRESHOLD): HelperResult {
  const result: HelperResult = {};
  let bestX = threshold + 1;
  let bestY = threshold + 1;
  const movingX = [
    { offset: 0, value: position.x },
    { offset: moving.width / 2, value: position.x + moving.width / 2 },
    { offset: moving.width, value: position.x + moving.width },
  ];
  const movingY = [
    { offset: 0, value: position.y },
    { offset: moving.height / 2, value: position.y + moving.height / 2 },
    { offset: moving.height, value: position.y + moving.height },
  ];
  for (const box of others) {
    const targetsX = [box.x, box.x + box.width / 2, box.x + box.width];
    const targetsY = [box.y, box.y + box.height / 2, box.y + box.height];
    for (const candidate of movingX) {
      for (const target of targetsX) {
        const distance = Math.abs(candidate.value - target);
        if (distance < bestX) {
          bestX = distance;
          result.x = target - candidate.offset;
          result.lineX = target;
        }
      }
    }
    for (const candidate of movingY) {
      for (const target of targetsY) {
        const distance = Math.abs(candidate.value - target);
        if (distance < bestY) {
          bestY = distance;
          result.y = target - candidate.offset;
          result.lineY = target;
        }
      }
    }
  }
  return result;
}
