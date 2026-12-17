import { useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror, { EditorView, type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { AlertTriangle, Check, Copy, Eye, EyeOff, Loader2, RotateCcw, TriangleAlert } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { useCodeEditorBinding } from '@/hooks/useMermaidSync';
import { useT, useTranslateMessage } from '@/hooks/useT';
import { mermaidLanguage } from '@/lib/mermaid/language';
import { MermaidPreview } from './MermaidPreview';

/**
 * Editor de código Mermaid con numeración de líneas, resaltado y error marcado en su línea.
 * Un código inválido nunca rompe la app: el lienzo conserva el último estado válido.
 */
export function MermaidEditor() {
  const code = useFlowStore((state) => state.code);
  const codeDirty = useFlowStore((state) => state.codeDirty);
  const codeError = useFlowStore((state) => state.codeError);
  const warnings = useFlowStore((state) => state.codeWarnings);
  const theme = useFlowStore((state) => state.theme);
  const showPreview = useFlowStore((state) => state.showPreview);
  const togglePreview = useFlowStore((state) => state.togglePreview);
  const discardCodeChanges = useFlowStore((state) => state.discardCodeChanges);
  const notify = useFlowStore((state) => state.notify);
  const { onChange, applyNow } = useCodeEditorBinding();
  const editorRef = useRef<ReactCodeMirrorRef>(null);
  const [showWarnings, setShowWarnings] = useState(false);
  const t = useT();
  const tm = useTranslateMessage();

  const errorText = codeError ? `${tm(codeError.msg)}${codeError.cause ? ` ${tm(codeError.cause)}` : ''}` : '';

  const extensions = useMemo(
    () => [mermaidLanguage, lintGutter(), EditorView.contentAttributes.of({ 'aria-label': 'Mermaid', spellcheck: 'false' })],
    [],
  );

  useEffect(() => {
    const view = editorRef.current?.view;
    if (!view) return;
    const diagnostics: Diagnostic[] = [];
    if (codeError) {
      const lineNumber = Math.min(Math.max(codeError.line ?? 1, 1), view.state.doc.lines);
      const line = view.state.doc.line(lineNumber);
      diagnostics.push({ from: line.from, to: Math.max(line.to, line.from), severity: 'error', message: errorText });
    }
    view.dispatch(setDiagnostics(view.state, diagnostics));
  }, [codeError, errorText]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      notify('success', t('code.copied'));
    } catch {
      notify('error', t('share.copyManually'));
    }
  };

  let status: React.ReactNode;
  if (codeError) {
    status = (
      <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400">
        <AlertTriangle size={14} /> {codeError.line ? t('code.errorLine', { line: codeError.line }) : t('code.error')}
      </span>
    );
  } else if (codeDirty) {
    status = (
      <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
        <Loader2 size={14} className="animate-spin" /> {t('code.applying')}
      </span>
    );
  } else {
    status = (
      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
        <Check size={14} /> {t('code.synced')}
      </span>
    );
  }

  const toolbarButton = 'inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-slate-200 px-3 text-xs dark:border-slate-800">
        <span className="min-w-0 truncate">{status}</span>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {codeDirty && (
            <button type="button" onClick={discardCodeChanges} title={t('code.discardHint')} className={toolbarButton}>
              <RotateCcw size={13} /> <span className="hidden sm:inline">{t('code.discard')}</span>
            </button>
          )}
          <button type="button" onClick={togglePreview} aria-pressed={showPreview} title={t('code.preview')} className={toolbarButton}>
            {showPreview ? <EyeOff size={13} /> : <Eye size={13} />} <span className="hidden sm:inline">{t('code.previewShort')}</span>
          </button>
          <button type="button" onClick={() => void copy()} title={t('action.copy')} className={toolbarButton}>
            <Copy size={13} /> <span className="hidden sm:inline">{t('action.copy')}</span>
          </button>
        </div>
      </div>

      {codeError && (
        <div role="alert" className="shrink-0 border-b border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <p className="font-medium">{errorText}</p>
          <p className="mt-0.5 opacity-80">{t('code.keepsValid')}</p>
        </div>
      )}

      <div className="fs-code min-h-0 flex-1 overflow-hidden">
        <CodeMirror
          ref={editorRef}
          value={code}
          height="100%"
          theme={theme}
          extensions={extensions}
          basicSetup={{ foldGutter: false, autocompletion: false, highlightActiveLine: true, searchKeymap: true }}
          onChange={onChange}
          onBlur={() => {
            const state = useFlowStore.getState();
            if (state.codeDirty && !state.codeError) applyNow();
          }}
          className="h-full text-[13px]"
        />
      </div>

      {showPreview && (
        <div className="h-[42%] min-h-40 shrink-0 border-t border-slate-200 dark:border-slate-800">
          <MermaidPreview />
        </div>
      )}

      {warnings.length > 0 && (
        <div className="shrink-0 border-t border-amber-200 bg-amber-50 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <button type="button" onClick={() => setShowWarnings((value) => !value)} aria-expanded={showWarnings} className="flex w-full items-center gap-1.5 px-3 py-2 font-medium">
            <TriangleAlert size={14} />
            {t('code.warnings', { count: warnings.length })}
            <span className="ml-auto opacity-70">{showWarnings ? t('action.hide') : t('action.show')}</span>
          </button>
          {showWarnings && (
            <ul className="max-h-32 list-disc space-y-1 overflow-y-auto px-3 pb-2 pl-7">
              {warnings.map((warning, index) => (
                <li key={`${warning.key}-${index}`}>{tm(warning)}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <p className="shrink-0 border-t border-slate-200 px-3 py-1.5 text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">{t('code.footer')}</p>
    </div>
  );
}
