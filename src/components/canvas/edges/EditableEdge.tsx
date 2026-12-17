import { memo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  useInternalNode,
  useStore as useReactFlowStore,
  type EdgeProps,
} from '@xyflow/react';
import { Pencil, Trash2 } from 'lucide-react';
import { DEFAULT_EDGE_DATA, type FlowEdge, type FlowNode } from '@/types/flow';
import { buildEdgePath, getEdgeEndpoints } from '@/lib/geometry';
import { useFlowStore } from '@/store/flowStore';
import { EditableText } from '@/components/ui/EditableText';

const PARALLEL_OFFSET = 12;

/**
 * Conexión "flotante": se ancla al lado más cercano de cada nodo, con trazado, estilo,
 * flecha y etiqueta editables (doble clic). Al seleccionarla muestra acciones rápidas.
 */
export const EditableEdge = memo(function EditableEdge({
  id,
  source,
  target,
  data,
  selected,
  markerEnd,
}: EdgeProps<FlowEdge>) {
  const sourceNode = useInternalNode<FlowNode>(source);
  const targetNode = useInternalNode<FlowNode>(target);
  const hasReverse = useReactFlowStore((state) =>
    state.edges.some((edge) => edge.source === target && edge.target === source),
  );
  const editing = useFlowStore((state) => state.editingEdgeId === id);
  const direction = useFlowStore((state) => state.direction);
  const setEditingEdge = useFlowStore((state) => state.setEditingEdge);
  const updateEdgeData = useFlowStore((state) => state.updateEdgeData);
  const deleteElements = useFlowStore((state) => state.deleteElements);
  const selectEdge = useFlowStore((state) => state.selectEdge);

  if (!sourceNode || !targetNode) return null;

  const edgeData = { ...DEFAULT_EDGE_DATA, ...data };
  const offset = hasReverse ? (source < target ? PARALLEL_OFFSET : -PARALLEL_OFFSET) : 0;
  const endpoints = getEdgeEndpoints(sourceNode, targetNode, direction, offset);
  const [path, labelX, labelY] = buildEdgePath(edgeData.lineType, endpoints);
  const showLabelArea = Boolean(edgeData.label) || editing || selected;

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
        }}
      />
      {showLabelArea && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan absolute flex flex-col items-center gap-1"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, pointerEvents: 'all' }}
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
                placeholder="Etiqueta"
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
                <button
                  type="button"
                  title="Editar etiqueta (doble clic)"
                  aria-label="Editar etiqueta"
                  onClick={() => setEditingEdge(id)}
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  title="Eliminar conexión (Supr)"
                  aria-label="Eliminar conexión"
                  onClick={() => deleteElements([], [id])}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

export const edgeTypes = {
  editable: EditableEdge,
};
