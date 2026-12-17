import { useEffect } from 'react';
import type { XYPosition } from '@xyflow/react';
import type { Client, JsonObject, LiveMap, LiveObject } from '@liveblocks/client';
import { selectDocument, useFlowStore } from '@/store/flowStore';
import { diffMaps, documentFromRoom, isEmptyDiff, snapshotDocument, type ElementSnapshot } from '@/lib/collab/diff';
import { tNow } from './useT';

type Presence = { cursor: { x: number; y: number } | null; name: string; color: string };
type Storage = {
  nodes: LiveMap<string, JsonObject>;
  edges: LiveMap<string, JsonObject>;
  meta: LiveObject<{ direction: string }>;
};

declare global {
  interface Liveblocks {
    Presence: Presence;
    Storage: Storage;
  }
}

const PUBLIC_KEY = (import.meta.env.VITE_LIVEBLOCKS_PUBLIC_KEY as string | undefined)?.trim() ?? '';

/** La colaboración solo está disponible si se configuró la clave pública de Liveblocks al compilar. */
export const collaborationAvailable = PUBLIC_KEY.startsWith('pk_');

const PEER_COLORS = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#db2777', '#4f46e5'];
const PUSH_INTERVAL_MS = 50;

let client: Client | null = null;
let updatePresence: ((patch: Partial<Presence>) => void) | null = null;

/** Envía la posición del puntero (coordenadas del lienzo) a la sala, si hay una sesión activa. */
export function updateCollabCursor(position: XYPosition | null): void {
  updatePresence?.({ cursor: position ? { x: Math.round(position.x), y: Math.round(position.y) } : null });
}

function sameSnapshot(a: ElementSnapshot, b: ElementSnapshot): boolean {
  return a.direction === b.direction && isEmptyDiff(diffMaps(a.nodes, b.nodes)) && isEmptyDiff(diffMaps(a.edges, b.edges));
}

/**
 * Sesión colaborativa con Liveblocks. El documento se guarda en la sala como dos LiveMap (nodos y
 * aristas por id), así dos personas editando elementos distintos no se pisan. Los cambios locales se
 * envían como diferencias cada 50 ms; los remotos se aplican sin entrar en el historial local.
 */
export function useCollaboration(): void {
  const roomId = useFlowStore((state) => state.collabRoomId);

  useEffect(() => {
    if (!roomId || !collaborationAvailable) return;
    let disposed = false;
    const cleanups: (() => void)[] = [];
    const store = useFlowStore.getState();
    store.setCollabStatus('connecting');

    void (async () => {
      try {
        const { createClient, LiveMap: LiveMapClass, LiveObject: LiveObjectClass } = await import('@liveblocks/client');
        if (disposed) return;
        client ??= createClient({ publicApiKey: PUBLIC_KEY, throttle: 32 });
        const name = useFlowStore.getState().userName || tNow('collab.anonymous');
        const color = PEER_COLORS[Math.floor(Math.random() * PEER_COLORS.length)] as string;
        const { room, leave } = client.enterRoom(roomId, {
          initialPresence: { cursor: null, name, color },
          initialStorage: {
            nodes: new LiveMapClass<string, JsonObject>(),
            edges: new LiveMapClass<string, JsonObject>(),
            meta: new LiveObjectClass({ direction: 'TD' }),
          },
        });
        cleanups.push(leave);
        updatePresence = (patch) => room.updatePresence(patch);

        cleanups.push(
          room.subscribe('status', (status) => {
            const state = useFlowStore.getState();
            if (status === 'connected') state.setCollabStatus('connected');
            else if (status === 'connecting' || status === 'reconnecting' || status === 'initial') state.setCollabStatus('connecting');
            else state.setCollabStatus('error');
          }),
        );
        cleanups.push(
          room.subscribe('others', (others) => {
            useFlowStore.getState().setPeers(
              others.map((other) => ({
                connectionId: other.connectionId,
                name: other.presence.name || tNow('collab.anonymous'),
                color: other.presence.color || '#64748b',
                cursor: other.presence.cursor,
              })),
            );
          }),
        );

        const { root } = await room.getStorage();
        if (disposed) return;
        const nodesMap = root.get('nodes');
        const edgesMap = root.get('edges');
        const meta = root.get('meta');

        const readRoom = () => documentFromRoom([...nodesMap.values()], [...edgesMap.values()], meta.get('direction'));
        let lastSynced: ElementSnapshot;

        const local = useFlowStore.getState();
        if (nodesMap.size === 0 && edgesMap.size === 0) {
          // Sala nueva: se publica el diagrama actual.
          const snapshot = snapshotDocument(selectDocument(local));
          room.batch(() => {
            for (const [id, json] of snapshot.nodes) nodesMap.set(id, JSON.parse(json) as JsonObject);
            for (const [id, json] of snapshot.edges) edgesMap.set(id, JSON.parse(json) as JsonObject);
            meta.set('direction', snapshot.direction);
          });
          lastSynced = snapshot;
        } else {
          // Sala existente: su contenido se abre en un diagrama nuevo para no sobrescribir el actual.
          const remote = readRoom() ?? { nodes: [], edges: [], direction: 'TD' as const };
          if (local.nodes.length > 0) local.newDiagram(tNow('collab.sessionName'), remote);
          else useFlowStore.getState().applyRemoteDocument(remote);
          lastSynced = snapshotDocument(remote);
        }

        cleanups.push(
          room.subscribe(
            root,
            () => {
              const remote = readRoom();
              if (!remote) return;
              const snapshot = snapshotDocument(remote);
              if (sameSnapshot(snapshot, lastSynced)) return;
              lastSynced = snapshot;
              useFlowStore.getState().applyRemoteDocument(remote);
            },
            { isDeep: true },
          ),
        );

        // La sesión está ligada a un diagrama concreto de la biblioteca.
        const sessionDiagramId = useFlowStore.getState().activeDiagramId;
        cleanups.push(
          useFlowStore.subscribe((state) => {
            if (state.activeDiagramId !== sessionDiagramId && state.collabRoomId === roomId) {
              state.setCollabRoom(null);
              state.notify('info', tNow('collab.leftOnSwitch'));
            }
          }),
        );

        let timer: ReturnType<typeof setTimeout> | null = null;
        const push = () => {
          timer = null;
          const state = useFlowStore.getState();
          const snapshot = snapshotDocument(selectDocument(state));
          const nodeDiff = diffMaps(lastSynced.nodes, snapshot.nodes);
          const edgeDiff = diffMaps(lastSynced.edges, snapshot.edges);
          const directionChanged = snapshot.direction !== lastSynced.direction;
          if (isEmptyDiff(nodeDiff) && isEmptyDiff(edgeDiff) && !directionChanged) return;
          lastSynced = snapshot;
          room.batch(() => {
            for (const [id, json] of nodeDiff.set) nodesMap.set(id, JSON.parse(json) as JsonObject);
            for (const id of nodeDiff.remove) nodesMap.delete(id);
            for (const [id, json] of edgeDiff.set) edgesMap.set(id, JSON.parse(json) as JsonObject);
            for (const id of edgeDiff.remove) edgesMap.delete(id);
            if (directionChanged) meta.set('direction', snapshot.direction);
          });
        };
        cleanups.push(
          useFlowStore.subscribe((state, previous) => {
            if (state.nodes === previous.nodes && state.edges === previous.edges && state.direction === previous.direction) return;
            if (state.lastOrigin === 'remote') return;
            if (timer === null) timer = setTimeout(push, PUSH_INTERVAL_MS);
          }),
        );
        cleanups.push(() => {
          if (timer !== null) clearTimeout(timer);
        });
      } catch (error) {
        console.error('[flowchart-studio] Error de colaboración:', error);
        if (!disposed) {
          useFlowStore.getState().setCollabStatus('error');
          useFlowStore.getState().notify('error', tNow('collab.failed'));
        }
      }
    })();

    return () => {
      disposed = true;
      updatePresence = null;
      for (const cleanup of cleanups.reverse()) cleanup();
      const state = useFlowStore.getState();
      state.setPeers([]);
      state.setCollabStatus('idle');
    };
  }, [roomId]);
}
