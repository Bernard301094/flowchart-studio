import { useCallback, useMemo, useRef, type DragEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  ConnectionMode,
  ControlButton,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type IsValidConnection,
  type NodeChange,
} from '@xyflow/react';
import { Grid3x3 } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { DEFAULT_EDGE_DATA, type FlowEdge, type FlowNode } from '@/types/flow';
import { getShape } from '@/lib/shapes/registry';
import { computeHelperLines } from '@/lib/helperLines';
import { absolutePosition, byId, descendantIds } from '@/lib/groups';
import { getNodeSize } from '@/lib/layout/nodeSize';
import { DND_MIME, GRID_SIZE, isPaletteItem, useNodePlacement } from '@/hooks/useNodePlacement';
import { updateCollabCursor } from '@/hooks/useCollaboration';
import { useT } from '@/hooks/useT';
import { useTouchDragNodes, useTouchTip } from '@/hooks/useTouchDrag';
import { nodeTypes } from './nodes/ShapeNode';
import { edgeTypes } from './edges/EditableEdge';
import { HelperLines, RemoteCursors } from './CanvasOverlays';
import { SelectionToolbar } from './SelectionToolbar';
import { SearchBar } from './SearchBar';

/** Colores literales de las flechas (React Flow usa el color en el id del <marker>). Coinciden con las variables CSS. */
const MARKER_COLORS = {
  light: { edge: '#64748b', selected: '#2563eb' },
  dark: { edge: '#94a3b8', selected: '#60a5fa' },
} as const;

const TONE_COLORS: Record<string, string> = {
  green: '#22c55e',
  blue: '#3b82f6',
  amber: '#f59e0b',
  purple: '#a855f7',
  teal: '#14b8a6',
  rose: '#f43f5e',
  slate: '#64748b',
  none: '#94a3b8',
};

const LARGE_DIAGRAM = 150;

const isValidConnection: IsValidConnection<FlowEdge> = (connection) => connection.source !== connection.target;

export function FlowCanvas() {
  const nodes = useFlowStore((state) => state.nodes);
  const displayNodes = useTouchDragNodes(nodes);
  useTouchTip();
  const edges = useFlowStore((state) => state.edges);
  const theme = useFlowStore((state) => state.theme);
  const snapToGrid = useFlowStore((state) => state.snapToGrid);
  const onNodesChange = useFlowStore((state) => state.onNodesChange);
  const onEdgesChange = useFlowStore((state) => state.onEdgesChange);
  const onConnect = useFlowStore((state) => state.onConnect);
  const beginDrag = useFlowStore((state) => state.beginDrag);
  const endDrag = useFlowStore((state) => state.endDrag);
  const setEditingEdge = useFlowStore((state) => state.setEditingEdge);
  const toggleSnapToGrid = useFlowStore((state) => state.toggleSnapToGrid);
  const openContextMenu = useFlowStore((state) => state.openContextMenu);
  const setHelperLines = useFlowStore((state) => state.setHelperLines);
  const reparent = useFlowStore((state) => state.reparent);
  const { placeAtScreenPoint } = useNodePlacement();
  const { screenToFlowPosition, getInternalNode } = useReactFlow<FlowNode, FlowEdge>();
  const t = useT();
  const lastCursorSent = useRef(0);

  // La flecha se calcula al renderizar a partir de data.arrow, el color y el tema: no se guarda en el documento.
  const renderedEdges = useMemo<FlowEdge[]>(() => {
    const colors = MARKER_COLORS[theme];
    return edges.map((edge) => {
      const data = { ...DEFAULT_EDGE_DATA, ...edge.data };
      if (!data.arrow) return edge.markerEnd ? { ...edge, markerEnd: undefined } : edge;
      const size = data.stroke === 'thick' ? 6 : 12;
      return {
        ...edge,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: edge.selected ? colors.selected : (data.color ?? colors.edge),
          width: size,
          height: size,
        },
      };
    });
  }, [edges, theme]);

  /** Intercepta el arrastre de un nodo para aplicar guías magnéticas con sus hermanos. */
  const handleNodesChange = useCallback(
    (changes: NodeChange<FlowNode>[]) => {
      const state = useFlowStore.getState();
      const single = changes.length === 1 ? changes[0] : undefined;
      if (single?.type === 'position' && single.dragging && single.position) {
        const lookup = byId(state.nodes);
        const node = lookup.get(single.id);
        if (node) {
          const size = node.type === 'group' ? { width: node.width ?? 0, height: node.height ?? 0 } : getNodeSize(node);
          const siblings = state.nodes
            .filter((other) => other.id !== node.id && other.parentId === node.parentId)
            .map((other) => ({
              ...other.position,
              ...(other.type === 'group' ? { width: other.width ?? 0, height: other.height ?? 0 } : getNodeSize(other)),
            }));
          const result = computeHelperLines(single.position, size, siblings);
          if (result.x !== undefined) single.position = { ...single.position, x: result.x };
          if (result.y !== undefined) single.position = { ...single.position, y: result.y };
          const parent = node.parentId ? lookup.get(node.parentId) : undefined;
          const offset = parent ? absolutePosition(parent, lookup) : { x: 0, y: 0 };
          const lines = {
            ...(result.lineX !== undefined ? { x: result.lineX + offset.x } : {}),
            ...(result.lineY !== undefined ? { y: result.lineY + offset.y } : {}),
          };
          setHelperLines(lines.x !== undefined || lines.y !== undefined ? lines : null);
        }
      } else if (state.helperLines && changes.some((change) => change.type === 'position' && !change.dragging)) {
        setHelperLines(null);
      }
      onNodesChange(changes);
    },
    [onNodesChange, setHelperLines],
  );

  /** Al soltar nodos arrastrados, entran en el grupo bajo su centro (o salen de él). */
  const handleDragStop = useCallback(
    (_event: unknown, _node: FlowNode, dragged: FlowNode[]) => {
      const state = useFlowStore.getState();
      const draggedIds = new Set(dragged.map((node) => node.id));
      const groups = state.nodes.filter((node) => node.type === 'group' && !draggedIds.has(node.id));
      const moves = new Map<string | null, string[]>();
      for (const node of dragged) {
        if (node.parentId && draggedIds.has(node.parentId)) continue;
        const internal = getInternalNode(node.id);
        if (!internal) continue;
        const center = {
          x: internal.internals.positionAbsolute.x + (internal.measured.width ?? 0) / 2,
          y: internal.internals.positionAbsolute.y + (internal.measured.height ?? 0) / 2,
        };
        const blocked = node.type === 'group' ? descendantIds(node.id, state.nodes) : new Set<string>();
        let target: { id: string; area: number } | null = null;
        for (const group of groups) {
          if (blocked.has(group.id)) continue;
          const groupInternal = getInternalNode(group.id);
          if (!groupInternal) continue;
          const { x, y } = groupInternal.internals.positionAbsolute;
          const width = groupInternal.measured.width ?? group.width ?? 0;
          const height = groupInternal.measured.height ?? group.height ?? 0;
          if (center.x >= x && center.x <= x + width && center.y >= y && center.y <= y + height) {
            const area = width * height;
            if (!target || area < target.area) target = { id: group.id, area };
          }
        }
        const desired = target?.id ?? null;
        if ((node.parentId ?? null) !== desired) {
          const list = moves.get(desired) ?? [];
          list.push(node.id);
          moves.set(desired, list);
        }
      }
      for (const [parentId, ids] of moves) reparent(ids, parentId);
      endDrag();
    },
    [endDrag, getInternalNode, reparent],
  );

  const handleDragOver = useCallback((event: DragEvent) => {
    if (!event.dataTransfer.types.includes(DND_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDrop = useCallback(
    (event: DragEvent) => {
      const item = event.dataTransfer.getData(DND_MIME);
      if (!isPaletteItem(item)) return;
      event.preventDefault();
      placeAtScreenPoint(item, event.clientX, event.clientY);
    },
    [placeAtScreenPoint],
  );

  const showMenu = useCallback(
    (event: ReactMouseEvent | MouseEvent, kind: 'node' | 'edge' | 'pane', id?: string) => {
      event.preventDefault();
      const state = useFlowStore.getState();
      // Clic derecho sobre un elemento no seleccionado: la acción se aplica solo a él.
      if (kind === 'node' && id && !state.nodes.find((node) => node.id === id)?.selected) state.selectNodes([id]);
      if (kind === 'edge' && id) state.selectEdge(id);
      openContextMenu({ kind, id, clientX: event.clientX, clientY: event.clientY, flowPosition: screenToFlowPosition({ x: event.clientX, y: event.clientY }) });
    },
    [openContextMenu, screenToFlowPosition],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent) => {
      if (useFlowStore.getState().collabStatus !== 'connected') return;
      const now = performance.now();
      if (now - lastCursorSent.current < 40) return;
      lastCursorSent.current = now;
      updateCollabCursor(screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    },
    [screenToFlowPosition],
  );

  return (
    <div className="relative h-full w-full" onPointerMove={handlePointerMove} onPointerLeave={() => updateCollabCursor(null)}>
      <ReactFlow<FlowNode, FlowEdge>
        nodes={displayNodes}
        edges={renderedEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStart={beginDrag}
        onNodeDragStop={handleDragStop}
        onSelectionDragStart={beginDrag}
        onSelectionDragStop={(event, dragged) => handleDragStop(event, dragged[0] as FlowNode, dragged)}
        onEdgeDoubleClick={(_, edge) => setEditingEdge(edge.id)}
        onPaneClick={() => {
          setEditingEdge(null);
          openContextMenu(null);
        }}
        onNodeContextMenu={(event, node) => showMenu(event, 'node', node.id)}
        onEdgeContextMenu={(event, edge) => showMenu(event, 'edge', edge.id)}
        onPaneContextMenu={(event) => showMenu(event, 'pane')}
        onSelectionContextMenu={(event) => showMenu(event, 'node')}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        isValidConnection={isValidConnection}
        connectionMode={ConnectionMode.Loose}
        connectionLineType={ConnectionLineType.SmoothStep}
        connectionRadius={28}
        snapToGrid={snapToGrid}
        snapGrid={[GRID_SIZE, GRID_SIZE]}
        deleteKeyCode={null}
        selectionKeyCode="Shift"
        multiSelectionKeyCode={['Meta', 'Control']}
        zoomOnDoubleClick={false}
        onlyRenderVisibleElements={nodes.length > LARGE_DIAGRAM}
        colorMode={theme}
        minZoom={0.1}
        maxZoom={2.5}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1.25 }}
        className="fs-canvas"
        aria-label={t('canvas.label')}
      >
        <Background variant={BackgroundVariant.Dots} gap={GRID_SIZE} size={1.3} />
        <HelperLines />
        <RemoteCursors />
        <Controls showInteractive={false} position="bottom-left" aria-label={t('canvas.controls')}>
          <ControlButton
            onClick={toggleSnapToGrid}
            title={snapToGrid ? t('canvas.snapOff') : t('canvas.snapOn')}
            aria-label={t('canvas.snap')}
            aria-pressed={snapToGrid}
            className={snapToGrid ? 'fs-control-active' : undefined}
          >
            <Grid3x3 />
          </ControlButton>
        </Controls>
        <MiniMap<FlowNode>
          pannable
          zoomable
          position="bottom-right"
          className="hidden md:block"
          nodeColor={(node) => (node.type === 'group' ? 'transparent' : node.data.style?.fill ?? TONE_COLORS[getShape(node.type).tone] ?? '#94a3b8')}
          nodeStrokeColor={(node) => (node.type === 'group' ? '#94a3b8' : 'transparent')}
          nodeBorderRadius={6}
          ariaLabel={t('canvas.minimap')}
        />
      </ReactFlow>
      <SelectionToolbar />
      <SearchBar />
    </div>
  );
}
