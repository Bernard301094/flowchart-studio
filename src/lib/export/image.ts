import { toPng, toSvg } from 'html-to-image';
import type { Rect } from '@xyflow/react';

export type ImageFormat = 'png' | 'svg';

interface CaptureOptions {
  format: ImageFormat;
  bounds: Rect;
  background: string;
  padding?: number;
  pixelRatio?: number;
}

function excludeFromExport(node: Node): boolean {
  if (!(node instanceof Element)) return true;
  const classes = node.classList;
  return !(
    classes.contains('react-flow__handle') ||
    classes.contains('fs-no-export') ||
    classes.contains('react-flow__minimap') ||
    classes.contains('react-flow__controls')
  );
}

/**
 * Captura el diagrama completo (no solo lo visible) a tamaño real: se rasteriza el viewport de React Flow
 * con una transformación que encuadra los límites de todos los nodos más un margen.
 */
export async function captureDiagram({
  format,
  bounds,
  background,
  padding = 40,
  pixelRatio = 2,
}: CaptureOptions): Promise<string> {
  const viewport = document.querySelector<HTMLElement>('.react-flow__viewport');
  const root = document.querySelector<HTMLElement>('.react-flow');
  if (!viewport || !root) throw new Error('No se encontró el lienzo para exportar.');

  const width = Math.ceil(bounds.width + padding * 2);
  const height = Math.ceil(bounds.height + padding * 2);
  const options = {
    backgroundColor: background,
    width,
    height,
    pixelRatio: format === 'png' ? pixelRatio : 1,
    cacheBust: true,
    filter: excludeFromExport,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${padding - bounds.x}px, ${padding - bounds.y}px) scale(1)`,
    },
  };

  root.classList.add('fs-exporting');
  try {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    return format === 'png' ? await toPng(viewport, options) : await toSvg(viewport, options);
  } finally {
    root.classList.remove('fs-exporting');
  }
}
