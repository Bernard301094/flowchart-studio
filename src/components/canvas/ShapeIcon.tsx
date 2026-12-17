import { getShape, type ShapeId } from '@/lib/shapes/registry';
import { ShapeBackground } from './nodes/ShapeBackground';

/** Miniatura de una forma para la paleta, el selector de formas y las plantillas. */
export function ShapeIcon({ shape, size = 24 }: { shape: ShapeId; size?: number }) {
  const def = getShape(shape);
  const tall = def.square || (def.fixed && def.fixed.height >= def.fixed.width * 0.8);
  const width = tall ? size : Math.round(size * 1.5);
  const height = def.id === 'fork' ? Math.round(size * 0.3) : size;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: Math.round(size * 1.5), height: size }}>
      <ShapeBackground
        shape={shape}
        width={width - 3}
        height={height - 3}
        strokeWidth={1.25}
        className="overflow-visible"
      />
    </span>
  );
}
