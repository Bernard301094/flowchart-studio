import { Component, type ErrorInfo, type ReactNode } from 'react';
import { STORAGE_KEY, useFlowStore } from '@/store/flowStore';
import { flushStorage } from '@/store/storage';
import { translate } from '@/lib/i18n';

interface State {
  error: Error | null;
  confirmReset: boolean;
}

/**
 * Último recurso ante un error inesperado de renderizado: en lugar de una pantalla en blanco,
 * permite recargar, descargar una copia de seguridad de los datos guardados o restablecerlos.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, confirmReset: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[flowchart-studio] Error no controlado:', error, info.componentStack);
  }

  private downloadBackup = () => {
    flushStorage();
    let data = '{}';
    try {
      data = localStorage.getItem(STORAGE_KEY) ?? '{}';
    } catch {
      /* almacenamiento no disponible: se descarga un objeto vacío */
    }
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'flowchart-studio-backup.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  private reset = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* nada que borrar */
    }
    window.location.reload();
  };

  render(): ReactNode {
    const { error, confirmReset } = this.state;
    if (!error) return this.props.children;
    const language = useFlowStore.getState().language;
    const t = (key: Parameters<typeof translate>[1]) => translate(language, key);
    const button = 'rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800';
    return (
      <div role="alert" className="flex h-dvh items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
        <div className="max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">{t('error.title')}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('error.body')}</p>
          <pre className="max-h-32 overflow-auto rounded-lg bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-400">{error.message}</pre>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700" onClick={() => window.location.reload()}>
              {t('error.reload')}
            </button>
            <button type="button" className={button} onClick={this.downloadBackup}>
              {t('error.backup')}
            </button>
            {confirmReset ? (
              <button type="button" className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700" onClick={this.reset}>
                {t('error.confirmReset')}
              </button>
            ) : (
              <button type="button" className={button} onClick={() => this.setState({ confirmReset: true })}>
                {t('error.reset')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
