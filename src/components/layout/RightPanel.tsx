import { useCallback, useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Code2, SlidersHorizontal, X } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import type { PanelTab } from '@/types/flow';
import type { MessageKey } from '@/lib/i18n';
import { useT } from '@/hooks/useT';
import { PropertiesPanel } from '@/components/panels/PropertiesPanel';
import { MermaidEditor } from '@/components/panels/MermaidEditor';

const TABS: readonly { id: PanelTab; label: MessageKey; icon: React.ReactNode }[] = [
  { id: 'properties', label: 'panel.properties', icon: <SlidersHorizontal size={15} /> },
  { id: 'code', label: 'panel.code', icon: <Code2 size={15} /> },
];

function useIsWide(): boolean {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
}

/**
 * Panel derecho colapsable con pestañas. En escritorio forma una pantalla dividida redimensionable;
 * en pantallas estrechas se superpone al lienzo.
 */
export function RightPanel() {
  const open = useFlowStore((state) => state.panelOpen);
  const tab = useFlowStore((state) => state.panelTab);
  const width = useFlowStore((state) => state.panelWidth);
  const setPanelTab = useFlowStore((state) => state.setPanelTab);
  const setPanelOpen = useFlowStore((state) => state.setPanelOpen);
  const setPanelWidth = useFlowStore((state) => state.setPanelWidth);
  const codeHasProblem = useFlowStore((state) => state.codeError !== null);
  const wide = useIsWide();
  const t = useT();

  const startResize = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const handle = event.currentTarget;
      handle.setPointerCapture(event.pointerId);
      const onMove = (moveEvent: PointerEvent) => setPanelWidth(window.innerWidth - moveEvent.clientX);
      const onUp = () => {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        handle.removeEventListener('pointercancel', onUp);
      };
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
      handle.addEventListener('pointercancel', onUp);
    },
    [setPanelWidth],
  );

  if (!open) return null;

  return (
    <>
      {!wide && (
        <div
          className="absolute inset-0 z-30 bg-slate-900/30 backdrop-blur-[1px]"
          aria-hidden="true"
          onClick={() => setPanelOpen(false)}
        />
      )}
      <aside
        aria-label={t('panel.label')}
        className={`flex min-h-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 ${wide ? 'relative shrink-0' : 'absolute inset-y-0 right-0 z-40 w-[min(100%,440px)] shadow-2xl'}`}
        style={wide ? { width } : undefined}
      >
        {wide && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t('panel.resize')}
            title={t('panel.resize')}
            onPointerDown={startResize}
            className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize transition-colors hover:bg-blue-500/30 active:bg-blue-500/40"
          />
        )}
        <div className="flex h-11 shrink-0 items-center gap-1 border-b border-slate-200 px-2 dark:border-slate-800" role="tablist">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setPanelTab(item.id)}
              className={`relative inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors ${
                tab === item.id
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {item.icon}
              {t(item.label)}
              {item.id === 'code' && codeHasProblem && <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-label={t('code.error')} />}
            </button>
          ))}
          <button
            type="button"
            aria-label={t('action.hidePanel')}
            title={t('action.hidePanel')}
            onClick={() => setPanelOpen(false)}
            className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1">{tab === 'properties' ? <PropertiesPanel /> : <MermaidEditor />}</div>
      </aside>
    </>
  );
}
