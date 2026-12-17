import { useEffect, useMemo, useRef, useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { useT } from '@/hooks/useT';
import { normalizeForSearch } from '@/lib/i18n';
import { absolutePosition, byId } from '@/lib/groups';
import { getNodeSize } from '@/lib/layout/nodeSize';
import type { FlowEdge, FlowNode } from '@/types/flow';

/** Búsqueda de nodos por texto (Ctrl+F): resalta, selecciona y centra cada coincidencia. */
export function SearchBar() {
  const open = useFlowStore((state) => state.searchOpen);
  const setSearchOpen = useFlowStore((state) => state.setSearchOpen);
  const nodes = useFlowStore((state) => state.nodes);
  const selectNodes = useFlowStore((state) => state.selectNodes);
  const { setCenter } = useReactFlow<FlowNode, FlowEdge>();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [active, setActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const t = useT();

  const matches = useMemo(() => {
    const needle = normalizeForSearch(query.trim());
    if (!needle) return [];
    return nodes.filter((node) => normalizeForSearch(node.data.label).includes(needle) || node.id.toLowerCase() === needle);
  }, [nodes, query]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [open]);

  const focusMatch = (position: number) => {
    if (matches.length === 0) return;
    const wrapped = ((position % matches.length) + matches.length) % matches.length;
    setIndex(wrapped);
    setActive(true);
    const node = matches[wrapped] as FlowNode;
    const lookup = byId(nodes);
    const abs = absolutePosition(node, lookup);
    const size = node.type === 'group' ? { width: node.width ?? 0, height: node.height ?? 0 } : getNodeSize(node);
    selectNodes([node.id]);
    void setCenter(abs.x + size.width / 2, abs.y + size.height / 2, { zoom: 1.2, duration: 300 });
  };

  if (!open) return null;

  return (
    <div className="fs-no-export absolute top-3 right-3 z-20 flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
      <Search size={16} className="ml-2 text-slate-400" />
      <input
        ref={inputRef}
        value={query}
        placeholder={t('search.placeholder')}
        aria-label={t('search.placeholder')}
        className="w-40 bg-transparent px-1 py-1.5 text-base text-slate-800 outline-none sm:w-56 sm:text-sm dark:text-slate-100"
        onChange={(event) => {
          setQuery(event.target.value);
          setIndex(0);
          setActive(false);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') focusMatch(!active ? index : event.shiftKey ? index - 1 : index + 1);
          if (event.key === 'Escape') setSearchOpen(false);
        }}
      />
      <span className="min-w-12 text-center text-xs text-slate-500 tabular-nums dark:text-slate-400">
        {query ? (matches.length ? `${index + 1}/${matches.length}` : t('search.none')) : ''}
      </span>
      <button type="button" aria-label={t('search.previous')} title={t('search.previous')} disabled={!matches.length} onClick={() => focusMatch(index - 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800">
        <ChevronUp size={16} />
      </button>
      <button type="button" aria-label={t('search.next')} title={t('search.next')} disabled={!matches.length} onClick={() => focusMatch(index + 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800">
        <ChevronDown size={16} />
      </button>
      <button type="button" aria-label={t('action.close')} title={t('action.close')} onClick={() => setSearchOpen(false)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
        <X size={16} />
      </button>
    </div>
  );
}
