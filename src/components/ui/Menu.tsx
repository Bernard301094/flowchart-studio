import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';

export interface MenuItem {
  label: string;
  hint?: string;
  icon?: ReactNode;
  checked?: boolean;
  danger?: boolean;
  /** Dibuja un separador encima del elemento. */
  divider?: boolean;
  onSelect: () => void;
}

interface MenuProps {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  items: readonly MenuItem[];
  align?: 'left' | 'right';
  header?: ReactNode;
}

/** Menú desplegable accesible: se cierra con clic fuera, Escape o al elegir una opción. */
export function Menu({ trigger, items, align = 'right', header }: MenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      {trigger({ open, toggle: () => setOpen((value) => !value) })}
      {open && (
        <div
          role="menu"
          className={`absolute top-full z-50 mt-1.5 max-h-[75vh] min-w-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40 ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          {header}
          {items.map((item, index) => (
            <div key={`${item.label}-${index}`}>
              {item.divider && <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />}
              <button
                type="button"
                role={item.checked !== undefined ? 'menuitemradio' : 'menuitem'}
                aria-checked={item.checked}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm ${
                  item.danger
                    ? 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
              >
                {item.icon !== undefined && <span className="w-4 text-slate-400 dark:text-slate-500">{item.icon}</span>}
                <span className="flex-1 truncate">{item.label}</span>
                {item.hint && <span className="text-xs text-slate-400 dark:text-slate-500">{item.hint}</span>}
                {item.checked && <Check size={15} className="text-blue-600 dark:text-blue-400" />}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
