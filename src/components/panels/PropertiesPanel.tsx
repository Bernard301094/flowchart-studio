import { useState, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ArrowRight, LayoutDashboard, MousePointerClick, Trash2 } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import {
  DEFAULT_EDGE_DATA,
  DIRECTIONS,
  DIRECTION_LABELS,
  FLOW_SHAPES,
  LINE_TYPE_LABELS,
  SHAPE_LABELS,
  STROKE_LABELS,
  type EdgeLineType,
  type EdgeStroke,
  type FlowEdge,
  type FlowNode,
} from '@/types/flow';
import { buildIdMap } from '@/lib/mermaid/text';
import { ShapeIcon } from '@/components/canvas/ShapeIcon';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

const inputClass =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

/** Campo de texto que confirma al perder el foco o con Enter (Mayús+Enter: nueva línea si es multilínea). */
function CommitField({
  value,
  multiline,
  placeholder,
  onCommit,
}: {
  value: string;
  multiline?: boolean;
  placeholder?: string;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const commit = () => {
    if (draft !== value) onCommit(multiline ? draft.replace(/\s+$/g, '') : draft.trim());
  };
  const shared = {
    value: draft,
    placeholder,
    className: inputClass,
    onBlur: commit,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key === 'Enter' && (!multiline || !event.shiftKey)) {
        event.preventDefault();
        commit();
      } else if (event.key === 'Escape') {
        setDraft(value);
      }
    },
  };
  return multiline ? <textarea rows={3} {...shared} /> : <input type="text" {...shared} />;
}

function Segmented<T extends string>({
  options,
  value,
  labels,
  onChange,
}: {
  options: readonly T[];
  value: T;
  labels: Record<T, string>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
            value === option
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {labels[option]}
        </button>
      ))}
    </div>
  );
}

function DangerButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
    >
      <Trash2 size={15} />
      {label}
    </button>
  );
}

function NodeProperties({ node }: { node: FlowNode }) {
  const updateNodeLabel = useFlowStore((state) => state.updateNodeLabel);
  const setNodeShape = useFlowStore((state) => state.setNodeShape);
  const deleteElements = useFlowStore((state) => state.deleteElements);
  const mermaidId = useFlowStore((state) => buildIdMap(state.nodes.map((candidate) => candidate.id)).get(node.id));
  const shape = node.type ?? 'process';

  return (
    <div className="space-y-6">
      <Section title="Texto">
        <CommitField
          key={`${node.id}:${node.data.label}`}
          value={node.data.label}
          multiline
          placeholder="Texto del nodo"
          onCommit={(value) => updateNodeLabel(node.id, value)}
        />
        <p className="text-xs text-slate-400 dark:text-slate-500">Enter para aplicar · Mayús+Enter nueva línea</p>
      </Section>
      <Section title="Forma">
        <div className="grid grid-cols-2 gap-2">
          {FLOW_SHAPES.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={shape === option}
              onClick={() => setNodeShape(node.id, option)}
              className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2.5 text-xs font-medium transition-colors ${
                shape === option
                  ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900'
              }`}
            >
              <ShapeIcon shape={option} size={18} />
              {SHAPE_LABELS[option]}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Identificador">
        <p className="rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
          {mermaidId ?? node.id}
        </p>
      </Section>
      <DangerButton label="Eliminar nodo" onClick={() => deleteElements([node.id], [])} />
    </div>
  );
}

function EdgeProperties({ edge }: { edge: FlowEdge }) {
  const updateEdgeData = useFlowStore((state) => state.updateEdgeData);
  const deleteElements = useFlowStore((state) => state.deleteElements);
  const endpoints = useFlowStore(
    useShallow((state) => [
      state.nodes.find((node) => node.id === edge.source)?.data.label ?? edge.source,
      state.nodes.find((node) => node.id === edge.target)?.data.label ?? edge.target,
    ]),
  );
  const data = { ...DEFAULT_EDGE_DATA, ...edge.data };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">
        <span className="truncate">{endpoints[0]}</span>
        <ArrowRight size={14} className="shrink-0 text-slate-400" />
        <span className="truncate">{endpoints[1]}</span>
      </div>
      <Section title="Etiqueta">
        <CommitField
          key={`${edge.id}:${data.label}`}
          value={data.label}
          placeholder="Sin etiqueta"
          onCommit={(value) => updateEdgeData(edge.id, { label: value })}
        />
      </Section>
      <Section title="Trazado">
        <Segmented<EdgeLineType>
          options={['smoothstep', 'step', 'bezier', 'straight']}
          value={data.lineType}
          labels={LINE_TYPE_LABELS}
          onChange={(lineType) => updateEdgeData(edge.id, { lineType })}
        />
      </Section>
      <Section title="Línea">
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
          {(['solid', 'dashed', 'thick'] as const satisfies readonly EdgeStroke[]).map((stroke) => (
            <button
              key={stroke}
              type="button"
              aria-pressed={data.stroke === stroke}
              onClick={() => updateEdgeData(edge.id, { stroke })}
              className={`rounded-md px-2 py-1.5 text-xs font-medium ${
                data.stroke === stroke
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {STROKE_LABELS[stroke]}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
          Punta de flecha
          <input
            type="checkbox"
            checked={data.arrow}
            onChange={(event) => updateEdgeData(edge.id, { arrow: event.target.checked })}
            className="h-4 w-4 accent-blue-600"
          />
        </label>
      </Section>
      <DangerButton label="Eliminar conexión" onClick={() => deleteElements([], [edge.id])} />
    </div>
  );
}

function DiagramProperties() {
  const direction = useFlowStore((state) => state.direction);
  const setDirection = useFlowStore((state) => state.setDirection);
  const autoLayout = useFlowStore((state) => state.autoLayout);
  const snapToGrid = useFlowStore((state) => state.snapToGrid);
  const toggleSnapToGrid = useFlowStore((state) => state.toggleSnapToGrid);
  const counts = useFlowStore(useShallow((state) => [state.nodes.length, state.edges.length]));

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">
        <MousePointerClick size={18} className="mt-0.5 shrink-0" />
        <p>Selecciona un nodo o una conexión para editar sus propiedades.</p>
      </div>
      <Section title="Diagrama">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {counts[0]} nodos · {counts[1]} conexiones
        </p>
      </Section>
      <Section title="Dirección (Mermaid y reorganización)">
        <Segmented options={DIRECTIONS} value={direction} labels={DIRECTION_LABELS} onChange={setDirection} />
      </Section>
      <Section title="Lienzo">
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
          Ajustar a la cuadrícula
          <input type="checkbox" checked={snapToGrid} onChange={toggleSnapToGrid} className="h-4 w-4 accent-blue-600" />
        </label>
        <button
          type="button"
          onClick={autoLayout}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
        >
          <LayoutDashboard size={15} />
          Reorganizar automáticamente
        </button>
      </Section>
      <Section title="Atajos">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
          <dt className="font-mono">Ctrl+Z</dt>
          <dd>Deshacer</dd>
          <dt className="font-mono">Ctrl+Y</dt>
          <dd>Rehacer</dd>
          <dt className="font-mono">Supr</dt>
          <dd>Borrar selección</dd>
          <dt className="font-mono">Mayús+arrastrar</dt>
          <dd>Selección múltiple</dd>
          <dt className="font-mono">Doble clic</dt>
          <dd>Editar texto</dd>
        </dl>
      </Section>
    </div>
  );
}

export function PropertiesPanel() {
  const selectedNodes = useFlowStore(useShallow((state) => state.nodes.filter((node) => node.selected)));
  const selectedEdges = useFlowStore(useShallow((state) => state.edges.filter((edge) => edge.selected)));
  const deleteSelected = useFlowStore((state) => state.deleteSelected);
  const total = selectedNodes.length + selectedEdges.length;

  let content: ReactNode;
  if (total === 0) {
    content = <DiagramProperties />;
  } else if (total > 1) {
    content = (
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {selectedNodes.length} nodo(s) y {selectedEdges.length} conexión(es) seleccionados.
        </p>
        <DangerButton label="Eliminar selección" onClick={deleteSelected} />
      </div>
    );
  } else if (selectedNodes[0]) {
    content = <NodeProperties node={selectedNodes[0]} />;
  } else if (selectedEdges[0]) {
    content = <EdgeProperties edge={selectedEdges[0]} />;
  }

  return <div className="h-full overflow-y-auto p-4">{content}</div>;
}
