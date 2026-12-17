import { useFlowStore } from '@/store/flowStore';

/** Acceso al historial deshacer/rehacer del documento. */
export function useHistory() {
  const undo = useFlowStore((state) => state.undo);
  const redo = useFlowStore((state) => state.redo);
  const canUndo = useFlowStore((state) => state.past.length > 0);
  const canRedo = useFlowStore((state) => state.future.length > 0);
  return { undo, redo, canUndo, canRedo };
}
