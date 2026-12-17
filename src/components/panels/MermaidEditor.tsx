import { useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror, { EditorView, type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { AlertTriangle, Check, Copy, Loader2, RotateCcw, TriangleAlert } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { useCodeEditorBinding } from '@/hooks/useMermaidSync';
import { mermaidLanguage } from '@/lib/mermaid/language';

/**
 * Editor de código Mermaid con numeración de líneas, resaltado y marca del error en su línea.
 * Un código inválido nunca rompe la app: el lienzo conserva el último estado válido.
 */
export function MermaidEditor() {
  const code = useFlowStore((state) => state.code);
  const codeDirty = useFlowStore((state) => state.codeDirty);
  const codeError = useFlowStore((state) => state.codeError);
  const warnings = useFlowStore((state) => state.codeWarnings);
  const theme = useFlowStore((state) => state.theme);
  const discardCodeChanges = useFlowStore((state) => state.discardCodeChanges);
  const notify = useFlowStore((state) => state.notify);
  const { onChange, applyNow } = useCodeEditorBinding();
  const editorRef = useRef<ReactCodeMirrorRef>(null);
  const [showWarnings, setShowWarnings] = useState(false);

  const extensions = useMemo(
    () => [
      mermaidLanguage,
      lintGutter(),
      EditorView.contentAttributes.of({ 'aria-label': 'Código Mermaid', spellcheck: 'false' }),
    ],
    [],
  );

  useEffect(() => {
    const view = editorRef.current?.view;
    if (!view) return;
    const diagnostics: Diagnostic[] = [];
    if (codeError) {
      const lineNumber = Math.min(Math.max(codeError.line ?? 1, 1), view.state.doc.lines);
      const line = view.state.doc.line(lineNumber);
      diagnostics.push({ from: line.from, to: Math.max(line.to, line.from), severity: 'error', message: codeError.message });
    }
    view.dispatch(setDiagnostics(view.state, diagnostics));
  }, [codeError]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      notify('success', 'Código copiado al portapapeles.');
    } catch {
      notify('error', 'El navegador no permitió copiar. Selecciona el texto y cópialo manualmente.');
    }
  };

  let status: React.ReactNode;
  if (codeError) {
    status = (
      <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400">
        <AlertTriangle size={14} /> Error{codeError.line ? ` en la línea ${codeError.line}` : ''}
      </span>
    );
  } else if (codeDirty) {
    status = (
      <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
        <Loader2 size={14} className="animate-spin" /> Aplicando…
      </span>
    );
  } else {
    status = (
      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
        <Check size={14} /> Sincronizado con el lienzo
      </span>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-slate-200 px-3 text-xs dark:border-slate-800">
        {status}
        <div className="ml-auto flex items-center gap-1">
          {codeDirty && (
            <button
              type="button"
              onClick={discardCodeChanges}
              title="Descartar los cambios del editor y regenerar el código desde el lienzo"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw size={13} /> Descartar
            </button>
          )}
          <button
            type="button"
            onClick={() => void copy()}
            title="Copiar código"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Copy size={13} /> Copiar
          </button>
        </div>
      </div>

      {codeError && (
        <div role="alert" className="shrink-0 border-b border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <p className="font-medium">{codeError.message}</p>
          <p className="mt-0.5 opacity-80">El lienzo mantiene el último diagrama válido hasta que corrijas el código.</p>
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
            if (useFlowStore.getState().codeDirty && !useFlowStore.getState().codeError) applyNow();
          }}
          className="h-full text-[13px]"
        />
      </div>

      {warnings.length > 0 && (
        <div className="shrink-0 border-t border-amber-200 bg-amber-50 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <button
            type="button"
            onClick={() => setShowWarnings((value) => !value)}
            aria-expanded={showWarnings}
            className="flex w-full items-center gap-1.5 px-3 py-2 font-medium"
          >
            <TriangleAlert size={14} />
            {warnings.length} aviso{warnings.length > 1 ? 's' : ''} de importación
            <span className="ml-auto opacity-70">{showWarnings ? 'Ocultar' : 'Ver'}</span>
          </button>
          {showWarnings && (
            <ul className="max-h-32 list-disc space-y-1 overflow-y-auto px-3 pb-2 pl-7">
              {warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <p className="shrink-0 border-t border-slate-200 px-3 py-1.5 text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
        Los cambios se aplican al dejar de escribir. La línea <code className="font-mono">%% @layout</code> guarda posiciones.
      </p>
    </div>
  );
}
