import type { FlowShape } from '@/types/flow';

/** Miniatura de cada forma para la paleta y el panel de propiedades. */
export function ShapeIcon({ shape, size = 28 }: { shape: FlowShape; size?: number }) {
  const width = size * 1.5;
  const height = size;
  const common = { className: `fs-shape fs-shape-${shape}`, strokeWidth: 1.5 };
  return (
    <svg width={width} height={height} viewBox="0 0 42 28" aria-hidden="true">
      {shape === 'terminal' && <rect x="2" y="5" width="38" height="18" rx="9" {...common} />}
      {shape === 'process' && <rect x="3" y="4" width="36" height="20" rx="3" {...common} />}
      {shape === 'decision' && <polygon points="21,2 40,14 21,26 2,14" strokeLinejoin="round" {...common} />}
      {shape === 'io' && <polygon points="10,4 40,4 32,24 2,24" strokeLinejoin="round" {...common} />}
    </svg>
  );
}
