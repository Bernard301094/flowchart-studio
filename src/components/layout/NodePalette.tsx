import { useMemo, useState, type DragEvent } from 'react';
import { ChevronDown, Group, Search, SquareDashed } from 'lucide-react';
import { SHAPE_CATEGORIES, shapesByCategory, type ShapeCategory } from '@/lib/shapes/registry';
import { normalizeForSearch, type MessageKey } from '@/lib/i18n';
import { DND_MIME, useNodePlacement, type PaletteItem } from '@/hooks/useNodePlacement';
import { useT } from '@/hooks/useT';
import { useCoarsePointer } from '@/hooks/useTouchDrag';
import { ShapeIcon } from '@/components/canvas/ShapeIcon';

const CATEGORY_KEYS: Record<ShapeCategory, MessageKey> = {
  basic: 'category.basic',
  process: 'category.process',
  data: 'category.data',
  documents: 'category.documents',
  control: 'category.control',
  annotations: 'category.annotations',
};

/**
 * Paleta con todas las formas por categorías y buscador. Arrastra al lienzo o pulsa para añadir
 * en el centro visible (útil en móvil, donde no hay arrastrar y soltar nativo).
 */
export function NodePalette() {
  const { placeAtViewportCenter } = useNodePlacement();
  const t = useT();
  const coarse = useCoarsePointer();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Set<ShapeCategory>>(() => new Set(['documents', 'control', 'annotations']));
  const grouped = useMemo(() => shapesByCategory(), []);

  const needle = normalizeForSearch(query.trim());
  const filtered = useMemo(() => {
    if (!needle) return grouped;
    const result = {} as typeof grouped;
    for (const category of SHAPE_CATEGORIES) {
      result[category] = grouped[category].filter((shape) =>
        normalizeForSearch(`${t(`shape.${shape.id}` as MessageKey)} ${shape.mermaid} ${shape.id}`).includes(needle),
      );
    }
    return result;
  }, [grouped, needle, t]);

  const handleDragStart = (event: DragEvent, item: PaletteItem) => {
    event.dataTransfer.setData(DND_MIME, item);
    event.dataTransfer.effectAllowed = 'copy';
  };

  const itemButton = (item: PaletteItem, label: string, icon: React.ReactNode) => (
    <button
      key={item}
      type="button"
      draggable
      onDragStart={(event) => handleDragStart(event, item)}
      onClick={() => placeAtViewportCenter(item)}
      title={`${label} — ${t('palette.hint')}`}
      aria-label={`${t('palette.add')}: ${label}`}
      className="group flex w-full cursor-grab flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-slate-600 transition-colors hover:bg-slate-100 active:cursor-grabbing md:flex-row md:gap-2.5 md:px-2 dark:text-slate-300 dark:hover:bg-slate-900"
    >
      {icon}
      <span className="line-clamp-2 text-center text-[10px] leading-tight md:truncate md:text-left md:text-[13px]">{label}</span>
    </button>
  );

  return (
    <aside
      aria-label={t('palette.title')}
      className="flex w-[72px] shrink-0 flex-col border-r border-slate-200 bg-white md:w-56 dark:border-slate-800 dark:bg-slate-950"
    >
      <div className="hidden border-b border-slate-200 p-2 md:block dark:border-slate-800">
        <label className="flex items-center gap-2 rounded-lg bg-slate-100 px-2.5 dark:bg-slate-900">
          <Search size={14} className="text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('palette.search')}
            aria-label={t('palette.search')}
            className="h-8 w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100"
          />
        </label>
      </div>
      <div className="flex-1 overflow-y-auto p-1.5 md:p-2">
        {!needle && (
          <div className="mb-1 border-b border-slate-100 pb-1 dark:border-slate-900">
            <p className="hidden px-2 pt-1 pb-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase md:block">{t('palette.containers')}</p>
            {itemButton('group:group', t('group.group'), <Group size={20} className="mx-[7px] text-slate-500" />)}
            {itemButton('group:lane', t('group.lane'), <SquareDashed size={20} className="mx-[7px] text-slate-500" />)}
          </div>
        )}
        {SHAPE_CATEGORIES.map((category) => {
          const shapes = filtered[category];
          if (shapes.length === 0) return null;
          const isCollapsed = !needle && collapsed.has(category);
          return (
            <section key={category} className="mb-1">
              <button
                type="button"
                aria-expanded={!isCollapsed}
                onClick={() =>
                  setCollapsed((current) => {
                    const next = new Set(current);
                    if (next.has(category)) next.delete(category);
                    else next.add(category);
                    return next;
                  })
                }
                className="flex w-full items-center gap-1 rounded-md px-1 py-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase hover:text-slate-600 md:px-2 md:text-[11px] dark:hover:text-slate-200"
              >
                <span className="flex-1 truncate text-left">{t(CATEGORY_KEYS[category])}</span>
                <ChevronDown size={12} className={`transition-transform ${isCollapsed ? '-rotate-90' : ''}`} />
              </button>
              {!isCollapsed && shapes.map((shape) => itemButton(shape.id, t(`shape.${shape.id}` as MessageKey), <ShapeIcon shape={shape.id} size={20} />))}
            </section>
          );
        })}
        {needle && SHAPE_CATEGORIES.every((category) => filtered[category].length === 0) && (
          <p className="px-2 py-4 text-center text-xs text-slate-400">{t('palette.noResults')}</p>
        )}
      </div>
      <div className="hidden border-t border-slate-200 p-2.5 text-[11px] leading-relaxed text-slate-500 md:block dark:border-slate-800 dark:text-slate-400">
        {t(coarse ? 'palette.tipTouch' : 'palette.tip')}
      </div>
    </aside>
  );
}
