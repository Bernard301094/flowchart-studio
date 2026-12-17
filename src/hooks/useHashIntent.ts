import { useEffect } from 'react';
import { useFlowStore } from '@/store/flowStore';
import { decodeShare, readHashIntent } from '@/lib/share';
import { collaborationAvailable } from './useCollaboration';
import { tNow } from './useT';

function clearHash(): void {
  try {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  } catch {
    window.location.hash = '';
  }
}

/** Sala pendiente de unirse cuando aún no se ha indicado el nombre. */
let pendingRoom: string | null = null;

export function takePendingRoom(): string | null {
  const room = pendingRoom;
  pendingRoom = null;
  return room;
}

/**
 * Procesa el fragmento de la URL al abrir la app:
 * - `#share=…` abre una copia del diagrama compartido en un diagrama nuevo.
 * - `#room=…` se une a la sesión colaborativa (pidiendo el nombre la primera vez).
 * Además mantiene `#room=…` en la URL mientras hay una sesión activa.
 */
export function useHashIntent(): void {
  useEffect(() => {
    const handle = () => {
      const intent = readHashIntent(window.location.hash);
      if (!intent) return;
      const store = useFlowStore.getState();
      if (intent.kind === 'share') {
        const shared = decodeShare(intent.payload);
        clearHash();
        if (!shared) {
          store.notify('error', tNow('share.invalidLink'));
          return;
        }
        store.newDiagram(shared.name || tNow('share.sharedName'), shared.doc);
        store.notify('success', tNow('share.opened'));
        return;
      }
      if (!collaborationAvailable) {
        clearHash();
        store.notify('error', tNow('collab.unavailable'));
        return;
      }
      if (store.collabRoomId === intent.roomId) return;
      if (!store.userName) {
        pendingRoom = intent.roomId;
        store.setModal('collab-name');
      } else {
        store.setCollabRoom(intent.roomId);
      }
    };
    handle();
    window.addEventListener('hashchange', handle);

    const unsubscribe = useFlowStore.subscribe((state, previous) => {
      if (state.collabRoomId === previous.collabRoomId) return;
      if (state.collabRoomId) {
        const target = `#room=${state.collabRoomId}`;
        if (window.location.hash !== target) history.replaceState(null, '', target);
      } else if (readHashIntent(window.location.hash)?.kind === 'room') {
        clearHash();
      }
    });
    return () => {
      window.removeEventListener('hashchange', handle);
      unsubscribe();
    };
  }, []);
}
