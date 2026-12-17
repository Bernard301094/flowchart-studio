import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { FlowNode } from '@/types/flow';
import { useFlowStore } from '@/store/flowStore';
import { tNow } from './useT';

const TIP_KEY = 'flowchart-studio:touch-tip';

const COARSE_QUERY = '(pointer: coarse)';

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(COARSE_QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/** true si el puntero principal es táctil (móvil o tablet). */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(COARSE_QUERY).matches,
    () => false,
  );
}

/** Copias no arrastrables por nodo: misma identidad mientras el nodo no cambie, para no re-medir el lienzo. */
const locked = new WeakMap<FlowNode, FlowNode>();

function lockedCopy(node: FlowNode): FlowNode {
  let copy = locked.get(node);
  if (!copy) {
    copy = { ...node, draggable: false };
    locked.set(node, copy);
  }
  return copy;
}

/**
 * En pantallas táctiles, arrastrar sobre un nodo o grupo sin seleccionar desplaza la vista
 * (React Flow solo bloquea el desplazamiento en elementos arrastrables). Para mover algo,
 * primero se toca para seleccionarlo. En escritorio no cambia nada.
 */
export function useTouchDragNodes(nodes: FlowNode[]): FlowNode[] {
  const coarse = useCoarsePointer();
  return useMemo(() => (coarse ? nodes.map((node) => (node.selected ? node : lockedCopy(node))) : nodes), [coarse, nodes]);
}

/** La primera vez en una pantalla táctil, explica cómo moverse y cómo mover elementos. */
export function useTouchTip(): void {
  const coarse = useCoarsePointer();
  useEffect(() => {
    if (!coarse) return;
    try {
      if (localStorage.getItem(TIP_KEY)) return;
      localStorage.setItem(TIP_KEY, '1');
    } catch {
      return;
    }
    useFlowStore.getState().notify('info', tNow('palette.tipTouch'));
  }, [coarse]);
}
