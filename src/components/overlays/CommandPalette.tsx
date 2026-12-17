import { useEffect, useMemo, useRef, useState } from 'react';
import { Command as CommandIcon, CornerDownLeft } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { useCommands } from '@/hooks/useCommands';
import { useT } from '@/hooks/useT';
import { normalizeForSearch } from '@/lib/i18n';
import { Modal } from '@/components/ui/Modal';

/** Paleta de comandos (Ctrl+K): busca y ejecuta cualquier acción de la app con el teclado. */
export function CommandPalette({ aiEnabled }: { aiEnabled: boolean }) {
  const setModal = useFlowStore((state) => state.setModal);
  const commands = useCommands(aiEnabled);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const t = useT();

  const results = useMemo(() => {
    const terms = normalizeForSearch(query).split(/\s+/).filter(Boolean);
    const matching = terms.length
      ? commands.filter((command) => {
          const haystack = normalizeForSearch(`${command.label} ${command.section} ${command.keywords ?? ''}`);
          return terms.every((term) => haystack.includes(term));
        })
      : commands.filter((command) => !command.id.startsWith('add-') || ['add-process', 'add-decision', 'add-terminal', 'add-group'].includes(command.id));
    return matching.slice(0, 80);
  }, [commands, query]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const run = (index: number) => {
    const command = results[index];
    if (!command) return;
    setModal(null);
    command.run();
  };

  let lastSection = '';
  return (
    <Modal title={t('cmd.title')} onClose={() => setModal(null)} size="md" bare>
      <div className="flex items-center gap-2 border-b border-slate-200 px-4 dark:border-slate-800">
        <CommandIcon size={18} className="text-slate-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('cmd.placeholder')}
          aria-label={t('cmd.placeholder')}
          className="h-12 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActive((value) => Math.min(results.length - 1, value + 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((value) => Math.max(0, value - 1));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              run(active);
            }
          }}
        />
      </div>
      <ul ref={listRef} role="listbox" aria-label={t('cmd.title')} className="max-h-[55vh] overflow-y-auto p-2">
        {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-500">{t('cmd.empty')}</li>}
        {results.map((command, index) => {
          const header = command.section !== lastSection ? command.section : null;
          lastSection = command.section;
          return (
            <li key={command.id}>
              {header && <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{header}</p>}
              <button
                type="button"
                role="option"
                aria-selected={index === active}
                data-index={index}
                onMouseMove={() => setActive(index)}
                onClick={() => run(index)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${
                  index === active ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-100' : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="flex-1 truncate">{command.label}</span>
                {command.shortcut && <kbd className="rounded border border-slate-200 px-1.5 py-0.5 font-mono text-[11px] text-slate-500 dark:border-slate-700">{command.shortcut}</kbd>}
                {index === active && <CornerDownLeft size={14} className="text-slate-400" />}
              </button>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
