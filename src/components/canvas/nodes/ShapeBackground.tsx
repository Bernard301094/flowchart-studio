import { memo } from 'react';
import type { FlowShape } from '@/types/flow';
import { ioSkew } from '@/lib/geometry';

interface ShapeBackgroundProps {
  shape: FlowShape;
  width: number;
  height: number;
  selected: boolean;
}

const STROKE = 1.5;

function shapeElement(shape: FlowShape, width: number, height: number, inset: number, props: React.SVGProps<SVGElement>) {
  const w = width - inset * 2;
  const h = height - inset * 2;
  switch (shape) {
    case 'terminal':
      return <rect x={inset} y={inset} width={w} height={h} rx={h / 2} ry={h / 2} {...(props as React.SVGProps<SVGRectElement>)} />;
    case 'process':
      return <rect x={inset} y={inset} width={w} height={h} rx={6} ry={6} {...(props as React.SVGProps<SVGRectElement>)} />;
    case 'decision': {
      const points = `${width / 2},${inset} ${width - inset},${height / 2} ${width / 2},${height - inset} ${inset},${height / 2}`;
      return <polygon points={points} strokeLinejoin="round" {...(props as React.SVGProps<SVGPolygonElement>)} />;
    }
    case 'io': {
      const skew = ioSkew(width, height);
      const points = `${inset + skew},${inset} ${width - inset},${inset} ${width - inset - skew},${height - inset} ${inset},${height - inset}`;
      return <polygon points={points} strokeLinejoin="round" {...(props as React.SVGProps<SVGPolygonElement>)} />;
    }
  }
}

/** Dibuja la forma en SVG con el tamaño real del nodo, así el borde es nítido a cualquier zoom. */
export const ShapeBackground = memo(function ShapeBackground({ shape, width, height, selected }: ShapeBackgroundProps) {
  if (width <= 0 || height <= 0) return null;
  return (
    <svg
      className="pointer-events-none absolute inset-0 overflow-visible"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {selected &&
        shapeElement(shape, width, height, -2, {
          className: 'fs-shape-halo',
          fill: 'none',
          strokeWidth: 6,
        })}
      {shapeElement(shape, width, height, STROKE / 2, {
        className: `fs-shape fs-shape-${shape}${selected ? ' is-selected' : ''}`,
        strokeWidth: selected ? 2 : STROKE,
      })}
    </svg>
  );
});
