import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { renderMermaidSvg } from '@/lib/mermaid/runtime';
import { useT } from '@/hooks/useT';

const RENDER_DELAY_MS = 500;

/** Vista previa del código tal como lo dibuja Mermaid (útil para comprobar cómo se verá en GitHub, Notion…). */
export function MermaidPreview() {
  const code = useFlowStore((state) => state.code);
  const theme = useFlowStore((state) => state.theme);
  const hasError = useFlowStore((state) => state.codeError !== null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const t = useT();

  useEffect(() => {
    if (hasError) {
      setStatus('error');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    const timer = setTimeout(() => {
      renderMermaidSvg(code, theme)
        .then((svg) => {
          if (cancelled || !containerRef.current) return;
          // Mermaid se inicializa con securityLevel "strict": su salida ya viene saneada.
          containerRef.current.innerHTML = svg;
          const element = containerRef.current.querySelector('svg');
          if (element) {
            element.style.maxWidth = '100%';
            element.style.height = 'auto';
          }
          setStatus('ready');
        })
        .catch(() => {
          if (!cancelled) setStatus('error');
        });
    }, RENDER_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [code, theme, hasError]);

  return (
    <div className="relative h-full overflow-auto bg-white p-3 dark:bg-slate-950" aria-label={t('code.preview')}>
      {status === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center text-slate-400">
          <Loader2 size={18} className="animate-spin" />
        </div>
      )}
      {status === 'error' && <p className="p-4 text-center text-xs text-slate-500">{t('code.previewError')}</p>}
      <div ref={containerRef} className={`flex justify-center ${status === 'ready' ? '' : 'invisible'}`} />
    </div>
  );
}
