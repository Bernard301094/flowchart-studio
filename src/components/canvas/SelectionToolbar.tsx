import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  Copy,
  Group,
  Rows3,
  Trash2,
} from 'lucide-react';
import { useFlowStore, type AlignMode } from '@/store/flowStore';
import { useT } from '@/hooks/useT';
import type { MessageKey } from '@/lib/i18n';

const ALIGN: readonly { mode: AlignMode; icon: React.ReactNode; key: MessageKey }[] = [
  { mode: 'left', icon: <AlignStartVertical size={16} />, key: 'align.left' },
  { mode: 'center', icon: <AlignCenterVertical size={16} />, key: 'align.center' },
  { mode: 'right', icon: <AlignEndVertical size={16} />, key: 'align.right' },
  { mode: 'top', icon: <AlignStartHorizontal size={16} />, key: 'align.top' },
  { mode: 'middle', icon: <AlignCenterHorizontal size={16} />, key: 'align.middle' },
  { mode: 'bottom', icon: <AlignEndHorizontal size={16} />, key: 'align.bottom' },
];

/** Barra flotante con alinear, distribuir y agrupar cuando hay varios nodos seleccionados. */
export function SelectionToolbar() {
  const count = useFlowStore((state) => state.nodes.reduce((sum, node) => sum + (node.selected ? 1 : 0), 0));
  const alignSelection = useFlowStore((state) => state.alignSelection);
  const distributeSelection = useFlowStore((state) => state.distributeSelection);
  const groupSelection = useFlowStore((state) => state.groupSelection);
  const duplicateSelection = useFlowStore((state) => state.duplicateSelection);
  const deleteSelected = useFlowStore((state) => state.deleteSelected);
  const t = useT();
  if (count < 2) return null;

  const button = (label: string, icon: React.ReactNode, onClick: () => void, disabled = false) => (
    <button
      key={label}
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
    >
      {icon}
    </button>
  );

  return (
    <div
      role="toolbar"
      aria-label={t('selection.toolbar')}
      className="fs-no-export absolute top-3 left-1/2 z-10 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-xl border border-slate-200 bg-white/95 p-1 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
    >
      <span className="px-2 text-xs font-medium whitespace-nowrap text-slate-500 dark:text-slate-400">{t('selection.count', { count })}</span>
      {ALIGN.map((item) => button(t(item.key), item.icon, () => alignSelection(item.mode)))}
      <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
      {button(t('align.distributeH'), <AlignHorizontalSpaceAround size={16} />, () => distributeSelection('horizontal'), count < 3)}
      {button(t('align.distributeV'), <AlignVerticalSpaceAround size={16} />, () => distributeSelection('vertical'), count < 3)}
      <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
      {button(`${t('group.groupSelection')} (Ctrl+G)`, <Group size={16} />, () => groupSelection('group'))}
      {button(t('group.laneSelection'), <Rows3 size={16} />, () => groupSelection('lane'))}
      {button(`${t('action.duplicate')} (Ctrl+D)`, <Copy size={16} />, () => duplicateSelection())}
      {button(t('action.delete'), <Trash2 size={16} />, deleteSelected)}
    </div>
  );
}
