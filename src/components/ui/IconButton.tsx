import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon: ReactNode;
  /** Muestra el texto junto al icono a partir de cierto ancho de pantalla. */
  showLabel?: boolean;
  active?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, showLabel = false, active = false, className = '', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      title={label}
      aria-label={label}
      className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:pointer-events-none disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white ${active ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white' : ''} ${className}`}
      {...rest}
    >
      {icon}
      {showLabel && <span className="hidden lg:inline">{label}</span>}
    </button>
  );
});
