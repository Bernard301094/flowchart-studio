import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type XYPosition,
} from '@xyflow/react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  DEFAULT_EDGE_DATA,
  SHAPE_DEFAULT_TEXT,
  type ChangeOrigin,
  type CodeError,
  type Direction,
  type FlowDocument,
  type FlowEdge,
  type FlowEdgeData,
  type FlowNode,
  type FlowShape,
  type Notice,
  type NoticeKind,
  type PanelTab,
  type ThemeMode,
} from '@/types/flow';
import { nextEdgeId, nextNodeId } from '@/lib/ids';
import { layoutNodes } from '@/lib/layout/dagre';
import { documentSchema, fromPlainDocument, toPlainDocument } from '@/lib/schema';
import { createSampleDocument } from './initialDocument';
import { debouncedLocalStorage } from './storage';

const HISTORY_LIMIT = 100;
export const STORAGE_KEY = 'flowchart-studio:v1';

interface Snapshot {
  nodes: FlowNode[];
  edges: FlowEdge[];
  direction: Direction;
}

export interface FlowState extends FlowDocument {
  past: Snapshot[];
  future: Snapshot[];
  lastOrigin: ChangeOrigin;

  /** Texto del editor Mermaid. Es una proyección del documento salvo mientras el usuario lo edita. */
  code: string;
  /** El editor tiene cambios aún no aplicados al lienzo (pendientes o inválidos). */
  codeDirty: boolean;
  codeError: CodeError | null;
  codeWarnings: string[];

  editingEdgeId: string | null;
  theme: ThemeMode;
  panelOpen: boolean;
  panelTab: PanelTab;
  panelWidth: number;
  snapToGrid: boolean;
  notice: Notice | null;

  onNodesChange: (changes: NodeChange<FlowNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<FlowEdge>[]) => void;
  onConnect: (connection: Connection) => void;
  /** Arrastre de nodos: solo se registra en el historial si algún nodo cambió de posición. */
  beginDrag: () => void;
  endDrag: () => void;
  addNode: (shape: FlowShape, position: XYPosition) => string;
  updateNodeLabel: (id: string, label: string) => void;
  setNodeShape: (id: string, shape: FlowShape) => void;
  updateEdgeData: (id: string, patch: Partial<FlowEdgeData>) => void;
  deleteSelected: () => void;
  deleteElements: (nodeIds: readonly string[], edgeIds: readonly string[]) => void;
  clearSelection: () => void;
  /** Selecciona solo esta conexión (p. ej. al pulsar su etiqueta). */
  selectEdge: (id: string) => void;
  setDirection: (direction: Direction) => void;
  autoLayout: () => void;
  replaceDocument: (doc: FlowDocument, origin: Exclude<ChangeOrigin, 'init'>) => void;
  undo: () => void;
  redo: () => void;

  setCode: (code: string) => void;
  setGeneratedCode: (code: string) => void;
  setCodeStatus: (status: { error: CodeError | null; warnings: string[] }) => void;
  discardCodeChanges: () => void;

  setEditingEdge: (id: string | null) => void;
  toggleTheme: () => void;
  setPanelOpen: (open: boolean) => void;
  setPanelTab: (tab: PanelTab) => void;
  setPanelWidth: (width: number) => void;
  toggleSnapToGrid: () => void;
  notify: (kind: NoticeKind, text: string) => void;
  dismissNotice: () => void;
}

interface PersistedState {
  document: ReturnType<typeof toPlainDocument>;
  theme: ThemeMode;
  panelOpen: boolean;
  panelTab: PanelTab;
  panelWidth: number;
  snapToGrid: boolean;
}

function prefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

function snapshotOf(state: FlowDocument): Snapshot {
  return { nodes: state.nodes, edges: state.edges, direction: state.direction };
}

/** Campos de historial a aplicar antes de una mutación que el usuario puede deshacer. */
function pushHistory(state: FlowState): Pick<FlowState, 'past' | 'future'> {
  const past = [...state.past, snapshotOf(state)];
  return { past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past, future: [] };
}

/**
 * Marca un cambio hecho en el lienzo. El código se regenera a partir de él, salvo que el editor
 * tenga cambios sin aplicar: esos nunca se sobrescriben en silencio.
 */
const CANVAS_CHANGE = { lastOrigin: 'canvas' as const };

let noticeCounter = 0;
let dragOrigin: Snapshot | null = null;
const sample = createSampleDocument();

export const useFlowStore = create<FlowState>()(
  persist<FlowState, [], [], PersistedState>(
    (set, get) => ({
      nodes: sample.nodes,
      edges: sample.edges,
      direction: sample.direction,
      past: [],
      future: [],
      lastOrigin: 'init',
      code: '',
      codeDirty: false,
      codeError: null,
      codeWarnings: [],
      editingEdgeId: null,
      theme: prefersDark() ? 'dark' : 'light',
      panelOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
      panelTab: 'code',
      panelWidth: 400,
      snapToGrid: true,
      notice: null,

      onNodesChange: (changes) => {
        const structural = changes.some(
          (change) => change.type === 'position' || change.type === 'remove' || change.type === 'add' || change.type === 'replace',
        );
        set((state) => ({
          nodes: applyNodeChanges(changes, state.nodes),
          ...(structural ? CANVAS_CHANGE : {}),
        }));
      },

      onEdgesChange: (changes) => {
        const structural = changes.some((change) => change.type !== 'select');
        set((state) => ({
          edges: applyEdgeChanges(changes, state.edges),
          ...(structural ? CANVAS_CHANGE : {}),
        }));
      },

      onConnect: (connection) => {
        if (!connection.source || !connection.target || connection.source === connection.target) return;
        set((state) => {
          const edge: FlowEdge = {
            id: nextEdgeId(state.edges, connection.source, connection.target),
            type: 'editable',
            source: connection.source,
            target: connection.target,
            data: { ...DEFAULT_EDGE_DATA },
          };
          return { ...pushHistory(state), edges: addEdge(edge, state.edges), ...CANVAS_CHANGE };
        });
      },

      beginDrag: () => {
        dragOrigin = snapshotOf(get());
      },

      endDrag: () => {
        const origin = dragOrigin;
        dragOrigin = null;
        if (!origin) return;
        const before = new Map(origin.nodes.map((node) => [node.id, node.position]));
        const moved = get().nodes.some((node) => {
          const previous = before.get(node.id);
          return previous !== undefined && (previous.x !== node.position.x || previous.y !== node.position.y);
        });
        if (!moved) return;
        set((state) => {
          const past = [...state.past, origin];
          return { past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past, future: [] };
        });
      },

      addNode: (shape, position) => {
        const id = nextNodeId(get().nodes);
        set((state) => ({
          ...pushHistory(state),
          nodes: [
            ...state.nodes.map((node) => (node.selected ? { ...node, selected: false } : node)),
            { id, type: shape, position, data: { label: SHAPE_DEFAULT_TEXT[shape] }, selected: true },
          ],
          edges: state.edges.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)),
          ...CANVAS_CHANGE,
        }));
        return id;
      },

      updateNodeLabel: (id, label) => {
        const node = get().nodes.find((candidate) => candidate.id === id);
        if (!node || node.data.label === label) return;
        set((state) => ({
          ...pushHistory(state),
          nodes: state.nodes.map((candidate) =>
            candidate.id === id ? { ...candidate, data: { ...candidate.data, label } } : candidate,
          ),
          ...CANVAS_CHANGE,
        }));
      },

      setNodeShape: (id, shape) => {
        const node = get().nodes.find((candidate) => candidate.id === id);
        if (!node || node.type === shape) return;
        set((state) => ({
          ...pushHistory(state),
          nodes: state.nodes.map((candidate) => (candidate.id === id ? { ...candidate, type: shape } : candidate)),
          ...CANVAS_CHANGE,
        }));
      },

      updateEdgeData: (id, patch) => {
        const edge = get().edges.find((candidate) => candidate.id === id);
        if (!edge) return;
        const current = { ...DEFAULT_EDGE_DATA, ...edge.data };
        const changed = (Object.keys(patch) as (keyof FlowEdgeData)[]).some((key) => patch[key] !== current[key]);
        if (!changed) return;
        set((state) => ({
          ...pushHistory(state),
          edges: state.edges.map((candidate) =>
            candidate.id === id ? { ...candidate, data: { ...current, ...patch } } : candidate,
          ),
          ...CANVAS_CHANGE,
        }));
      },

      deleteSelected: () => {
        const { nodes, edges } = get();
        get().deleteElements(
          nodes.filter((node) => node.selected).map((node) => node.id),
          edges.filter((edge) => edge.selected).map((edge) => edge.id),
        );
      },

      deleteElements: (nodeIds, edgeIds) => {
        if (nodeIds.length === 0 && edgeIds.length === 0) return;
        const removedNodes = new Set(nodeIds);
        const removedEdges = new Set(edgeIds);
        set((state) => ({
          ...pushHistory(state),
          nodes: state.nodes.filter((node) => !removedNodes.has(node.id)),
          edges: state.edges.filter(
            (edge) => !removedEdges.has(edge.id) && !removedNodes.has(edge.source) && !removedNodes.has(edge.target),
          ),
          editingEdgeId: state.editingEdgeId && removedEdges.has(state.editingEdgeId) ? null : state.editingEdgeId,
          ...CANVAS_CHANGE,
        }));
      },

      clearSelection: () =>
        set((state) => ({
          nodes: state.nodes.some((node) => node.selected)
            ? state.nodes.map((node) => (node.selected ? { ...node, selected: false } : node))
            : state.nodes,
          edges: state.edges.some((edge) => edge.selected)
            ? state.edges.map((edge) => (edge.selected ? { ...edge, selected: false } : edge))
            : state.edges,
          editingEdgeId: null,
        })),

      selectEdge: (id) =>
        set((state) => ({
          nodes: state.nodes.some((node) => node.selected)
            ? state.nodes.map((node) => (node.selected ? { ...node, selected: false } : node))
            : state.nodes,
          edges: state.edges.map((edge) => {
            const selected = edge.id === id;
            return edge.selected === selected ? edge : { ...edge, selected };
          }),
        })),

      setDirection: (direction) => {
        if (get().direction === direction) return;
        set((state) => ({ ...pushHistory(state), direction, ...CANVAS_CHANGE }));
      },

      autoLayout: () => {
        const { nodes, edges, direction } = get();
        if (nodes.length === 0) return;
        set((state) => ({ ...pushHistory(state), nodes: layoutNodes(nodes, edges, direction), ...CANVAS_CHANGE }));
      },

      replaceDocument: (doc, origin) =>
        set((state) => ({
          ...pushHistory(state),
          nodes: doc.nodes,
          edges: doc.edges,
          direction: doc.direction,
          editingEdgeId: null,
          lastOrigin: origin,
          codeDirty: false,
          codeError: null,
        })),

      undo: () => {
        const state = get();
        const previous = state.past.at(-1);
        if (!previous) return;
        set({
          ...previous,
          past: state.past.slice(0, -1),
          future: [snapshotOf(state), ...state.future].slice(0, HISTORY_LIMIT),
          editingEdgeId: null,
          ...CANVAS_CHANGE,
        });
      },

      redo: () => {
        const state = get();
        const next = state.future[0];
        if (!next) return;
        set({
          ...next,
          past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
          future: state.future.slice(1),
          editingEdgeId: null,
          ...CANVAS_CHANGE,
        });
      },

      setCode: (code) => set((state) => (state.code === code ? {} : { code, codeDirty: true })),
      setGeneratedCode: (code) => set({ code, codeDirty: false, codeError: null }),
      setCodeStatus: ({ error, warnings }) => set({ codeError: error, codeWarnings: warnings }),
      discardCodeChanges: () => set({ lastOrigin: 'canvas', codeDirty: false, codeError: null, codeWarnings: [] }),

      setEditingEdge: (id) => set({ editingEdgeId: id }),
      toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      setPanelOpen: (open) => set({ panelOpen: open }),
      setPanelTab: (tab) => set({ panelTab: tab, panelOpen: true }),
      setPanelWidth: (width) => set({ panelWidth: Math.round(Math.min(720, Math.max(300, width))) }),
      toggleSnapToGrid: () => set((state) => ({ snapToGrid: !state.snapToGrid })),
      notify: (kind, text) => {
        noticeCounter += 1;
        set({ notice: { id: noticeCounter, kind, text } });
      },
      dismissNotice: () => set({ notice: null }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => debouncedLocalStorage),
      partialize: (state) => ({
        document: toPlainDocument(state),
        theme: state.theme,
        panelOpen: state.panelOpen,
        panelTab: state.panelTab,
        panelWidth: state.panelWidth,
        snapToGrid: state.snapToGrid,
      }),
      merge: (persisted, current) => {
        if (typeof persisted !== 'object' || persisted === null) return current;
        const saved = persisted as Partial<PersistedState>;
        const next: FlowState = { ...current };
        const parsedDoc = documentSchema.safeParse(saved.document);
        if (parsedDoc.success) {
          const { doc } = fromPlainDocument(parsedDoc.data);
          next.nodes = doc.nodes;
          next.edges = doc.edges;
          next.direction = doc.direction;
        }
        if (saved.theme === 'light' || saved.theme === 'dark') next.theme = saved.theme;
        if (typeof saved.panelOpen === 'boolean') next.panelOpen = saved.panelOpen;
        if (saved.panelTab === 'code' || saved.panelTab === 'properties') next.panelTab = saved.panelTab;
        if (typeof saved.panelWidth === 'number' && Number.isFinite(saved.panelWidth)) {
          next.panelWidth = Math.min(720, Math.max(300, saved.panelWidth));
        }
        if (typeof saved.snapToGrid === 'boolean') next.snapToGrid = saved.snapToGrid;
        return next;
      },
    },
  ),
);

/** Documento actual (sin historial ni estado de interfaz). */
export function selectDocument(state: FlowState): FlowDocument {
  return { nodes: state.nodes, edges: state.edges, direction: state.direction };
}
