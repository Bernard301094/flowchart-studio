import { X } from 'lucide-react';
import { useT } from '@/hooks/useT';

/** Paleta rápida de colores accesibles (fondos claros, bordes y textos con buen contraste). */
export const SWATCHES = ['#dbeafe', '#dcfce7', '#fef3c7', '#fee2e2', '#f3e8ff', '#ccfbf1', '#e2e8f0', '#2563eb', '#16a34a', '#d97706', '#dc2626', '#9333ea', '#0f766e', '#0f172a'];

interface ColorFieldProps {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}

/** Selector de color con muestras rápidas, selector nativo y botón para volver al color por defecto. */
export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const t = useT();
  const hex = value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>
        {value && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X size={11} /> {t('props.defaultColor')}
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            aria-label={swatch}
            aria-pressed={value?.toLowerCase() === swatch}
            onClick={() => onChange(swatch)}
            className={`h-6 w-6 rounded-md border ${value?.toLowerCase() === swatch ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-950' : ''} border-black/10 dark:border-white/15`}
            style={{ background: swatch }}
          />
        ))}
        <label className="relative h-6 w-6 cursor-pointer overflow-hidden rounded-md border border-dashed border-slate-300 dark:border-slate-600" title={t('props.customColor')}>
          <input
            type="color"
            value={hex}
            aria-label={`${label}: ${t('props.customColor')}`}
            onChange={(event) => onChange(event.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
          <span className="block h-full w-full" style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }} />
        </label>
      </div>
    </div>
  );
}
