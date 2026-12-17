import { useMemo, useState, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ArrowLeftRight, ArrowRight, LayoutDashboard, MousePointerClick, Search, Trash2, Ungroup } from 'lucide-react';
import { activeDiagramName, useFlowStore } from '@/store/flowStore';
import {
  DEFAULT_EDGE_DATA,
  DIRECTIONS,
  LINE_TYPES,
  STROKES,
  type EdgeLineType,
  type EdgeStroke,
  type FlowEdge,
  type FlowNode,
  type NodeStyle,
} from '@/types/flow';
import { SHAPE_CATEGORIES, shapesByCategory, type ShapeId } from '@/lib/shapes/registry';
import { buildIdMap } from '@/lib/mermaid/text';
import { normalizeForSearch, type MessageKey } from '@/lib/i18n';
import { useT } from '@/hooks/useT';
import { MOD } from '@/hooks/useCommands';
import { ShapeIcon } from '@/components/canvas/ShapeIcon';
import { ColorField } from '@/components/ui/ColorField';
import { inputClass } from '@/components/ui/Modal';


const GROUP_DIRECTIONS = ['inherit', ...DIRECTIONS] as const;
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

/** Campo que confirma al perder el foco o con Enter (Mayús+Enter: nueva línea si es multilínea). */
function CommitField({ value, multiline, placeholder, onCommit }: { value: string; multiline?: boolean; placeholder?: string; onCommit: (value: string) => void }) {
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

function Segmented<T extends string>({ options, value, label, onChange, columns = 2 }: { options: readonly T[]; value: T | undefined; label: (value: T) => string; onChange: (value: T) => void; columns?: number }) {
  return (
    <div className="grid gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
            value === option ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {label(option)}
        </button>
      ))}
    </div>
  );
}

function ActionButton({ label, icon, onClick, danger = false }: { label: string; icon: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${
        danger
          ? 'border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40'
          : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

/** Selector de forma con búsqueda, agrupado por categorías. */
function ShapePicker({ value, onChange }: { value: ShapeId | undefined; onChange: (shape: ShapeId) => void }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const grouped = useMemo(() => shapesByCategory(), []);
  const needle = normalizeForSearch(query.trim());
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 dark:border-slate-700">
        <Search size={14} className="text-slate-400" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('palette.search')} aria-label={t('palette.search')} className="h-8 w-full bg-transparent text-base outline-none sm:text-sm" />
      </label>
      <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
        {SHAPE_CATEGORIES.map((category) => {
          const shapes = grouped[category].filter((shape) => !needle || normalizeForSearch(`${t(`shape.${shape.id}` as MessageKey)} ${shape.mermaid}`).includes(needle));
          if (shapes.length === 0) return null;
          return (
            <div key={category}>
              <p className="mb-1 text-[10px] font-medium text-slate-400 uppercase">{t(`category.${category}` as MessageKey)}</p>
              <div className="grid grid-cols-4 gap-1">
                {shapes.map((shape) => (
                  <button
                    key={shape.id}
                    type="button"
                    title={t(`shape.${shape.id}` as MessageKey)}
                    aria-label={t(`shape.${shape.id}` as MessageKey)}
                    aria-pressed={value === shape.id}
                    onClick={() => onChange(shape.id)}
                    className={`flex h-10 items-center justify-center rounded-lg border ${
                      value === shape.id ? 'border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/40' : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-900'
                    }`}
                  >
                    <ShapeIcon shape={shape.id} size={18} />
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const FONT_SIZES = [11, 13, 16, 20, 24] as const;

/** Colores y tamaño de texto; con varios nodos muestra el valor común (o vacío si difieren). */
function StyleEditor({ nodes }: { nodes: FlowNode[] }) {
  const t = useT();
  const updateNodeStyle = useFlowStore((state) => state.updateNodeStyle);
  const ids = nodes.map((node) => node.id);
  const common = <K extends keyof NodeStyle>(key: K): NodeStyle[K] | undefined => {
    const first = nodes[0]?.data.style?.[key];
    return nodes.every((node) => node.data.style?.[key] === first) ? first : undefined;
  };
  const fontSize = common('fontSize');
  return (
    <Section title={t('props.style')}>
      <ColorField label={t('props.fill')} value={common('fill')} onChange={(fill) => updateNodeStyle(ids, { fill })} />
      <ColorField label={t('props.stroke')} value={common('stroke')} onChange={(stroke) => updateNodeStyle(ids, { stroke })} />
      <ColorField label={t('props.textColor')} value={common('color')} onChange={(color) => updateNodeStyle(ids, { color })} />
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{t('props.fontSize')}</span>
        <Segmented
          options={['default', ...FONT_SIZES.map(String)] as const}
          value={fontSize ? String(fontSize) : 'default'}
          columns={6}
          label={(option) => (option === 'default' ? t('props.auto') : option)}
          onChange={(option) => updateNodeStyle(ids, { fontSize: option === 'default' ? undefined : Number(option) })}
        />
      </div>
      <button type="button" onClick={() => updateNodeStyle(ids, null)} className="text-xs text-slate-500 underline-offset-2 hover:underline dark:text-slate-400">
        {t('props.resetStyle')}
      </button>
    </Section>
  );
}

function NodeProperties({ node }: { node: FlowNode }) {
  const t = useT();
  const updateNodeLabel = useFlowStore((state) => state.updateNodeLabel);
  const setNodeShape = useFlowStore((state) => state.setNodeShape);
  const setGroupVariant = useFlowStore((state) => state.setGroupVariant);
  const setGroupDirection = useFlowStore((state) => state.setGroupDirection);
  const ungroup = useFlowStore((state) => state.ungroup);
  const deleteElements = useFlowStore((state) => state.deleteElements);
  const mermaidId = useFlowStore((state) => buildIdMap(state.nodes.map((candidate) => candidate.id)).get(node.id));
  const isGroup = node.type === 'group';

  return (
    <div className="space-y-6">
      <Section title={isGroup ? t('group.title') : t('props.text')}>
        <CommitField key={`${node.id}:${node.data.label}`} value={node.data.label} multiline={!isGroup} placeholder={t('node.placeholder')} onCommit={(value) => updateNodeLabel(node.id, value)} />
        {!isGroup && <p className="text-xs text-slate-400 dark:text-slate-500">{t('props.textHint')}</p>}
      </Section>
      {isGroup ? (
        <Section title={t('group.variant')}>
          <Segmented options={['group', 'lane'] as const} value={node.data.variant ?? 'group'} label={(variant) => t(`group.${variant}` as MessageKey)} onChange={(variant) => setGroupVariant(node.id, variant)} />
        </Section>
      ) : null}
      {isGroup ? (
        <Section title={t('group.direction')}>
          <Segmented
            options={GROUP_DIRECTIONS}
            value={node.data.direction ?? 'inherit'}
            label={(value) => (value === 'inherit' ? t('group.directionInherit') : t(`direction.${value}` as MessageKey))}
            onChange={(value) => setGroupDirection(node.id, value === 'inherit' ? null : value)}
          />
          <p className="text-xs text-slate-400 dark:text-slate-500">{t('group.directionHint')}</p>
        </Section>
      ) : (
        <Section title={t('props.shape')}>
          <ShapePicker value={node.type as ShapeId} onChange={(shape) => setNodeShape([node.id], shape)} />
        </Section>
      )}
      <StyleEditor nodes={[node]} />
      <Section title={t('props.id')}>
        <p className="rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">{mermaidId ?? node.id}</p>
      </Section>
      <div className="space-y-2">
        {isGroup && <ActionButton label={t('group.ungroup')} icon={<Ungroup size={15} />} onClick={() => ungroup(node.id)} />}
        <ActionButton label={isGroup ? t('group.delete') : t('props.deleteNode')} icon={<Trash2 size={15} />} danger onClick={() => deleteElements([node.id], [])} />
      </div>
    </div>
  );
}

function EdgeProperties({ edge }: { edge: FlowEdge }) {
  const t = useT();
  const updateEdgeData = useFlowStore((state) => state.updateEdgeData);
  const reverseEdge = useFlowStore((state) => state.reverseEdge);
  const deleteElements = useFlowStore((state) => state.deleteElements);
  const endpoints = useFlowStore(
    useShallow((state) => [
      state.nodes.find((node) => node.id === edge.source)?.data.label || edge.source,
      state.nodes.find((node) => node.id === edge.target)?.data.label || edge.target,
    ]),
  );
  const data = { ...DEFAULT_EDGE_DATA, ...edge.data };
  const waypointCount = data.waypoints?.length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">
        <span className="truncate">{endpoints[0]}</span>
        <ArrowRight size={14} className="shrink-0 text-slate-400" />
        <span className="truncate">{endpoints[1]}</span>
      </div>
      <Section title={t('edge.label')}>
        <CommitField key={`${edge.id}:${data.label}`} value={data.label} placeholder={t('edge.labelPlaceholder')} onCommit={(value) => updateEdgeData(edge.id, { label: value })} />
      </Section>
      <Section title={t('edge.lineType')}>
        <Segmented<EdgeLineType> options={LINE_TYPES} value={data.lineType} label={(value) => t(`line.${value}` as MessageKey)} onChange={(lineType) => updateEdgeData(edge.id, { lineType })} />
      </Section>
      <Section title={t('edge.stroke')}>
        <Segmented<EdgeStroke> options={STROKES} value={data.stroke} columns={3} label={(value) => t(`stroke.${value}` as MessageKey)} onChange={(stroke) => updateEdgeData(edge.id, { stroke })} />
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
          {t('edge.arrow')}
          <input type="checkbox" checked={data.arrow} onChange={(event) => updateEdgeData(edge.id, { arrow: event.target.checked })} className="h-4 w-4 accent-blue-600" />
        </label>
        <ColorField label={t('edge.color')} value={data.color} onChange={(color) => updateEdgeData(edge.id, { color }, `edge-color:${edge.id}`)} />
      </Section>
      <Section title={t('edge.waypoints')}>
        <p className="text-xs text-slate-500 dark:text-slate-400">{waypointCount > 0 ? t('edge.waypointCount', { count: waypointCount }) : t('edge.waypointNone')}</p>
        {waypointCount > 0 && <ActionButton label={t('edge.clearPoints')} icon={<LayoutDashboard size={15} />} onClick={() => updateEdgeData(edge.id, { waypoints: [] })} />}
      </Section>
      <div className="space-y-2">
        <ActionButton label={t('edge.reverse')} icon={<ArrowLeftRight size={15} />} onClick={() => reverseEdge(edge.id)} />
        <ActionButton label={t('edge.delete')} icon={<Trash2 size={15} />} danger onClick={() => deleteElements([], [edge.id])} />
      </div>
    </div>
  );
}

function MultiProperties({ nodes, edgeCount }: { nodes: FlowNode[]; edgeCount: number }) {
  const t = useT();
  const setNodeShape = useFlowStore((state) => state.setNodeShape);
  const deleteSelected = useFlowStore((state) => state.deleteSelected);
  const shapes = nodes.filter((node) => node.type !== 'group');
  const commonShape = shapes.every((node) => node.type === shapes[0]?.type) ? (shapes[0]?.type as ShapeId | undefined) : undefined;
  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600 dark:text-slate-300">{t('props.multiSelected', { nodes: nodes.length, edges: edgeCount })}</p>
      {shapes.length > 0 && (
        <Section title={t('props.shape')}>
          <ShapePicker value={commonShape} onChange={(shape) => setNodeShape(shapes.map((node) => node.id), shape)} />
        </Section>
      )}
      {nodes.length > 0 && <StyleEditor nodes={nodes} />}
      <ActionButton label={t('props.deleteSelection')} icon={<Trash2 size={15} />} danger onClick={deleteSelected} />
    </div>
  );
}

function DiagramProperties() {
  const t = useT();
  const direction = useFlowStore((state) => state.direction);
  const setDirection = useFlowStore((state) => state.setDirection);
  const autoLayout = useFlowStore((state) => state.autoLayout);
  const snapToGrid = useFlowStore((state) => state.snapToGrid);
  const toggleSnapToGrid = useFlowStore((state) => state.toggleSnapToGrid);
  const setModal = useFlowStore((state) => state.setModal);
  const name = useFlowStore(activeDiagramName);
  const counts = useFlowStore(useShallow((state) => [state.nodes.filter((node) => node.type !== 'group').length, state.edges.length, state.nodes.filter((node) => node.type === 'group').length]));

  const shortcuts: [string, MessageKey][] = [
    [`${MOD}+Z / ${MOD}+Y`, 'shortcut.undoRedo'],
    [`${MOD}+C / X / V`, 'shortcut.clipboard'],
    [`${MOD}+D`, 'action.duplicate'],
    [`${MOD}+G`, 'group.groupSelection'],
    ['Tab', 'action.addChild'],
    ['Enter / F2', 'action.editText'],
    ['Alt + ←↑→↓', 'shortcut.navigate'],
    [`${MOD}+F`, 'search.open'],
    [`${MOD}+K`, 'cmd.title'],
    ['⇧+L', 'action.autoLayout'],
    ['Supr', 'action.delete'],
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">
        <MousePointerClick size={18} className="mt-0.5 shrink-0" />
        <p>{t('props.selectHint')}</p>
      </div>
      <Section title={t('diagrams.name')}>
        <button type="button" onClick={() => setModal('rename')} className="w-full truncate rounded-lg border border-slate-200 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900">
          {name}
        </button>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('props.stats', { nodes: counts[0] ?? 0, edges: counts[1] ?? 0, groups: counts[2] ?? 0 })}</p>
      </Section>
      <Section title={t('props.direction')}>
        <Segmented options={DIRECTIONS} value={direction} label={(value) => t(`direction.${value}` as MessageKey)} onChange={setDirection} />
      </Section>
      <Section title={t('props.canvas')}>
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
          {t('canvas.snap')}
          <input type="checkbox" checked={snapToGrid} onChange={toggleSnapToGrid} className="h-4 w-4 accent-blue-600" />
        </label>
        <ActionButton label={t('action.autoLayout')} icon={<LayoutDashboard size={15} />} onClick={autoLayout} />
      </Section>
      <Section title={t('props.shortcuts')}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
          {shortcuts.map(([keys, label]) => (
            <div key={label} className="contents">
              <dt className="font-mono whitespace-nowrap">{keys}</dt>
              <dd>{t(label)}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}

export function PropertiesPanel() {
  const selectedNodes = useFlowStore(useShallow((state) => state.nodes.filter((node) => node.selected)));
  const selectedEdges = useFlowStore(useShallow((state) => state.edges.filter((edge) => edge.selected)));
  const total = selectedNodes.length + selectedEdges.length;

  let content: ReactNode;
  if (total === 0) content = <DiagramProperties />;
  else if (total > 1) content = <MultiProperties nodes={selectedNodes} edgeCount={selectedEdges.length} />;
  else if (selectedNodes[0]) content = <NodeProperties node={selectedNodes[0]} />;
  else if (selectedEdges[0]) content = <EdgeProperties edge={selectedEdges[0]} />;

  return <div className="h-full overflow-y-auto p-4">{content}</div>;
}
