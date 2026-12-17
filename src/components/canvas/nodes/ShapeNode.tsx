import { memo, useRef, type CSSProperties } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { FlowNode, ShapeId } from '@/types/flow';
import { getShape, SHAPE_IDS } from '@/lib/shapes/registry';
import { useElementSize } from '@/hooks/useElementSize';
import { useFlowStore } from '@/store/flowStore';
import { useT } from '@/hooks/useT';
import { EditableText } from '@/components/ui/EditableText';
import { ShapeBackground } from './ShapeBackground';
import { GroupNode } from './GroupNode';

export const HANDLES: readonly { id: string; position: Position }[] = [
  { id: 't', position: Position.Top },
  { id: 'r', position: Position.Right },
  { id: 'b', position: Position.Bottom },
  { id: 'l', position: Position.Left },
];

/**
 * Nodo genérico para todas las formas del catálogo. Los cuatro puntos de conexión son de tipo "source"
 * y el lienzo usa ConnectionMode.Loose, así se conecta desde cualquier lado.
 */
export const ShapeNode = memo(function ShapeNode({ id, data, type, selected }: NodeProps<FlowNode>) {
  const shape = getShape(type);
  const ref = useRef<HTMLDivElement>(null);
  const size = useElementSize(ref);
  const editing = useFlowStore((state) => state.editingNodeId === id);
  const setEditingNode = useFlowStore((state) => state.setEditingNode);
  const updateNodeLabel = useFlowStore((state) => state.updateNodeLabel);
  const t = useT();
  const sideInset = shape.sideInset ? shape.sideInset(size.width, size.height) : 0;
  const [top, right, bottom, left] = shape.padding;

  const boxStyle: CSSProperties = shape.fixed
    ? { width: shape.fixed.width, height: shape.fixed.height }
    : {
        minWidth: shape.minWidth,
        minHeight: shape.minHeight,
        padding: `${top}px ${right}px ${bottom}px ${left}px`,
        ...(shape.square ? { aspectRatio: '1 / 1' } : {}),
      };
  const textStyle: CSSProperties = {
    ...(data.style?.color ? { color: data.style.color } : {}),
    ...(data.style?.fontSize ? { fontSize: data.style.fontSize, lineHeight: 1.35 } : {}),
  };

  const editor = (
    <EditableText
      value={data.label}
      multiline
      placeholder={t('node.placeholder')}
      onCommit={(value) => {
        updateNodeLabel(id, value);
        setEditingNode(null);
      }}
      onCancel={() => setEditingNode(null)}
    />
  );

  const labelContent = editing ? (
    editor
  ) : data.label ? (
    <span className="block whitespace-pre-wrap break-words">{data.label}</span>
  ) : shape.label === 'inside' ? (
    <span className="block italic opacity-50">{t('node.emptyHint')}</span>
  ) : null;

  return (
    <div
      ref={ref}
      className={`fs-node relative flex ${shape.fixed ? '' : 'max-w-[320px]'} items-center justify-center text-center`}
      style={boxStyle}
      data-shape={shape.id}
      onDoubleClick={(event) => {
        event.stopPropagation();
        setEditingNode(id);
      }}
    >
      <ShapeBackground shape={shape.id} width={size.width} height={size.height} selected={selected} style={data.style} />
      {shape.label === 'inside' ? (
        <div className="fs-node-text relative z-[1] min-w-0 text-[13px] leading-5 font-medium" style={textStyle}>
          {labelContent}
        </div>
      ) : (
        labelContent && (
          <div
            className="fs-node-text absolute top-full left-1/2 z-[1] mt-1.5 w-max max-w-[200px] -translate-x-1/2 text-center text-[12px] leading-4 font-medium"
            style={textStyle}
          >
            {labelContent}
          </div>
        )
      )}
      {HANDLES.map((handle) => (
        <Handle
          key={handle.id}
          id={handle.id}
          type="source"
          position={handle.position}
          className="fs-handle"
          style={handle.position === Position.Left ? { left: sideInset } : handle.position === Position.Right ? { right: sideInset } : undefined}
        />
      ))}
    </div>
  );
});

/** Tipos de nodo de React Flow: una entrada por forma del catálogo más el grupo. */
export const nodeTypes = {
  ...(Object.fromEntries(SHAPE_IDS.map((shapeId) => [shapeId, ShapeNode])) as Record<ShapeId, typeof ShapeNode>),
  group: GroupNode,
};
