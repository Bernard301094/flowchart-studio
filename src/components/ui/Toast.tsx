import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { useT } from '@/hooks/useT';

const ICONS = {
  info: <Info size={16} className="text-blue-500" />,
  success: <CheckCircle2 size={16} className="text-emerald-500" />,
  error: <AlertCircle size={16} className="text-red-500" />,
};

/** Aviso breve en la parte inferior; los errores permanecen más tiempo. */
export function Toast() {
  const notice = useFlowStore((state) => state.notice);
  const dismiss = useFlowStore((state) => state.dismissNotice);
  const t = useT();

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(dismiss, notice.kind === 'error' ? 8000 : 3500);
    return () => clearTimeout(timer);
  }, [notice, dismiss]);

  if (!notice) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4">
      <div
        role={notice.kind === 'error' ? 'alert' : 'status'}
        className="pointer-events-auto flex max-w-lg items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      >
        <span className="mt-0.5">{ICONS[notice.kind]}</span>
        <span className="flex-1">{notice.text}</span>
        <button
          type="button"
          aria-label={t('action.close')}
          className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
          onClick={dismiss}
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
