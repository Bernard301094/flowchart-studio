import { memo } from 'react';
import { Handle, NodeResizer, type NodeProps } from '@xyflow/react';
import type { FlowNode } from '@/types/flow';
import { useFlowStore } from '@/store/flowStore';
import { useT } from '@/hooks/useT';
import { EditableText } from '@/components/ui/EditableText';
import { HANDLES } from './ShapeNode';

/**
 * Grupo (subgraph de Mermaid). Variante "group": recuadro discontinuo con título arriba.
 * Variante "lane": carril con cabecera vertical a la izquierda. Se redimensiona al seleccionarlo.
 */
export const GroupNode = memo(function GroupNode({ id, data, selected }: NodeProps<FlowNode>) {
  const lane = data.variant === 'lane';
  const editing = useFlowStore((state) => state.editingNodeId === id);
  const setEditingNode = useFlowStore((state) => state.setEditingNode);
  const updateNodeLabel = useFlowStore((state) => state.updateNodeLabel);
  const beginDrag = useFlowStore((state) => state.beginDrag);
  const endDrag = useFlowStore((state) => state.endDrag);
  const t = useT();

  const title = editing ? (
    <EditableText
      value={data.label}
      placeholder={t('group.titlePlaceholder')}
      onCommit={(value) => {
        updateNodeLabel(id, value);
        setEditingNode(null);
      }}
      onCancel={() => setEditingNode(null)}
    />
  ) : (
    <span className="truncate">{data.label || t('group.untitled')}</span>
  );

  const surface = {
    ...(data.style?.fill ? { background: data.style.fill } : {}),
    ...(data.style?.stroke ? { borderColor: data.style.stroke } : {}),
  };
  const titleStyle = {
    ...(data.style?.color ? { color: data.style.color } : {}),
    ...(data.style?.fontSize ? { fontSize: data.style.fontSize } : {}),
  };

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={160}
        minHeight={100}
        onResizeStart={beginDrag}
        onResizeEnd={endDrag}
        lineClassName="fs-resize-line"
        handleClassName="fs-resize-handle"
      />
      <div
        className={`fs-group h-full w-full ${lane ? 'fs-group-lane' : 'fs-group-box'}${selected ? ' is-selected' : ''}`}
        style={surface}
        onDoubleClick={(event) => {
          if ((event.target as HTMLElement).closest('.fs-group-title')) {
            event.stopPropagation();
            setEditingNode(id);
          }
        }}
      >
        <div className={`fs-group-title ${lane ? 'fs-group-title-lane' : ''}`} style={titleStyle} title={t('group.renameHint')}>
          {lane && !editing ? <span className="fs-lane-text">{title}</span> : title}
        </div>
      </div>
      {/* Asas para conectar el grupo entero (Mermaid admite conexiones a un subgraph). */}
      {HANDLES.map((handle) => (
        <Handle key={handle.id} id={handle.id} type="source" position={handle.position} className="fs-handle" />
      ))}
    </>
  );
});
