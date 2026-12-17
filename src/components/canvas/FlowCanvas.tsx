import { useCallback, useMemo, type DragEvent } from 'react';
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
  type IsValidConnection,
} from '@xyflow/react';
import { Grid3x3 } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { DEFAULT_EDGE_DATA, FLOW_SHAPES, type FlowEdge, type FlowNode, type FlowShape } from '@/types/flow';
import { DND_MIME, GRID_SIZE, useNodePlacement } from '@/hooks/useNodePlacement';
import { nodeTypes } from './nodes/ShapeNode';
import { edgeTypes } from './edges/EditableEdge';

/** Colores literales de las flechas (React Flow usa el color en el id del <marker>). Coinciden con las variables CSS. */
const MARKER_COLORS = {
  light: { edge: '#64748b', selected: '#2563eb' },
  dark: { edge: '#94a3b8', selected: '#60a5fa' },
} as const;

const MINIMAP_COLORS: Record<FlowShape, string> = {
  terminal: '#22c55e',
  process: '#3b82f6',
  decision: '#f59e0b',
  io: '#a855f7',
};

const isValidConnection: IsValidConnection<FlowEdge> = (connection) => connection.source !== connection.target;

export function FlowCanvas() {
  const nodes = useFlowStore((state) => state.nodes);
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
  const { placeAtScreenPoint } = useNodePlacement();

  // La flecha se calcula al renderizar a partir de data.arrow y el tema: no se guarda en el documento.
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
          color: edge.selected ? colors.selected : colors.edge,
          width: size,
          height: size,
        },
      };
    });
  }, [edges, theme]);

  const handleDragOver = useCallback((event: DragEvent) => {
    if (!event.dataTransfer.types.includes(DND_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDrop = useCallback(
    (event: DragEvent) => {
      const shape = event.dataTransfer.getData(DND_MIME) as FlowShape;
      if (!FLOW_SHAPES.includes(shape)) return;
      event.preventDefault();
      placeAtScreenPoint(shape, event.clientX, event.clientY);
    },
    [placeAtScreenPoint],
  );

  return (
    <ReactFlow<FlowNode, FlowEdge>
      nodes={nodes}
      edges={renderedEdges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      onNodeDragStart={beginDrag}
      onNodeDragStop={endDrag}
      onSelectionDragStart={beginDrag}
      onSelectionDragStop={endDrag}
      onEdgeDoubleClick={(_, edge) => setEditingEdge(edge.id)}
      onPaneClick={() => setEditingEdge(null)}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      isValidConnection={isValidConnection}
      connectionMode={ConnectionMode.Loose}
      connectionLineType={ConnectionLineType.SmoothStep}
      connectionRadius={28}
      snapToGrid={snapToGrid}
      snapGrid={[GRID_SIZE, GRID_SIZE]}
      deleteKeyCode={null}
      zoomOnDoubleClick={false}
      colorMode={theme}
      minZoom={0.2}
      maxZoom={2.5}
      fitView
      fitViewOptions={{ padding: 0.2, maxZoom: 1.25 }}
      className="fs-canvas"
    >
      <Background variant={BackgroundVariant.Dots} gap={GRID_SIZE} size={1.3} />
      <Controls showInteractive={false} position="bottom-left" aria-label="Controles del lienzo">
        <ControlButton
          onClick={toggleSnapToGrid}
          title={snapToGrid ? 'Desactivar ajuste a la cuadrícula' : 'Activar ajuste a la cuadrícula'}
          aria-label="Ajuste a la cuadrícula"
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
        nodeColor={(node) => MINIMAP_COLORS[node.type ?? 'process']}
        nodeBorderRadius={6}
        ariaLabel="Minimapa"
      />
    </ReactFlow>
  );
}
