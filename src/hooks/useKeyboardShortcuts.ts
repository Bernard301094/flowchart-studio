import { useEffect } from 'react';
import { useReactFlow } from '@xyflow/react';
import { useFlowStore, type NavDirection } from '@/store/flowStore';
import type { FlowEdge, FlowNode } from '@/types/flow';
import { tNow } from './useT';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.closest('.cm-editor')) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

const ARROWS: Record<string, NavDirection> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/**
 * Atajos globales del editor. Se ignoran mientras se escribe en un campo o en el editor de código
 * (que tiene sus propios atajos), y mientras hay un diálogo abierto.
 */
export function useKeyboardShortcuts(): void {
  const { fitView, zoomIn, zoomOut } = useReactFlow<FlowNode, FlowEdge>();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const store = useFlowStore.getState();
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      // Paleta de comandos y búsqueda funcionan también desde campos de texto del lienzo.
      if (mod && key === 'k') {
        event.preventDefault();
        store.setModal(store.modal === 'commands' ? null : 'commands');
        return;
      }
      if (isTypingTarget(event.target) || store.modal) return;

      if (event.key === 'Escape') {
        if (store.contextMenu) store.openContextMenu(null);
        else if (store.searchOpen) store.setSearchOpen(false);
        else if (store.editingEdgeId) store.setEditingEdge(null);
        else store.clearSelection();
        return;
      }

      if (mod && key === 'z' && !event.shiftKey) {
        event.preventDefault();
        store.undo();
      } else if (mod && (key === 'y' || (key === 'z' && event.shiftKey))) {
        event.preventDefault();
        store.redo();
      } else if (mod && key === 'c') {
        if (store.copySelection() > 0) event.preventDefault();
      } else if (mod && key === 'x') {
        if (store.cutSelection() > 0) event.preventDefault();
      } else if (mod && key === 'v') {
        if (store.paste() > 0) event.preventDefault();
      } else if (mod && key === 'd') {
        event.preventDefault();
        store.duplicateSelection();
      } else if (mod && key === 'a') {
        event.preventDefault();
        store.selectAll();
      } else if (mod && key === 'g') {
        event.preventDefault();
        if (event.shiftKey) {
          const group = store.nodes.find((node) => node.selected && node.type === 'group');
          if (group) store.ungroup(group.id);
        } else {
          store.groupSelection('group');
        }
      } else if (mod && key === 'f') {
        event.preventDefault();
        store.setSearchOpen(true);
      } else if (mod && key === 's') {
        event.preventDefault();
        store.notify('info', tNow('notice.autosaved'));
      } else if (!mod && (event.key === 'Delete' || event.key === 'Backspace')) {
        event.preventDefault();
        store.deleteSelected();
      } else if (!mod && event.key === 'Tab') {
        const selected = store.nodes.filter((node) => node.selected);
        if (selected.length === 1 && selected[0]?.type !== 'group') {
          event.preventDefault();
          store.addChildNode(selected[0]?.id ?? '');
        }
      } else if (!mod && (event.key === 'Enter' || event.key === 'F2')) {
        const selectedNodes = store.nodes.filter((node) => node.selected);
        const selectedEdges = store.edges.filter((edge) => edge.selected);
        if (selectedNodes.length === 1 && selectedEdges.length === 0) {
          event.preventDefault();
          store.setEditingNode(selectedNodes[0]?.id ?? null);
        } else if (selectedEdges.length === 1 && selectedNodes.length === 0) {
          event.preventDefault();
          store.setEditingEdge(selectedEdges[0]?.id ?? null);
        }
      } else if (event.altKey && ARROWS[event.key]) {
        event.preventDefault();
        store.selectNeighbor(ARROWS[event.key] as NavDirection);
      } else if (event.shiftKey && event.code === 'Digit1') {
        void fitView({ padding: 0.2, duration: 300, maxZoom: 1.25 });
      } else if (event.shiftKey && key === 'l') {
        store.autoLayout();
        setTimeout(() => void fitView({ padding: 0.2, duration: 300, maxZoom: 1.25 }), 60);
      } else if (!mod && (event.key === '+' || event.key === '=')) {
        void zoomIn({ duration: 200 });
      } else if (!mod && event.key === '-') {
        void zoomOut({ duration: 200 });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fitView, zoomIn, zoomOut]);
}
