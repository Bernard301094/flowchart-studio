import { memo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  useInternalNode,
  useReactFlow,
  useStore as useReactFlowStore,
  type EdgeProps,
  type XYPosition,
} from '@xyflow/react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { DEFAULT_EDGE_DATA, type FlowEdge, type FlowNode } from '@/types/flow';
import { buildEdgePath, buildWaypointRoute, getEdgeEndpoints } from '@/lib/geometry';
import { useFlowStore } from '@/store/flowStore';
import { useT } from '@/hooks/useT';
import { EditableText } from '@/components/ui/EditableText';
import { GRID_SIZE } from '@/hooks/useNodePlacement';

const PARALLEL_OFFSET = 12;

/** Arrastre con puntero a nivel de ventana (robusto aunque el asa se vuelva a pintar). */
function startPointerDrag(event: ReactPointerEvent, onMove: (clientX: number, clientY: number) => void, onEnd: (clientX: number, clientY: number) => void) {
  event.preventDefault();
  event.stopPropagation();
  const move = (moveEvent: PointerEvent) => onMove(moveEvent.clientX, moveEvent.clientY);
  const up = (upEvent: PointerEvent) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    onEnd(upEvent.clientX, upEvent.clientY);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

const handleStyle = (point: XYPosition) => ({
  transform: `translate(-50%, -50%) translate(${point.x}px, ${point.y}px)`,
  pointerEvents: 'all' as const,
});

/**
 * Conexión "flotante": se ancla al lado más cercano de cada nodo. Seleccionada, muestra asas para
 * reconectar sus extremos, mover/añadir puntos intermedios y una barra de acciones rápida.
 */
export const EditableEdge = memo(function EditableEdge({ id, source, target, data, selected, markerEnd }: EdgeProps<FlowEdge>) {
  const sourceNode = useInternalNode<FlowNode>(source);
  const targetNode = useInternalNode<FlowNode>(target);
  const hasReverse = useReactFlowStore((state) => state.edges.some((edge) => edge.source === target && edge.target === source));
  const editing = useFlowStore((state) => state.editingEdgeId === id);
  const direction = useFlowStore((state) => state.direction);
  const setEditingEdge = useFlowStore((state) => state.setEditingEdge);
  const updateEdgeData = useFlowStore((state) => state.updateEdgeData);
  const deleteElements = useFlowStore((state) => state.deleteElements);
  const selectEdge = useFlowStore((state) => state.selectEdge);
  const reconnectEdge = useFlowStore((state) => state.reconnectEdge);
  const { screenToFlowPosition } = useReactFlow();
  const t = useT();
  const [dragEnd, setDragEnd] = useState<{ end: 'source' | 'target'; point: XYPosition } | null>(null);

  if (!sourceNode || !targetNode) return null;

  const edgeData = { ...DEFAULT_EDGE_DATA, ...data };
  const waypoints = edgeData.waypoints ?? [];
  let path: string;
  let labelX: number;
  let labelY: number;
  let start: XYPosition;
  let end: XYPosition;
  let routePoints: XYPosition[];
  if (waypoints.length > 0) {
    const route = buildWaypointRoute(sourceNode, targetNode, waypoints, edgeData.lineType);
    ({ path, labelX, labelY, start, end } = route);
    routePoints = route.points;
  } else {
    const offset = hasReverse ? (source < target ? PARALLEL_OFFSET : -PARALLEL_OFFSET) : 0;
    const endpoints = getEdgeEndpoints(sourceNode, targetNode, direction, offset);
    [path, labelX, labelY] = buildEdgePath(edgeData.lineType, endpoints);
    start = { x: endpoints.sourceX, y: endpoints.sourceY };
    end = { x: endpoints.targetX, y: endpoints.targetY };
    routePoints = [start, end];
  }

  const toFlow = (clientX: number, clientY: number, snap: boolean) => {
    const point = screenToFlowPosition({ x: clientX, y: clientY });
    if (!snap || !useFlowStore.getState().snapToGrid) return point;
    return { x: Math.round(point.x / GRID_SIZE) * GRID_SIZE, y: Math.round(point.y / GRID_SIZE) * GRID_SIZE };
  };

  const dragWaypoint = (event: ReactPointerEvent, index: number, initial: XYPosition[]) => {
    const key = `wp:${id}:${Date.now()}`;
    startPointerDrag(
      event,
      (x, y) => {
        const next = [...initial];
        next[index] = toFlow(x, y, true);
        updateEdgeData(id, { waypoints: next }, key);
      },
      () => undefined,
    );
  };

  const insertWaypoint = (event: ReactPointerEvent, segmentIndex: number) => {
    const point = toFlow(event.clientX, event.clientY, true);
    const next = [...waypoints];
    next.splice(segmentIndex, 0, point);
    updateEdgeData(id, { waypoints: next }, `wp:${id}:insert`);
    dragWaypoint(event, segmentIndex, next);
  };

  const dragEndpoint = (event: ReactPointerEvent, which: 'source' | 'target') => {
    startPointerDrag(
      event,
      (x, y) => setDragEnd({ end: which, point: toFlow(x, y, false) }),
      (x, y) => {
        setDragEnd(null);
        const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('.react-flow__node');
        const nodeId = element?.dataset.id;
        if (nodeId) reconnectEdge(id, which, nodeId);
      },
    );
  };

  const midpoints = waypoints.length > 0
    ? routePoints.slice(1).map((point, index) => {
        const previous = routePoints[index] as XYPosition;
        return { x: (previous.x + point.x) / 2, y: (previous.y + point.y) / 2 };
      })
    : [];

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={20}
        className={`fs-edge${selected ? ' is-selected' : ''}`}
        style={{
          strokeWidth: edgeData.stroke === 'thick' ? 3.5 : 1.75,
          strokeDasharray: edgeData.stroke === 'dashed' ? '7 5' : undefined,
          ...(edgeData.color && !selected ? { stroke: edgeData.color } : {}),
        }}
      />
      {dragEnd && (
        <path
          d={`M${(dragEnd.end === 'source' ? end : start).x},${(dragEnd.end === 'source' ? end : start).y} L${dragEnd.point.x},${dragEnd.point.y}`}
          className="fs-edge-ghost"
          fill="none"
        />
      )}
      <EdgeLabelRenderer>
        {(edgeData.label || editing || selected) && (
          <div
            className="nodrag nopan absolute flex flex-col items-center gap-1"
            style={handleStyle({ x: labelX, y: labelY })}
            onClick={() => {
              if (!selected) selectEdge(id);
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              setEditingEdge(id);
            }}
          >
            {editing ? (
              <EditableText
                value={edgeData.label}
                placeholder={t('edge.labelPlaceholder')}
                onCommit={(value) => {
                  updateEdgeData(id, { label: value });
                  setEditingEdge(null);
                }}
                onCancel={() => setEditingEdge(null)}
              />
            ) : edgeData.label ? (
              <span className={`fs-edge-label${selected ? ' is-selected' : ''}`}>{edgeData.label}</span>
            ) : null}
            {selected && !editing && (
              <div className="fs-no-export fs-edge-toolbar">
                <button type="button" title={t('edge.editLabel')} aria-label={t('edge.editLabel')} onClick={() => setEditingEdge(id)}>
                  <Pencil size={13} />
                </button>
                {waypoints.length === 0 && (
                  <button
                    type="button"
                    title={t('edge.addPoint')}
                    aria-label={t('edge.addPoint')}
                    onPointerDown={(event) => insertWaypoint(event, 0)}
                  >
                    <Plus size={13} />
                  </button>
                )}
                <button type="button" title={t('edge.delete')} aria-label={t('edge.delete')} onClick={() => deleteElements([], [id])}>
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </div>
        )}
        {selected && !editing && (
          <>
            {(['source', 'target'] as const).map((which) => (
              <div
                key={which}
                className="fs-no-export nodrag nopan fs-edge-end absolute"
                style={handleStyle(dragEnd?.end === which ? dragEnd.point : which === 'source' ? start : end)}
                title={t('edge.reconnect')}
                onPointerDown={(event) => dragEndpoint(event, which)}
              />
            ))}
            {waypoints.map((point, index) => (
              <div
                key={`wp-${index}`}
                className="fs-no-export nodrag nopan fs-waypoint absolute"
                style={handleStyle(point)}
                title={t('edge.waypointHint')}
                onPointerDown={(event) => dragWaypoint(event, index, waypoints)}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  updateEdgeData(id, { waypoints: waypoints.filter((_, i) => i !== index) });
                }}
              />
            ))}
            {midpoints.map((point, index) => (
              <div
                key={`mid-${index}`}
                className="fs-no-export nodrag nopan fs-waypoint-add absolute"
                style={handleStyle(point)}
                title={t('edge.addPoint')}
                onPointerDown={(event) => insertWaypoint(event, index)}
              />
            ))}
          </>
        )}
      </EdgeLabelRenderer>
    </>
  );
});

export const edgeTypes = { editable: EditableEdge };
