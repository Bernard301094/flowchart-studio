import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  ArrowLeftRight,
  ClipboardPaste,
  Copy,
  Group,
  LayoutDashboard,
  Maximize,
  Pencil,
  Plus,
  Scissors,
  SquareDashed,
  Trash2,
  Ungroup,
} from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { useT } from '@/hooks/useT';
import { useNodePlacement } from '@/hooks/useNodePlacement';
import { LINE_TYPES, type EdgeLineType, type FlowEdge, type FlowNode, type ShapeId } from '@/types/flow';
import type { MessageKey } from '@/lib/i18n';
import { SWATCHES } from '@/components/ui/ColorField';
import { ShapeIcon } from '@/components/canvas/ShapeIcon';

const QUICK_SHAPES: readonly ShapeId[] = ['process', 'decision', 'terminal', 'io', 'database', 'document'];

interface Item {
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  onSelect: () => void;
}

/** Menú contextual (clic derecho o pulsación larga) para nodos, conexiones y el lienzo. */
export function ContextMenu() {
  const menu = useFlowStore((state) => state.contextMenu);
  const close = useFlowStore((state) => state.openContextMenu);
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const { fitView } = useReactFlow<FlowNode, FlowEdge>();
  const { placeAt } = useNodePlacement();
  const t = useT();

  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const { width, height } = ref.current.getBoundingClientRect();
    setPosition({
      left: Math.max(8, Math.min(menu.clientX, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(menu.clientY, window.innerHeight - height - 8)),
    });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const handle = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close(null);
    };
    const handleScroll = () => close(null);
    document.addEventListener('pointerdown', handle, true);
    window.addEventListener('wheel', handleScroll, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', handle, true);
      window.removeEventListener('wheel', handleScroll);
    };
  }, [menu, close]);

  if (!menu) return null;
  const store = useFlowStore.getState();
  const run = (action: () => void) => () => {
    close(null);
    action();
  };

  let items: Item[] = [];
  let header: ReactNode = null;

  if (menu.kind === 'node') {
    const selected = store.nodes.filter((candidate) => candidate.selected);
    const ids = selected.map((candidate) => candidate.id);
    const isGroup = selected.length === 1 && selected[0]?.type === 'group';
    header = (
      <div className="flex flex-wrap gap-1 px-2 pt-1 pb-2">
        {SWATCHES.slice(0, 7).map((swatch) => (
          <button
            key={swatch}
            type="button"
            aria-label={`${t('props.fill')} ${swatch}`}
            className="h-5 w-5 rounded border border-black/10"
            style={{ background: swatch }}
            onClick={run(() => useFlowStore.getState().updateNodeStyle(ids, { fill: swatch }))}
          />
        ))}
        <button
          type="button"
          className="px-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          onClick={run(() => useFlowStore.getState().updateNodeStyle(ids, null))}
        >
          {t('props.resetStyle')}
        </button>
      </div>
    );
    items = [
      ...(selected.length === 1 ? [{ label: t('action.editText'), icon: <Pencil size={15} />, shortcut: 'Enter', onSelect: () => useFlowStore.getState().setEditingNode(ids[0] ?? null) }] : []),
      ...(selected.length === 1 && !isGroup ? [{ label: t('action.addChild'), icon: <Plus size={15} />, shortcut: 'Tab', onSelect: () => void useFlowStore.getState().addChildNode(ids[0] ?? '') }] : []),
      { label: t('action.duplicate'), icon: <Copy size={15} />, shortcut: 'Ctrl+D', onSelect: () => void useFlowStore.getState().duplicateSelection() },
      { label: t('action.copy'), icon: <Copy size={15} />, shortcut: 'Ctrl+C', onSelect: () => void useFlowStore.getState().copySelection() },
      { label: t('action.cut'), icon: <Scissors size={15} />, shortcut: 'Ctrl+X', onSelect: () => void useFlowStore.getState().cutSelection() },
      ...(isGroup
        ? [{ label: t('group.ungroup'), icon: <Ungroup size={15} />, shortcut: 'Ctrl+⇧+G', onSelect: () => useFlowStore.getState().ungroup(ids[0] ?? '') }]
        : [
            { label: t('group.groupSelection'), icon: <Group size={15} />, shortcut: 'Ctrl+G', onSelect: () => void useFlowStore.getState().groupSelection('group') },
            { label: t('group.laneSelection'), icon: <SquareDashed size={15} />, onSelect: () => void useFlowStore.getState().groupSelection('lane') },
          ]),
      { label: t('action.delete'), icon: <Trash2 size={15} />, shortcut: 'Supr', danger: true, onSelect: () => useFlowStore.getState().deleteSelected() },
    ];
  } else if (menu.kind === 'edge' && menu.id) {
    const edgeId = menu.id;
    items = [
      { label: t('edge.editLabel'), icon: <Pencil size={15} />, shortcut: 'Enter', onSelect: () => useFlowStore.getState().setEditingEdge(edgeId) },
      ...LINE_TYPES.map((lineType: EdgeLineType) => ({
        label: t(`line.${lineType}` as MessageKey),
        onSelect: () => useFlowStore.getState().updateEdgeData(edgeId, { lineType }),
      })),
      { label: t('edge.reverse'), icon: <ArrowLeftRight size={15} />, onSelect: () => useFlowStore.getState().reverseEdge(edgeId) },
      { label: t('edge.clearPoints'), onSelect: () => useFlowStore.getState().updateEdgeData(edgeId, { waypoints: [] }) },
      { label: t('edge.delete'), icon: <Trash2 size={15} />, shortcut: 'Supr', danger: true, onSelect: () => useFlowStore.getState().deleteElements([], [edgeId]) },
    ];
  } else {
    header = (
      <div className="flex gap-1 px-2 pt-1 pb-2">
        {QUICK_SHAPES.map((shape) => (
          <button
            key={shape}
            type="button"
            title={t(`shape.${shape}` as MessageKey)}
            aria-label={`${t('palette.add')}: ${t(`shape.${shape}` as MessageKey)}`}
            className="rounded-md p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
            onClick={run(() => void placeAt(shape, menu.flowPosition))}
          >
            <ShapeIcon shape={shape} size={18} />
          </button>
        ))}
      </div>
    );
    items = [
      { label: t('action.paste'), icon: <ClipboardPaste size={15} />, shortcut: 'Ctrl+V', onSelect: () => void useFlowStore.getState().paste(menu.flowPosition) },
      { label: `${t('palette.add')}: ${t('group.group')}`, icon: <Group size={15} />, onSelect: () => void placeAt('group:group', menu.flowPosition) },
      { label: `${t('palette.add')}: ${t('group.lane')}`, icon: <SquareDashed size={15} />, onSelect: () => void placeAt('group:lane', menu.flowPosition) },
      { label: t('action.selectAll'), shortcut: 'Ctrl+A', onSelect: () => useFlowStore.getState().selectAll() },
      {
        label: t('action.autoLayout'),
        icon: <LayoutDashboard size={15} />,
        onSelect: () => {
          useFlowStore.getState().autoLayout();
          setTimeout(() => void fitView({ padding: 0.2, duration: 300 }), 60);
        },
      },
      { label: t('action.fitView'), icon: <Maximize size={15} />, onSelect: () => void fitView({ padding: 0.2, duration: 300 }) },
    ];
  }

  return (
    <div
      ref={ref}
      role="menu"
      className="fs-no-export fixed z-[65] min-w-56 rounded-xl border border-slate-200 bg-white p-1 text-sm shadow-xl dark:border-slate-700 dark:bg-slate-900"
      style={position}
      onContextMenu={(event) => event.preventDefault()}
    >
      {header}
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          onClick={run(item.onSelect)}
          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left ${
            item.danger ? 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <span className="w-4 text-slate-400">{item.icon}</span>
          <span className="flex-1">{item.label}</span>
          {item.shortcut && <span className="text-[11px] text-slate-400">{item.shortcut}</span>}
        </button>
      ))}
    </div>
  );
}
