// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

/* ---------- Liveblocks simulado en memoria (misma API que usa la app) ---------- */
type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();
const storages = new Map<string, unknown>();
let currentRoom = '';

function notify(roomId: string) {
  for (const listener of listeners.get(roomId) ?? []) listener();
}

vi.mock('@liveblocks/client', () => {
  class LiveMap<V> {
    private map: Map<string, V>;
    roomId = '';
    constructor(entries?: [string, V][]) {
      this.map = new Map(entries);
    }
    get size() {
      return this.map.size;
    }
    get(key: string) {
      return this.map.get(key);
    }
    set(key: string, value: V) {
      this.map.set(key, structuredClone(value));
      if (!batching) notify(this.roomId);
    }
    delete(key: string) {
      this.map.delete(key);
      if (!batching) notify(this.roomId);
    }
    values() {
      return this.map.values();
    }
  }
  class LiveObject<T extends Record<string, unknown>> {
    private data: T;
    roomId = '';
    constructor(data: T) {
      this.data = { ...data };
    }
    get<K extends keyof T>(key: K) {
      return this.data[key];
    }
    set<K extends keyof T>(key: K, value: T[K]) {
      this.data[key] = value;
      if (!batching) notify(this.roomId);
    }
  }
  let batching = false;
  const createClient = () => ({
    enterRoom: (roomId: string, options: { initialStorage: { nodes: LiveMap<unknown>; edges: LiveMap<unknown>; meta: LiveObject<{ direction: string }> } }) => {
      currentRoom = roomId;
      if (!storages.has(roomId)) {
        const { nodes, edges, meta } = options.initialStorage;
        nodes.roomId = edges.roomId = meta.roomId = roomId;
        storages.set(roomId, new LiveObject({ nodes, edges, meta }));
      }
      const room = {
        getStorage: async () => ({ root: storages.get(roomId) }),
        subscribe: (target: unknown, callback: (value?: unknown) => void) => {
          if (target === 'status') {
            callback('connected');
            return () => undefined;
          }
          if (target === 'others') {
            callback([{ connectionId: 7, presence: { name: 'Ana', color: '#e11d48', cursor: { x: 10, y: 20 } } }]);
            return () => undefined;
          }
          const set = listeners.get(roomId) ?? new Set<Listener>();
          const listener = () => callback();
          set.add(listener);
          listeners.set(roomId, set);
          return () => set.delete(listener);
        },
        batch: (fn: () => void) => {
          batching = true;
          try {
            fn();
          } finally {
            batching = false;
          }
          notify(roomId);
        },
        updatePresence: () => undefined,
      };
      return { room, leave: () => undefined };
    },
  });
  return { createClient, LiveMap, LiveObject };
});

const flush = async (ms = 120) => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
};

describe('collaboration sync (Liveblocks simulado)', () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_LIVEBLOCKS_PUBLIC_KEY', 'pk_test_123');
    listeners.clear();
    storages.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    act(() => root?.unmount());
    container.remove();
    vi.unstubAllEnvs();
  });

  async function mount() {
    const { useCollaboration, collaborationAvailable } = await import('@/hooks/useCollaboration');
    const { useFlowStore } = await import('@/store/flowStore');
    expect(collaborationAvailable).toBe(true);
    function Harness() {
      useCollaboration();
      return null;
    }
    root = createRoot(container);
    act(() => root.render(<Harness />));
    return useFlowStore;
  }

  it('publica el diagrama en una sala nueva y sincroniza en ambos sentidos', async () => {
    const useFlowStore = await mount();
    act(() => useFlowStore.getState().setCollabRoom('sala-1'));
    await flush();
    const state = useFlowStore.getState();
    expect(state.collabStatus).toBe('connected');
    expect(state.peers).toEqual([{ connectionId: 7, name: 'Ana', color: '#e11d48', cursor: { x: 10, y: 20 } }]);

    const storage = storages.get('sala-1') as { get: (key: string) => { size: number; get: (id: string) => Record<string, unknown>; set: (id: string, value: unknown) => void } };
    expect(storage.get('nodes').size).toBe(state.nodes.length);

    // Cambio remoto → se aplica sin historial.
    const history = useFlowStore.getState().past.length;
    const remoteNode = storage.get('nodes').get('N1') as { data: { label: string } };
    act(() => storage.get('nodes').set('N1', { ...remoteNode, data: { ...remoteNode.data, label: 'Remoto' } }));
    await flush(20);
    expect(useFlowStore.getState().nodes.find((n) => n.id === 'N1')?.data.label).toBe('Remoto');
    expect(useFlowStore.getState().past.length).toBe(history);
    expect(useFlowStore.getState().lastOrigin).toBe('remote');

    // Cambio local → se envía a la sala.
    act(() => useFlowStore.getState().updateNodeLabel('N2', 'Local'));
    await flush();
    expect((storage.get('nodes').get('N2') as { data: { label: string } }).data.label).toBe('Local');

    // Borrado local → se borra en la sala.
    act(() => useFlowStore.getState().deleteElements(['N6'], []));
    await flush();
    expect(storage.get('nodes').size).toBe(useFlowStore.getState().nodes.length);
  });

  it('al unirse a una sala con contenido abre un diagrama nuevo sin sobrescribir el actual', async () => {
    const useFlowStore = await mount();
    const before = useFlowStore.getState().activeDiagramId;
    // Otra persona ya creó la sala con un nodo.
    const { LiveMap, LiveObject } = await import('@liveblocks/client');
    const nodes = new LiveMap([['X1', { id: 'X1', type: 'database', position: { x: 0, y: 0 }, data: { label: 'Compartido' } }]]) as unknown as { roomId: string };
    const edges = new LiveMap() as unknown as { roomId: string };
    const meta = new LiveObject({ direction: 'LR' }) as unknown as { roomId: string };
    nodes.roomId = edges.roomId = meta.roomId = 'sala-2';
    storages.set('sala-2', new LiveObject({ nodes, edges, meta }));

    act(() => useFlowStore.getState().setCollabRoom('sala-2'));
    await flush();
    const state = useFlowStore.getState();
    expect(state.activeDiagramId).not.toBe(before);
    expect(state.nodes.map((n) => [n.id, n.type, n.data.label])).toEqual([['X1', 'database', 'Compartido']]);
    expect(state.direction).toBe('LR');
    expect(state.library[before]).toBeDefined();

    // Cambiar de diagrama cierra la sesión.
    act(() => useFlowStore.getState().switchDiagram(before));
    await flush(20);
    expect(useFlowStore.getState().collabRoomId).toBeNull();
    expect(currentRoom).toBe('sala-2');
  });
});
