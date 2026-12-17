import { DEFAULT_EDGE_DATA, type FlowDocument, type FlowNode, type FlowShape } from '@/types/flow';
import { estimateNodeSize } from '@/lib/layout/nodeSize';

const COLUMN_X = 300;

/** Nodo centrado en (centerX, centerY) usando su tamaño estimado, para que el ejemplo quede alineado. */
function centeredNode(id: string, type: FlowShape, label: string, centerX: number, centerY: number): FlowNode {
  const size = estimateNodeSize(type, label);
  return {
    id,
    type,
    data: { label },
    position: { x: Math.round(centerX - size.width / 2), y: Math.round(centerY - size.height / 2) },
  };
}

/** Diagrama de ejemplo que se muestra la primera vez (o desde "Nuevo" → "Diagrama de ejemplo"). */
export function createSampleDocument(): FlowDocument {
  return {
    direction: 'TD',
    nodes: [
      centeredNode('N1', 'terminal', 'Inicio', COLUMN_X, 24),
      centeredNode('N2', 'io', 'Leer datos', COLUMN_X, 132),
      centeredNode('N3', 'decision', '¿Datos válidos?', COLUMN_X, 256),
      centeredNode('N4', 'process', 'Procesar', COLUMN_X, 388),
      centeredNode('N5', 'io', 'Mostrar error', COLUMN_X + 272, 256),
      centeredNode('N6', 'terminal', 'Fin', COLUMN_X, 492),
    ],
    edges: [
      { id: 'e-N1-N2-0', type: 'editable', source: 'N1', target: 'N2', data: { ...DEFAULT_EDGE_DATA } },
      { id: 'e-N2-N3-0', type: 'editable', source: 'N2', target: 'N3', data: { ...DEFAULT_EDGE_DATA } },
      { id: 'e-N3-N4-0', type: 'editable', source: 'N3', target: 'N4', data: { ...DEFAULT_EDGE_DATA, label: 'Sí' } },
      { id: 'e-N3-N5-0', type: 'editable', source: 'N3', target: 'N5', data: { ...DEFAULT_EDGE_DATA, label: 'No' } },
      {
        id: 'e-N5-N2-0',
        type: 'editable',
        source: 'N5',
        target: 'N2',
        data: { ...DEFAULT_EDGE_DATA, stroke: 'dashed', label: 'Reintentar' },
      },
      { id: 'e-N4-N6-0', type: 'editable', source: 'N4', target: 'N6', data: { ...DEFAULT_EDGE_DATA } },
    ],
  };
}

export function createEmptyDocument(): FlowDocument {
  return { direction: 'TD', nodes: [], edges: [] };
}
