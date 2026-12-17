import type { DragEvent } from 'react';
import { FLOW_SHAPES, SHAPE_LABELS, type FlowShape } from '@/types/flow';
import { DND_MIME, useNodePlacement } from '@/hooks/useNodePlacement';
import { ShapeIcon } from '@/components/canvas/ShapeIcon';

/** Paleta de nodos: arrastrar al lienzo, o pulsar/tocar para añadir en el centro (útil en móvil). */
export function NodePalette() {
  const { placeAtViewportCenter } = useNodePlacement();

  const handleDragStart = (event: DragEvent, shape: FlowShape) => {
    event.dataTransfer.setData(DND_MIME, shape);
    event.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <aside
      aria-label="Paleta de nodos"
      className="flex w-16 shrink-0 flex-col gap-1 border-r border-slate-200 bg-white p-2 md:w-48 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="hidden px-2 pt-1 pb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase md:block dark:text-slate-500">
        Nodos
      </p>
      {FLOW_SHAPES.map((shape) => (
        <button
          key={shape}
          type="button"
          draggable
          onDragStart={(event) => handleDragStart(event, shape)}
          onClick={() => placeAtViewportCenter(shape)}
          title={`${SHAPE_LABELS[shape]} — arrastra al lienzo o pulsa para añadir`}
          aria-label={`Añadir ${SHAPE_LABELS[shape]}`}
          className="group flex cursor-grab flex-col items-center gap-1 rounded-xl border border-transparent px-1 py-2 text-slate-600 transition-colors hover:border-slate-200 hover:bg-slate-50 active:cursor-grabbing md:flex-row md:gap-3 md:px-2 dark:text-slate-300 dark:hover:border-slate-800 dark:hover:bg-slate-900"
        >
          <ShapeIcon shape={shape} size={22} />
          <span className="text-[10px] leading-tight md:text-sm">{SHAPE_LABELS[shape]}</span>
        </button>
      ))}
      <div className="mt-auto hidden rounded-lg bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-500 md:block dark:bg-slate-900 dark:text-slate-400">
        <p>
          <b className="font-semibold">Doble clic</b> en un nodo o conexión para editar su texto.
        </p>
        <p className="mt-1.5">
          Arrastra desde los puntos de un nodo para conectarlo.
        </p>
      </div>
    </aside>
  );
}
