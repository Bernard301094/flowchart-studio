import { memo, useRef, useState } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { FlowNode, FlowShape } from '@/types/flow';
import { SHAPE_MIN_SIZE } from '@/lib/layout/nodeSize';
import { ioSkew } from '@/lib/geometry';
import { useElementSize } from '@/hooks/useElementSize';
import { useFlowStore } from '@/store/flowStore';
import { EditableText } from '@/components/ui/EditableText';
import { ShapeBackground } from './ShapeBackground';

const SHAPE_PADDING: Record<FlowShape, string> = {
  terminal: 'px-6 py-3',
  process: 'px-5 py-3',
  decision: 'px-11 py-7',
  io: 'px-9 py-3',
};

const HANDLES: readonly { id: string; position: Position }[] = [
  { id: 't', position: Position.Top },
  { id: 'r', position: Position.Right },
  { id: 'b', position: Position.Bottom },
  { id: 'l', position: Position.Left },
];

/**
 * Nodo genérico para las cuatro formas. Los cuatro puntos de conexión son de tipo "source"
 * y el lienzo usa ConnectionMode.Loose, así se puede conectar desde cualquier lado.
 */
export const ShapeNode = memo(function ShapeNode({ id, data, type, selected }: NodeProps<FlowNode>) {
  const shape: FlowShape = type;
  const ref = useRef<HTMLDivElement>(null);
  const size = useElementSize(ref);
  const [editing, setEditing] = useState(false);
  const updateNodeLabel = useFlowStore((state) => state.updateNodeLabel);
  const min = SHAPE_MIN_SIZE[shape];
  const sideInset = shape === 'io' ? ioSkew(size.width, size.height) / 2 : 0;

  return (
    <div
      ref={ref}
      className={`fs-node relative flex max-w-[300px] items-center justify-center text-center ${SHAPE_PADDING[shape]}`}
      style={{ minWidth: min.width, minHeight: min.height }}
      data-shape={shape}
      onDoubleClick={(event) => {
        event.stopPropagation();
        setEditing(true);
      }}
    >
      <ShapeBackground shape={shape} width={size.width} height={size.height} selected={selected} />
      <div className="fs-node-text relative z-[1] min-w-0 text-[13px] leading-5 font-medium">
        {editing ? (
          <EditableText
            value={data.label}
            multiline
            placeholder="Texto del nodo"
            onCommit={(value) => {
              updateNodeLabel(id, value);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : data.label ? (
          <span className="block whitespace-pre-wrap break-words">{data.label}</span>
        ) : (
          <span className="block italic opacity-50">Doble clic para editar</span>
        )}
      </div>
      {HANDLES.map((handle) => (
        <Handle
          key={handle.id}
          id={handle.id}
          type="source"
          position={handle.position}
          className="fs-handle"
          style={
            handle.position === Position.Left
              ? { left: sideInset }
              : handle.position === Position.Right
                ? { right: sideInset }
                : undefined
          }
        />
      ))}
    </div>
  );
});

export const nodeTypes = {
  terminal: ShapeNode,
  process: ShapeNode,
  decision: ShapeNode,
  io: ShapeNode,
};
