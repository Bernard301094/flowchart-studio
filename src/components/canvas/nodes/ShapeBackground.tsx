import { memo, type CSSProperties } from 'react';
import type { NodeStyle, ShapeId } from '@/types/flow';
import { getShape, type PartFill } from '@/lib/shapes/registry';

interface ShapeBackgroundProps {
  shape: ShapeId;
  width: number;
  height: number;
  selected?: boolean;
  style?: NodeStyle;
  strokeWidth?: number;
  className?: string;
}

/** Colores personalizados: el relleno afecta a las partes "fill" y el borde a todos los trazos. */
function partStyle(fill: PartFill, style: NodeStyle | undefined): CSSProperties | undefined {
  if (!style?.fill && !style?.stroke) return undefined;
  const css: CSSProperties = {};
  if (style.stroke) css.stroke = style.stroke;
  if (fill === 'fill' && style.fill) css.fill = style.fill;
  if (fill === 'stroke' && style.stroke) css.fill = style.stroke;
  return css;
}

/** Dibuja la forma en SVG al tamaño real del nodo, con bordes nítidos a cualquier zoom. */
export const ShapeBackground = memo(function ShapeBackground({
  shape,
  width,
  height,
  selected = false,
  style,
  strokeWidth = 1.5,
  className = 'pointer-events-none absolute inset-0 overflow-visible',
}: ShapeBackgroundProps) {
  if (width <= 0 || height <= 0) return null;
  const def = getShape(shape);
  const parts = def.parts(width, height);
  return (
    <svg className={className} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {selected &&
        parts.map((part, index) => (
          <path key={`halo-${index}`} d={part.d} className="fs-shape-halo" fill="none" strokeWidth={6} strokeLinejoin="round" />
        ))}
      {parts.map((part, index) => (
        <path
          key={index}
          d={part.d}
          className={`fs-shape fs-tone-${def.tone} fs-part-${part.fill} fs-shape-id-${def.id}${selected ? ' is-selected' : ''}`}
          style={partStyle(part.fill, style)}
          strokeWidth={selected ? strokeWidth + 0.5 : strokeWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
          fillRule="evenodd"
        />
      ))}
    </svg>
  );
});
