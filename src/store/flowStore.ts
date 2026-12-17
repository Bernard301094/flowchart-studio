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
  type ChangeOrigin,
  type CodeError,
  type Direction,
  type FlowDocument,
  type FlowEdge,
  type FlowEdgeData,
  type FlowNode,
  type GroupVariant,
  type Language,
  type NodeStyle,
  type Notice,
  type NoticeKind,
  type PanelTab,
  type ShapeId,
  type ThemeMode,
} from '@/types/flow';
import { nextEdgeId, nextGroupId, nextNodeId, randomId } from '@/lib/ids';
import { applyBoxes, computeLayout, layoutNodes, type LaidOutBox } from '@/lib/layout/dagre';
import { estimateNodeSize, getNodeSize, GROUP_MIN_SIZE } from '@/lib/layout/nodeSize';
import { absolutePosition, byId, descendantIds, fitGroupsToChildren, GROUP_PADDING, LANE_PADDING, orderByParent } from '@/lib/groups';
import { documentSchema, fromPlainDocument, toPlainDocument, type PlainDocument } from '@/lib/schema';
import { detectLanguage, translate, type Message, type MessageKey } from '@/lib/i18n';
import { SHAPES } from '@/lib/shapes/registry';
import { createSampleDocument } from './initialDocument';
import { debouncedLocalStorage } from './storage';

const HISTORY_LIMIT = 100;
const COALESCE_MS = 800;
export const STORAGE_KEY = 'flowchart-studio:v1';

interface Snapshot {
  nodes: FlowNode[];
  edges: FlowEdge[];
  direction: Direction;
}

export interface DiagramEntry {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  doc: PlainDocument;
}

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type NavDirection = 'up' | 'down' | 'left' | 'right';
export type ModalKind = 'commands' | 'templates' | 'ai' | 'share' | 'rename' | 'collab-name' | 'delete-diagram' | null;

export interface ContextMenuState {
  kind: 'node' | 'edge' | 'pane';
  id?: string;
  clientX: number;
  clientY: number;
  flowPosition: XYPosition;
}

export interface Peer {
  connectionId: number;
  name: string;
  color: string;
  cursor: XYPosition | null;
}

export type CollabStatus = 'idle' | 'connecting' | 'connected' | 'error';

export interface FlowState extends FlowDocument {
  past: Snapshot[];
  future: Snapshot[];
  lastOrigin: ChangeOrigin;

  library: Record<string, DiagramEntry>;
  activeDiagramId: string;

  /** Texto del editor Mermaid: proyección del documento salvo mientras el usuario lo edita. */
  code: string;
  codeDirty: boolean;
  codeError: CodeError | null;
  codeWarnings: Message[];

  editingNodeId: string | null;
  editingEdgeId: string | null;
  helperLines: { x?: number; y?: number } | null;
  contextMenu: ContextMenuState | null;
  modal: ModalKind;
  searchOpen: boolean;
  showPreview: boolean;

  theme: ThemeMode;
  language: Language;
  panelOpen: boolean;
  panelTab: PanelTab;
  panelWidth: number;
  snapToGrid: boolean;
  notice: Notice | null;

  userName: string;
  collabRoomId: string | null;
  collabStatus: CollabStatus;
  peers: Peer[];

  onNodesChange: (changes: NodeChange<FlowNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<FlowEdge>[]) => void;
  onConnect: (connection: Connection) => void;
  beginDrag: () => void;
  endDrag: () => void;
  addNode: (shape: ShapeId, position: XYPosition) => string;
  addChildNode: (fromId: string) => string | null;
  createGroup: (variant: GroupVariant, position: XYPosition) => string;
  groupSelection: (variant: GroupVariant) => string | null;
  ungroup: (groupId: string) => void;
  /** Cambia el grupo padre de nodos ya arrastrados, conservando su posición absoluta. */
  reparent: (nodeIds: readonly string[], parentId: string | null) => void;
  updateNodeLabel: (id: string, label: string) => void;
  setNodeShape: (ids: readonly string[], shape: ShapeId) => void;
  updateNodeStyle: (ids: readonly string[], patch: Partial<NodeStyle> | null) => void;
  setGroupVariant: (id: string, variant: GroupVariant) => void;
  /** Dirección propia del contenido del grupo; null = hereda la del diagrama. Recoloca el interior. */
  setGroupDirection: (id: string, direction: Direction | null) => void;
  updateEdgeData: (id: string, patch: Partial<FlowEdgeData>, coalesceKey?: string) => void;
  reconnectEdge: (id: string, end: 'source' | 'target', nodeId: string) => void;
  reverseEdge: (id: string) => void;
  deleteSelected: () => void;
  deleteElements: (nodeIds: readonly string[], edgeIds: readonly string[]) => void;
  clearSelection: () => void;
  selectEdge: (id: string) => void;
  selectNodes: (ids: readonly string[]) => void;
  selectAll: () => void;
  selectNeighbor: (direction: NavDirection) => void;
  copySelection: () => number;
  cutSelection: () => number;
  paste: (at?: XYPosition) => number;
  duplicateSelection: () => number;
  alignSelection: (mode: AlignMode) => void;
  distributeSelection: (axis: 'horizontal' | 'vertical') => void;
  setDirection: (direction: Direction) => void;
  autoLayout: () => void;
  replaceDocument: (doc: FlowDocument, origin: 'canvas' | 'code') => void;
  applyRemoteDocument: (doc: FlowDocument) => void;
  undo: () => void;
  redo: () => void;

  newDiagram: (name: string, doc: FlowDocument) => string;
  switchDiagram: (id: string) => void;
  renameDiagram: (id: string, name: string) => void;
  duplicateDiagram: (id: string) => string | null;
  deleteDiagram: (id: string) => void;

  setCode: (code: string) => void;
  setGeneratedCode: (code: string) => void;
  setCodeStatus: (status: { error: CodeError | null; warnings: Message[] }) => void;
  discardCodeChanges: () => void;

  setEditingNode: (id: string | null) => void;
  setEditingEdge: (id: string | null) => void;
  setHelperLines: (lines: { x?: number; y?: number } | null) => void;
  openContextMenu: (menu: ContextMenuState | null) => void;
  setModal: (modal: ModalKind) => void;
  setSearchOpen: (open: boolean) => void;
  togglePreview: () => void;
  toggleTheme: () => void;
  setLanguage: (language: Language) => void;
  setPanelOpen: (open: boolean) => void;
  setPanelTab: (tab: PanelTab) => void;
  setPanelWidth: (width: number) => void;
  toggleSnapToGrid: () => void;
  notify: (kind: NoticeKind, text: string) => void;
  dismissNotice: () => void;
  setUserName: (name: string) => void;
  setCollabRoom: (roomId: string | null) => void;
  setCollabStatus: (status: CollabStatus) => void;
  setPeers: (peers: Peer[]) => void;
}

interface PersistedState {
  library: Record<string, DiagramEntry>;
  activeDiagramId: string;
  theme: ThemeMode;
  language: Language;
  panelOpen: boolean;
  panelTab: PanelTab;
  panelWidth: number;
  snapToGrid: boolean;
  showPreview: boolean;
  userName: string;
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

let lastCoalesce: { key: string; at: number } | null = null;

/** Campos de historial antes de una mutación deshacible. Cambios repetidos con la misma clave se agrupan. */
function pushHistory(state: FlowState, coalesceKey?: string): Pick<FlowState, 'past' | 'future'> {
  const now = Date.now();
  if (coalesceKey && lastCoalesce && lastCoalesce.key === coalesceKey && now - lastCoalesce.at < COALESCE_MS) {
    lastCoalesce.at = now;
    return { past: state.past, future: [] };
  }
  lastCoalesce = coalesceKey ? { key: coalesceKey, at: now } : null;
  const past = [...state.past, snapshotOf(state)];
  return { past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past, future: [] };
}

/** Un cambio hecho en el lienzo: el código se regenera salvo que el editor tenga cambios sin aplicar. */
const CANVAS_CHANGE = { lastOrigin: 'canvas' as const };

const deselectNodes = (nodes: FlowNode[]) =>
  nodes.some((node) => node.selected) ? nodes.map((node) => (node.selected ? { ...node, selected: false } : node)) : nodes;
const deselectEdges = (edges: FlowEdge[]) =>
  edges.some((edge) => edge.selected) ? edges.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)) : edges;

function sizeOf(node: FlowNode) {
  return node.type === 'group'
    ? { width: node.width ?? GROUP_MIN_SIZE.width, height: node.height ?? GROUP_MIN_SIZE.height }
    : getNodeSize(node);
}

let noticeCounter = 0;
let dragOrigin: Snapshot | null = null;
let clipboard: { nodes: FlowNode[]; edges: FlowEdge[] } | null = null;
let pasteCount = 0;

const initialLanguage = detectLanguage();
const initialId = randomId();
const sample = createSampleDocument(initialLanguage);
const now = Date.now();

function t(language: Language, key: MessageKey): string {
  return translate(language, key);
}

export const useFlowStore = create<FlowState>()(
  persist<FlowState, [], [], PersistedState>(
    (set, get) => ({
      nodes: sample.nodes,
      edges: sample.edges,
      direction: sample.direction,
      past: [],
      future: [],
      lastOrigin: 'init',
      library: {
        [initialId]: { id: initialId, name: t(initialLanguage, 'diagrams.sampleName'), createdAt: now, updatedAt: now, doc: toPlainDocument(sample) },
      },
      activeDiagramId: initialId,
      code: '',
      codeDirty: false,
      codeError: null,
      codeWarnings: [],
      editingNodeId: null,
      editingEdgeId: null,
      helperLines: null,
      contextMenu: null,
      modal: null,
      searchOpen: false,
      showPreview: false,
      theme: prefersDark() ? 'dark' : 'light',
      language: initialLanguage,
      panelOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
      panelTab: 'code',
      panelWidth: 400,
      snapToGrid: true,
      notice: null,
      userName: '',
      collabRoomId: null,
      collabStatus: 'idle',
      peers: [],

      onNodesChange: (changes) => {
        const structural = changes.some(
          (change) =>
            change.type === 'position' ||
            change.type === 'remove' ||
            change.type === 'add' ||
            change.type === 'replace' ||
            (change.type === 'dimensions' && change.resizing),
        );
        set((state) => ({ nodes: applyNodeChanges(changes, state.nodes), ...(structural ? CANVAS_CHANGE : {}) }));
      },

      onEdgesChange: (changes) => {
        const structural = changes.some((change) => change.type !== 'select');
        set((state) => ({ edges: applyEdgeChanges(changes, state.edges), ...(structural ? CANVAS_CHANGE : {}) }));
      },

      onConnect: (connection) => {
        const { nodes } = get();
        const source = nodes.find((node) => node.id === connection.source);
        const target = nodes.find((node) => node.id === connection.target);
        if (!source || !target || source.id === target.id) return;
        set((state) => {
          const edge: FlowEdge = {
            id: nextEdgeId(state.edges, source.id, target.id),
            type: 'editable',
            source: source.id,
            target: target.id,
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
        set({ helperLines: null });
        if (!origin) return;
        const before = byId(origin.nodes);
        const changed = get().nodes.some((node) => {
          const previous = before.get(node.id);
          return (
            previous !== undefined &&
            (previous.position.x !== node.position.x ||
              previous.position.y !== node.position.y ||
              previous.width !== node.width ||
              previous.height !== node.height ||
              previous.parentId !== node.parentId)
          );
        });
        if (!changed) return;
        set((state) => {
          const past = [...state.past, origin];
          return { past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past, future: [] };
        });
      },

      addNode: (shape, position) => {
        const id = nextNodeId(get().nodes);
        const label = SHAPES[shape].label === 'below' && SHAPES[shape].fixed ? '' : t(get().language, `shape.${shape}` as MessageKey);
        set((state) => ({
          ...pushHistory(state),
          nodes: [...deselectNodes(state.nodes), { id, type: shape, position, data: { label }, selected: true }],
          edges: deselectEdges(state.edges),
          ...CANVAS_CHANGE,
        }));
        return id;
      },

      addChildNode: (fromId) => {
        const state = get();
        const source = state.nodes.find((node) => node.id === fromId);
        if (!source || source.type === 'group') return null;
        const lookup = byId(state.nodes);
        const sourceAbs = absolutePosition(source, lookup);
        const sourceSize = sizeOf(source);
        const label = t(state.language, 'shape.process');
        const childSize = estimateNodeSize('process', label);
        const gap = 72;
        const vertical = state.direction === 'TD' || state.direction === 'BT';
        const sign = state.direction === 'BT' || state.direction === 'RL' ? -1 : 1;
        const centerX = sourceAbs.x + sourceSize.width / 2;
        const centerY = sourceAbs.y + sourceSize.height / 2;
        let x = vertical ? centerX - childSize.width / 2 : sign > 0 ? sourceAbs.x + sourceSize.width + gap : sourceAbs.x - gap - childSize.width;
        let y = vertical ? (sign > 0 ? sourceAbs.y + sourceSize.height + gap : sourceAbs.y - gap - childSize.height) : centerY - childSize.height / 2;
        const overlaps = (px: number, py: number) =>
          state.nodes.some((node) => {
            if (node.type === 'group') return false;
            const abs = absolutePosition(node, lookup);
            const size = sizeOf(node);
            return px < abs.x + size.width && px + childSize.width > abs.x && py < abs.y + size.height && py + childSize.height > abs.y;
          });
        for (let attempt = 0; attempt < 12 && overlaps(x, y); attempt += 1) {
          if (vertical) x += childSize.width + 32;
          else y += childSize.height + 32;
        }
        const parent = source.parentId ? lookup.get(source.parentId) : undefined;
        const parentAbs = parent ? absolutePosition(parent, lookup) : { x: 0, y: 0 };
        const id = nextNodeId(state.nodes);
        const child: FlowNode = {
          id,
          type: 'process',
          position: { x: Math.round(x - parentAbs.x), y: Math.round(y - parentAbs.y) },
          ...(source.parentId ? { parentId: source.parentId } : {}),
          data: { label },
          selected: true,
        };
        const edge: FlowEdge = { id: nextEdgeId(state.edges, source.id, id), type: 'editable', source: source.id, target: id, data: { ...DEFAULT_EDGE_DATA } };
        set((current) => ({
          ...pushHistory(current),
          nodes: fitGroupsToChildren([...deselectNodes(current.nodes), child]),
          edges: [...deselectEdges(current.edges), edge],
          editingNodeId: id,
          ...CANVAS_CHANGE,
        }));
        return id;
      },

      createGroup: (variant, position) => {
        const id = nextGroupId(get().nodes);
        const label = t(get().language, variant === 'lane' ? 'group.defaultLane' : 'group.defaultGroup');
        const size = variant === 'lane' ? { width: 640, height: 200 } : { ...GROUP_MIN_SIZE, width: 320, height: 220 };
        set((state) => ({
          ...pushHistory(state),
          nodes: orderByParent([
            ...deselectNodes(state.nodes),
            { id, type: 'group', position, width: size.width, height: size.height, data: { label, variant }, selected: true },
          ]),
          edges: deselectEdges(state.edges),
          ...CANVAS_CHANGE,
        }));
        return id;
      },

      groupSelection: (variant) => {
        const state = get();
        const selected = state.nodes.filter((node) => node.selected);
        if (selected.length === 0) return null;
        const parentId = selected[0]?.parentId;
        const members = selected.filter((node) => node.parentId === parentId);
        const lookup = byId(state.nodes);
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const node of members) {
          const size = sizeOf(node);
          minX = Math.min(minX, node.position.x);
          minY = Math.min(minY, node.position.y);
          maxX = Math.max(maxX, node.position.x + size.width);
          maxY = Math.max(maxY, node.position.y + size.height);
        }
        const padding = variant === 'lane' ? LANE_PADDING : GROUP_PADDING;
        const id = nextGroupId(state.nodes);
        const origin = { x: Math.round(minX - padding.left), y: Math.round(minY - padding.top) };
        const memberIds = new Set(members.map((node) => node.id));
        const group: FlowNode = {
          id,
          type: 'group',
          position: origin,
          ...(parentId && lookup.get(parentId) ? { parentId } : {}),
          width: Math.round(maxX - minX + padding.left + padding.right),
          height: Math.round(maxY - minY + padding.top + padding.bottom),
          data: { label: t(state.language, variant === 'lane' ? 'group.defaultLane' : 'group.defaultGroup'), variant },
          selected: true,
        };
        set((current) => ({
          ...pushHistory(current),
          nodes: orderByParent([
            ...current.nodes.map((node) =>
              memberIds.has(node.id)
                ? { ...node, parentId: id, selected: false, position: { x: node.position.x - origin.x, y: node.position.y - origin.y } }
                : node.selected
                  ? { ...node, selected: false }
                  : node,
            ),
            group,
          ]),
          ...CANVAS_CHANGE,
        }));
        return id;
      },

      ungroup: (groupId) => {
        const state = get();
        const group = state.nodes.find((node) => node.id === groupId && node.type === 'group');
        if (!group) return;
        set((current) => ({
          ...pushHistory(current),
          nodes: orderByParent(
            current.nodes
              .filter((node) => node.id !== groupId)
              .map((node) =>
                node.parentId === groupId
                  ? {
                      ...node,
                      parentId: group.parentId,
                      position: { x: node.position.x + group.position.x, y: node.position.y + group.position.y },
                    }
                  : node,
              ),
          ),
          // Las conexiones al propio grupo desaparecen con él.
          edges: current.edges.filter((edge) => edge.source !== groupId && edge.target !== groupId),
          ...CANVAS_CHANGE,
        }));
      },

      reparent: (nodeIds, parentId) => {
        const state = get();
        const lookup = byId(state.nodes);
        const parent = parentId ? lookup.get(parentId) : undefined;
        if (parentId && (!parent || parent.type !== 'group')) return;
        const parentAbs = parent ? absolutePosition(parent, lookup) : { x: 0, y: 0 };
        const ids = new Set(nodeIds.filter((id) => {
          const node = lookup.get(id);
          if (!node || node.parentId === (parentId ?? undefined)) return false;
          // Un grupo no puede entrar en sí mismo ni en sus descendientes.
          return !(parentId && (id === parentId || descendantIds(id, state.nodes).has(parentId)));
        }));
        if (ids.size === 0) return;
        set((current) => ({
          nodes: fitGroupsToChildren(
            orderByParent(
              current.nodes.map((node) => {
                if (!ids.has(node.id)) return node;
                const abs = absolutePosition(node, lookup);
                const next: FlowNode = { ...node, position: { x: Math.round(abs.x - parentAbs.x), y: Math.round(abs.y - parentAbs.y) } };
                if (parentId) next.parentId = parentId;
                else delete next.parentId;
                return next;
              }),
            ),
          ),
          ...CANVAS_CHANGE,
        }));
      },

      updateNodeLabel: (id, label) => {
        const node = get().nodes.find((candidate) => candidate.id === id);
        if (!node || node.data.label === label) return;
        set((state) => ({
          ...pushHistory(state),
          nodes: state.nodes.map((candidate) => (candidate.id === id ? { ...candidate, data: { ...candidate.data, label } } : candidate)),
          ...CANVAS_CHANGE,
        }));
      },

      setNodeShape: (ids, shape) => {
        const targets = new Set(ids);
        if (!get().nodes.some((node) => targets.has(node.id) && node.type !== 'group' && node.type !== shape)) return;
        set((state) => ({
          ...pushHistory(state),
          nodes: state.nodes.map((node) => (targets.has(node.id) && node.type !== 'group' ? { ...node, type: shape } : node)),
          ...CANVAS_CHANGE,
        }));
      },

      updateNodeStyle: (ids, patch) => {
        const targets = new Set(ids);
        set((state) => ({
          ...pushHistory(state, patch ? `style:${[...targets].join(',')}:${Object.keys(patch).join(',')}` : undefined),
          nodes: state.nodes.map((node) => {
            if (!targets.has(node.id)) return node;
            if (!patch) {
              const data = { ...node.data };
              delete data.style;
              return { ...node, data };
            }
            const style: NodeStyle = { ...node.data.style, ...patch };
            for (const key of Object.keys(style) as (keyof NodeStyle)[]) if (style[key] === undefined || style[key] === '') delete style[key];
            const data: FlowNode['data'] = { ...node.data, style };
            if (Object.keys(style).length === 0) delete data.style;
            return { ...node, data };
          }),
          ...CANVAS_CHANGE,
        }));
      },

      setGroupVariant: (id, variant) => {
        const group = get().nodes.find((node) => node.id === id && node.type === 'group');
        if (!group || group.data.variant === variant) return;
        set((state) => ({
          ...pushHistory(state),
          nodes: fitGroupsToChildren(state.nodes.map((node) => (node.id === id ? { ...node, data: { ...node.data, variant } } : node))),
          ...CANVAS_CHANGE,
        }));
      },

      setGroupDirection: (id, direction) => {
        const state = get();
        const group = state.nodes.find((node) => node.id === id && node.type === 'group');
        if (!group || (group.data.direction ?? null) === direction) return;
        const nodes = state.nodes.map((node) => {
          if (node.id !== id) return node;
          const data = { ...node.data };
          if (direction) data.direction = direction;
          else delete data.direction;
          return { ...node, data };
        });
        // Recoloca solo el contenido del grupo, manteniendo el grupo donde está.
        const inside = descendantIds(id, nodes);
        const boxes = computeLayout(nodes, state.edges, state.direction);
        const groupBox = boxes.get(id);
        const lookup = byId(nodes);
        const anchor = absolutePosition(group, lookup);
        const shifted = new Map<string, LaidOutBox>();
        if (groupBox) {
          for (const childId of inside) {
            const box = boxes.get(childId);
            if (box) shifted.set(childId, { ...box, x: box.x - groupBox.x + anchor.x, y: box.y - groupBox.y + anchor.y });
          }
        }
        const insideIds = new Set(inside);
        const laidOut = applyBoxes(nodes, shifted, insideIds).map((node) =>
          node.id === id && groupBox ? { ...node, width: Math.round(groupBox.width), height: Math.round(groupBox.height) } : node,
        );
        set((current) => ({
          ...pushHistory(current),
          nodes: fitGroupsToChildren(laidOut),
          edges: current.edges.map((edge) =>
            edge.data?.waypoints && (insideIds.has(edge.source) || insideIds.has(edge.target))
              ? { ...edge, data: { ...edge.data, waypoints: undefined } }
              : edge,
          ),
          ...CANVAS_CHANGE,
        }));
      },

      updateEdgeData: (id, patch, coalesceKey) => {
        const edge = get().edges.find((candidate) => candidate.id === id);
        if (!edge) return;
        const current = { ...DEFAULT_EDGE_DATA, ...edge.data };
        const changed = (Object.keys(patch) as (keyof FlowEdgeData)[]).some(
          (key) => JSON.stringify(patch[key]) !== JSON.stringify(current[key]),
        );
        if (!changed) return;
        set((state) => ({
          ...pushHistory(state, coalesceKey),
          edges: state.edges.map((candidate) => {
            if (candidate.id !== id) return candidate;
            const data: FlowEdgeData = { ...current, ...patch };
            if (!data.color) delete data.color;
            if (!data.waypoints?.length) delete data.waypoints;
            return { ...candidate, data };
          }),
          ...CANVAS_CHANGE,
        }));
      },

      reconnectEdge: (id, end, nodeId) => {
        const state = get();
        const edge = state.edges.find((candidate) => candidate.id === id);
        const node = state.nodes.find((candidate) => candidate.id === nodeId);
        if (!edge || !node) return;
        const source = end === 'source' ? nodeId : edge.source;
        const target = end === 'target' ? nodeId : edge.target;
        if (source === target || (source === edge.source && target === edge.target)) return;
        set((current) => ({
          ...pushHistory(current),
          edges: current.edges.map((candidate) =>
            candidate.id === id
              ? {
                  ...candidate,
                  id: nextEdgeId(current.edges, source, target),
                  source,
                  target,
                  data: { ...DEFAULT_EDGE_DATA, ...candidate.data, waypoints: undefined },
                }
              : candidate,
          ),
          ...CANVAS_CHANGE,
        }));
      },

      reverseEdge: (id) => {
        const edge = get().edges.find((candidate) => candidate.id === id);
        if (!edge) return;
        set((state) => ({
          ...pushHistory(state),
          edges: state.edges.map((candidate) =>
            candidate.id === id
              ? {
                  ...candidate,
                  id: nextEdgeId(state.edges, edge.target, edge.source),
                  source: edge.target,
                  target: edge.source,
                  data: { ...DEFAULT_EDGE_DATA, ...candidate.data, waypoints: candidate.data?.waypoints ? [...candidate.data.waypoints].reverse() : undefined },
                }
              : candidate,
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
        const state = get();
        const removedNodes = new Set(nodeIds);
        for (const id of nodeIds) for (const child of descendantIds(id, state.nodes)) removedNodes.add(child);
        const removedEdges = new Set(edgeIds);
        set((current) => ({
          ...pushHistory(current),
          nodes: current.nodes.filter((node) => !removedNodes.has(node.id)),
          edges: current.edges.filter(
            (edge) => !removedEdges.has(edge.id) && !removedNodes.has(edge.source) && !removedNodes.has(edge.target),
          ),
          editingEdgeId: current.editingEdgeId && removedEdges.has(current.editingEdgeId) ? null : current.editingEdgeId,
          editingNodeId: current.editingNodeId && removedNodes.has(current.editingNodeId) ? null : current.editingNodeId,
          ...CANVAS_CHANGE,
        }));
      },

      clearSelection: () =>
        set((state) => ({ nodes: deselectNodes(state.nodes), edges: deselectEdges(state.edges), editingEdgeId: null })),

      selectEdge: (id) =>
        set((state) => ({
          nodes: deselectNodes(state.nodes),
          edges: state.edges.map((edge) => {
            const selected = edge.id === id;
            return edge.selected === selected ? edge : { ...edge, selected };
          }),
        })),

      selectNodes: (ids) => {
        const targets = new Set(ids);
        set((state) => ({
          nodes: state.nodes.map((node) => {
            const selected = targets.has(node.id);
            return node.selected === selected ? node : { ...node, selected };
          }),
          edges: deselectEdges(state.edges),
        }));
      },

      selectAll: () =>
        set((state) => ({
          nodes: state.nodes.map((node) => (node.selected ? node : { ...node, selected: true })),
          edges: state.edges.map((edge) => (edge.selected ? edge : { ...edge, selected: true })),
        })),

      selectNeighbor: (direction) => {
        const state = get();
        const lookup = byId(state.nodes);
        const shapes = state.nodes.filter((node) => node.type !== 'group');
        const current = shapes.find((node) => node.selected) ?? shapes[0];
        if (!current) return;
        if (!current.selected) {
          get().selectNodes([current.id]);
          return;
        }
        const centerOf = (node: FlowNode) => {
          const abs = absolutePosition(node, lookup);
          const size = sizeOf(node);
          return { x: abs.x + size.width / 2, y: abs.y + size.height / 2 };
        };
        const origin = centerOf(current);
        let best: { id: string; score: number } | null = null;
        for (const node of shapes) {
          if (node.id === current.id) continue;
          const center = centerOf(node);
          const dx = center.x - origin.x;
          const dy = center.y - origin.y;
          const primary = direction === 'right' ? dx : direction === 'left' ? -dx : direction === 'down' ? dy : -dy;
          const secondary = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
          if (primary <= 1) continue;
          const score = primary + secondary * 2;
          if (!best || score < best.score) best = { id: node.id, score };
        }
        if (best) get().selectNodes([best.id]);
      },

      copySelection: () => {
        const state = get();
        const lookup = byId(state.nodes);
        const selectedIds = new Set(state.nodes.filter((node) => node.selected).map((node) => node.id));
        for (const id of [...selectedIds]) for (const child of descendantIds(id, state.nodes)) selectedIds.add(child);
        if (selectedIds.size === 0) return 0;
        const nodes = state.nodes
          .filter((node) => selectedIds.has(node.id))
          .map((node) => {
            const copy: FlowNode = { ...node, selected: false, data: { ...node.data } };
            if (node.parentId && !selectedIds.has(node.parentId)) {
              copy.position = absolutePosition(node, lookup);
              delete copy.parentId;
            }
            return copy;
          });
        const edges = state.edges.filter((edge) => selectedIds.has(edge.source) && selectedIds.has(edge.target)).map((edge) => ({ ...edge, selected: false }));
        clipboard = { nodes, edges };
        pasteCount = 0;
        return nodes.length;
      },

      cutSelection: () => {
        const count = get().copySelection();
        if (count > 0) get().deleteSelected();
        return count;
      },

      paste: (at) => {
        if (!clipboard || clipboard.nodes.length === 0) return 0;
        const state = get();
        pasteCount += 1;
        const roots = clipboard.nodes.filter((node) => !node.parentId || !clipboard?.nodes.some((other) => other.id === node.parentId));
        const minX = Math.min(...roots.map((node) => node.position.x));
        const minY = Math.min(...roots.map((node) => node.position.y));
        const offset = at ? { x: at.x - minX, y: at.y - minY } : { x: 32 * pasteCount, y: 32 * pasteCount };
        const idMap = new Map<string, string>();
        const working: FlowNode[] = [...state.nodes];
        for (const node of clipboard.nodes) {
          const id = node.type === 'group' ? nextGroupId(working) : nextNodeId(working);
          idMap.set(node.id, id);
          working.push({ ...node, id });
        }
        const pastedNodes: FlowNode[] = clipboard.nodes.map((node) => {
          const isRoot = roots.includes(node);
          const pasted: FlowNode = {
            ...node,
            id: idMap.get(node.id) ?? node.id,
            selected: true,
            position: isRoot ? { x: Math.round(node.position.x + offset.x), y: Math.round(node.position.y + offset.y) } : node.position,
            data: { ...node.data },
          };
          if (node.parentId && idMap.has(node.parentId)) pasted.parentId = idMap.get(node.parentId);
          else delete pasted.parentId;
          return pasted;
        });
        const pastedEdges: FlowEdge[] = [];
        for (const edge of clipboard.edges) {
          const source = idMap.get(edge.source);
          const target = idMap.get(edge.target);
          if (!source || !target) continue;
          pastedEdges.push({
            ...edge,
            id: nextEdgeId([...state.edges, ...pastedEdges], source, target),
            source,
            target,
            selected: false,
            data: { ...DEFAULT_EDGE_DATA, ...edge.data, waypoints: edge.data?.waypoints?.map((p) => ({ x: p.x + offset.x, y: p.y + offset.y })) },
          });
        }
        set((current) => ({
          ...pushHistory(current),
          nodes: orderByParent([...deselectNodes(current.nodes), ...pastedNodes]),
          edges: [...deselectEdges(current.edges), ...pastedEdges],
          ...CANVAS_CHANGE,
        }));
        return pastedNodes.length;
      },

      duplicateSelection: () => {
        if (get().copySelection() === 0) return 0;
        return get().paste();
      },

      alignSelection: (mode) => {
        const state = get();
        const selected = state.nodes.filter((node) => node.selected);
        const parentId = selected[0]?.parentId;
        const members = selected.filter((node) => node.parentId === parentId);
        if (members.length < 2) return;
        const boxes = members.map((node) => ({ node, ...node.position, ...sizeOf(node) }));
        const left = Math.min(...boxes.map((b) => b.x));
        const right = Math.max(...boxes.map((b) => b.x + b.width));
        const top = Math.min(...boxes.map((b) => b.y));
        const bottom = Math.max(...boxes.map((b) => b.y + b.height));
        const positions = new Map<string, XYPosition>();
        for (const box of boxes) {
          let { x, y } = box;
          if (mode === 'left') x = left;
          if (mode === 'right') x = right - box.width;
          if (mode === 'center') x = (left + right) / 2 - box.width / 2;
          if (mode === 'top') y = top;
          if (mode === 'bottom') y = bottom - box.height;
          if (mode === 'middle') y = (top + bottom) / 2 - box.height / 2;
          positions.set(box.node.id, { x: Math.round(x), y: Math.round(y) });
        }
        set((current) => ({
          ...pushHistory(current),
          nodes: fitGroupsToChildren(current.nodes.map((node) => (positions.has(node.id) ? { ...node, position: positions.get(node.id) as XYPosition } : node))),
          ...CANVAS_CHANGE,
        }));
      },

      distributeSelection: (axis) => {
        const state = get();
        const selected = state.nodes.filter((node) => node.selected);
        const parentId = selected[0]?.parentId;
        const members = selected.filter((node) => node.parentId === parentId);
        if (members.length < 3) return;
        const horizontal = axis === 'horizontal';
        const boxes = members
          .map((node) => ({ node, ...node.position, ...sizeOf(node) }))
          .sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y));
        const first = boxes[0];
        const last = boxes[boxes.length - 1];
        if (!first || !last) return;
        const span = horizontal ? last.x + last.width - first.x : last.y + last.height - first.y;
        const occupied = boxes.reduce((sum, box) => sum + (horizontal ? box.width : box.height), 0);
        const gap = (span - occupied) / (boxes.length - 1);
        const positions = new Map<string, XYPosition>();
        let cursor = horizontal ? first.x : first.y;
        for (const box of boxes) {
          positions.set(box.node.id, horizontal ? { x: Math.round(cursor), y: box.y } : { x: box.x, y: Math.round(cursor) });
          cursor += (horizontal ? box.width : box.height) + gap;
        }
        set((current) => ({
          ...pushHistory(current),
          nodes: current.nodes.map((node) => (positions.has(node.id) ? { ...node, position: positions.get(node.id) as XYPosition } : node)),
          ...CANVAS_CHANGE,
        }));
      },

      setDirection: (direction) => {
        if (get().direction === direction) return;
        set((state) => ({ ...pushHistory(state), direction, ...CANVAS_CHANGE }));
      },

      autoLayout: () => {
        const { nodes, edges, direction } = get();
        if (nodes.length === 0) return;
        set((state) => ({
          ...pushHistory(state),
          nodes: orderByParent(layoutNodes(nodes, edges, direction)),
          edges: state.edges.map((edge) => (edge.data?.waypoints ? { ...edge, data: { ...edge.data, waypoints: undefined } } : edge)),
          ...CANVAS_CHANGE,
        }));
      },

      replaceDocument: (doc, origin) =>
        set((state) => ({
          ...pushHistory(state),
          nodes: orderByParent(doc.nodes),
          edges: doc.edges,
          direction: doc.direction,
          editingEdgeId: null,
          editingNodeId: null,
          lastOrigin: origin,
          codeDirty: false,
          codeError: null,
        })),

      applyRemoteDocument: (doc) =>
        set((state) => {
          const localNodes = byId(state.nodes);
          const localEdges = new Map(state.edges.map((edge) => [edge.id, edge]));
          return {
            nodes: orderByParent(
              doc.nodes.map((node) => {
                const local = localNodes.get(node.id);
                return local ? { ...node, selected: local.selected, measured: local.measured, dragging: local.dragging } : node;
              }),
            ),
            edges: doc.edges.map((edge) => {
              const local = localEdges.get(edge.id);
              return local ? { ...edge, selected: local.selected } : edge;
            }),
            direction: doc.direction,
            lastOrigin: 'remote',
          };
        }),

      undo: () => {
        const state = get();
        const previous = state.past.at(-1);
        if (!previous) return;
        lastCoalesce = null;
        set({
          ...previous,
          past: state.past.slice(0, -1),
          future: [snapshotOf(state), ...state.future].slice(0, HISTORY_LIMIT),
          editingEdgeId: null,
          editingNodeId: null,
          ...CANVAS_CHANGE,
        });
      },

      redo: () => {
        const state = get();
        const next = state.future[0];
        if (!next) return;
        lastCoalesce = null;
        set({
          ...next,
          past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
          future: state.future.slice(1),
          editingEdgeId: null,
          editingNodeId: null,
          ...CANVAS_CHANGE,
        });
      },

      newDiagram: (name, doc) => {
        const id = randomId();
        const timestamp = Date.now();
        set((state) => ({
          library: {
            ...state.library,
            [state.activeDiagramId]: { ...(state.library[state.activeDiagramId] as DiagramEntry), doc: toPlainDocument(state), updatedAt: timestamp },
            [id]: { id, name, createdAt: timestamp, updatedAt: timestamp, doc: toPlainDocument(doc) },
          },
          activeDiagramId: id,
          nodes: orderByParent(doc.nodes),
          edges: doc.edges,
          direction: doc.direction,
          past: [],
          future: [],
          editingEdgeId: null,
          editingNodeId: null,
          lastOrigin: 'canvas',
          codeDirty: false,
          codeError: null,
          codeWarnings: [],
        }));
        return id;
      },

      switchDiagram: (id) => {
        const state = get();
        const target = state.library[id];
        if (!target || id === state.activeDiagramId) return;
        const parsed = documentSchema.safeParse(target.doc);
        const doc = parsed.success ? fromPlainDocument(parsed.data).doc : { nodes: [], edges: [], direction: 'TD' as const };
        set((current) => ({
          library: {
            ...current.library,
            [current.activeDiagramId]: { ...(current.library[current.activeDiagramId] as DiagramEntry), doc: toPlainDocument(current) },
          },
          activeDiagramId: id,
          nodes: doc.nodes,
          edges: doc.edges,
          direction: doc.direction,
          past: [],
          future: [],
          editingEdgeId: null,
          editingNodeId: null,
          lastOrigin: 'canvas',
          codeDirty: false,
          codeError: null,
          codeWarnings: [],
        }));
      },

      renameDiagram: (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set((state) => {
          const entry = state.library[id];
          if (!entry) return {};
          return { library: { ...state.library, [id]: { ...entry, name: trimmed, updatedAt: Date.now() } } };
        });
      },

      duplicateDiagram: (id) => {
        const state = get();
        const entry = state.library[id];
        if (!entry) return null;
        const source = id === state.activeDiagramId ? toPlainDocument(state) : entry.doc;
        const parsed = documentSchema.safeParse(source);
        if (!parsed.success) return null;
        return get().newDiagram(`${entry.name} (${t(state.language, 'diagrams.copySuffix')})`, fromPlainDocument(parsed.data).doc);
      },

      deleteDiagram: (id) => {
        const state = get();
        if (!state.library[id]) return;
        const remaining = Object.values(state.library).filter((entry) => entry.id !== id);
        if (remaining.length === 0) {
          const empty = { nodes: [], edges: [], direction: 'TD' as const };
          get().newDiagram(t(state.language, 'diagrams.untitled'), empty);
          set((current) => {
            const library = { ...current.library };
            delete library[id];
            return { library };
          });
          return;
        }
        if (id === state.activeDiagramId) {
          const next = [...remaining].sort((a, b) => b.updatedAt - a.updatedAt)[0] as DiagramEntry;
          get().switchDiagram(next.id);
        }
        set((current) => {
          const library = { ...current.library };
          delete library[id];
          return { library };
        });
      },

      setCode: (code) => set((state) => (state.code === code ? {} : { code, codeDirty: true })),
      setGeneratedCode: (code) => set({ code, codeDirty: false, codeError: null }),
      setCodeStatus: ({ error, warnings }) => set({ codeError: error, codeWarnings: warnings }),
      discardCodeChanges: () => set({ lastOrigin: 'canvas', codeDirty: false, codeError: null, codeWarnings: [] }),

      setEditingNode: (id) => set({ editingNodeId: id }),
      setEditingEdge: (id) => set({ editingEdgeId: id }),
      setHelperLines: (lines) => set({ helperLines: lines }),
      openContextMenu: (menu) => set({ contextMenu: menu }),
      setModal: (modal) => set({ modal, contextMenu: null }),
      setSearchOpen: (open) => set({ searchOpen: open }),
      togglePreview: () => set((state) => ({ showPreview: !state.showPreview })),
      toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      setLanguage: (language) => set({ language }),
      setPanelOpen: (open) => set({ panelOpen: open }),
      setPanelTab: (tab) => set({ panelTab: tab, panelOpen: true }),
      setPanelWidth: (width) => set({ panelWidth: Math.round(Math.min(720, Math.max(300, width))) }),
      toggleSnapToGrid: () => set((state) => ({ snapToGrid: !state.snapToGrid })),
      notify: (kind, text) => {
        noticeCounter += 1;
        set({ notice: { id: noticeCounter, kind, text } });
      },
      dismissNotice: () => set({ notice: null }),
      setUserName: (name) => set({ userName: name.trim().slice(0, 40) }),
      setCollabRoom: (roomId) => set({ collabRoomId: roomId, ...(roomId ? {} : { collabStatus: 'idle' as const, peers: [] }) }),
      setCollabStatus: (status) => set({ collabStatus: status }),
      setPeers: (peers) => set({ peers }),
    }),
    {
      name: STORAGE_KEY,
      version: 2,
      storage: createJSONStorage(() => debouncedLocalStorage),
      partialize: (state) => {
        const active = state.library[state.activeDiagramId];
        return {
          library: active
            ? { ...state.library, [state.activeDiagramId]: { ...active, doc: toPlainDocument(state) } }
            : state.library,
          activeDiagramId: state.activeDiagramId,
          theme: state.theme,
          language: state.language,
          panelOpen: state.panelOpen,
          panelTab: state.panelTab,
          panelWidth: state.panelWidth,
          snapToGrid: state.snapToGrid,
          showPreview: state.showPreview,
          userName: state.userName,
        };
      },
      migrate: (persisted, version) => {
        // v1 guardaba un único documento: se convierte en la primera entrada de la biblioteca.
        if (version < 2 && typeof persisted === 'object' && persisted !== null && 'document' in persisted) {
          const old = persisted as { document?: unknown } & Record<string, unknown>;
          const id = randomId();
          const timestamp = Date.now();
          const parsed = documentSchema.safeParse(old.document);
          const { document: _unused, ...rest } = old;
          void _unused;
          return {
            ...rest,
            library: parsed.success
              ? { [id]: { id, name: t(initialLanguage, 'diagrams.untitled'), createdAt: timestamp, updatedAt: timestamp, doc: parsed.data } }
              : {},
            activeDiagramId: id,
          } as unknown as PersistedState;
        }
        return persisted as PersistedState;
      },
      merge: (persisted, current) => {
        if (typeof persisted !== 'object' || persisted === null) return current;
        const saved = persisted as Partial<PersistedState>;
        const next: FlowState = { ...current };
        const library: Record<string, DiagramEntry> = {};
        for (const [id, entry] of Object.entries(saved.library ?? {})) {
          const parsed = documentSchema.safeParse(entry?.doc);
          if (parsed.success && typeof entry.name === 'string') {
            library[id] = {
              id,
              name: entry.name,
              createdAt: Number(entry.createdAt) || Date.now(),
              updatedAt: Number(entry.updatedAt) || Date.now(),
              doc: parsed.data,
            };
          }
        }
        const activeId = saved.activeDiagramId && library[saved.activeDiagramId] ? saved.activeDiagramId : Object.keys(library)[0];
        if (activeId && library[activeId]) {
          const { doc } = fromPlainDocument(library[activeId].doc);
          next.library = library;
          next.activeDiagramId = activeId;
          next.nodes = doc.nodes;
          next.edges = doc.edges;
          next.direction = doc.direction;
        }
        if (saved.theme === 'light' || saved.theme === 'dark') next.theme = saved.theme;
        if (saved.language === 'es' || saved.language === 'pt' || saved.language === 'en') next.language = saved.language;
        if (typeof saved.panelOpen === 'boolean') next.panelOpen = saved.panelOpen;
        if (saved.panelTab === 'code' || saved.panelTab === 'properties') next.panelTab = saved.panelTab;
        if (typeof saved.panelWidth === 'number' && Number.isFinite(saved.panelWidth)) next.panelWidth = Math.min(720, Math.max(300, saved.panelWidth));
        if (typeof saved.snapToGrid === 'boolean') next.snapToGrid = saved.snapToGrid;
        if (typeof saved.showPreview === 'boolean') next.showPreview = saved.showPreview;
        if (typeof saved.userName === 'string') next.userName = saved.userName.slice(0, 40);
        return next;
      },
    },
  ),
);

/** Documento actual (sin historial ni estado de interfaz). */
export function selectDocument(state: FlowState): FlowDocument {
  return { nodes: state.nodes, edges: state.edges, direction: state.direction };
}

export function activeDiagramName(state: FlowState): string {
  return state.library[state.activeDiagramId]?.name ?? '';
}
