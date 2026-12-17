import { useCallback, useEffect, useRef } from 'react';
import { selectDocument, useFlowStore } from '@/store/flowStore';
import { serializeToMermaid } from '@/lib/mermaid/serialize';
import { mergeParsedGraph } from '@/lib/mermaid/merge';
import { analyzeMermaidCode } from '@/lib/mermaid/analyze';

const CANVAS_TO_CODE_DELAY_MS = 120;
const CODE_TO_CANVAS_DELAY_MS = 450;

/**
 * Sentido lienzo → código. Se monta una sola vez en la raíz de la app.
 *
 * Reglas anti-bucle:
 * - Solo regenera cuando el documento cambió y el último cambio vino del lienzo (o es la carga inicial).
 * - Nunca sobrescribe el editor si tiene cambios sin aplicar (codeDirty).
 * - Si el cambio vino del código, conserva el formato que escribió el usuario.
 */
export function useMermaidSync(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const regenerate = () => {
      timer = null;
      const state = useFlowStore.getState();
      if (state.codeDirty) return;
      const code = serializeToMermaid(selectDocument(state));
      if (code !== state.code) state.setGeneratedCode(code);
    };

    regenerate();

    const unsubscribe = useFlowStore.subscribe((state, previous) => {
      const documentChanged =
        state.nodes !== previous.nodes || state.edges !== previous.edges || state.direction !== previous.direction;
      const editsDiscarded = previous.codeDirty && !state.codeDirty && state.lastOrigin !== 'code';
      if (!documentChanged && !editsDiscarded) return;
      if (state.codeDirty || state.lastOrigin === 'code') return;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(regenerate, CANVAS_TO_CODE_DELAY_MS);
    });

    return () => {
      unsubscribe();
      if (timer !== null) clearTimeout(timer);
    };
  }, []);
}

/**
 * Sentido código → lienzo, para el editor Mermaid. Cada pulsación marca el código como pendiente;
 * tras una pausa se valida con Mermaid, se parsea y se fusiona con el lienzo conservando posiciones.
 * Si el código es inválido, el lienzo se queda con el último estado válido.
 */
export function useCodeEditorBinding(): { onChange: (code: string) => void; applyNow: () => void } {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sequence = useRef(0);

  const apply = useCallback(async (code: string) => {
    sequence.current += 1;
    const run = sequence.current;
    const isStale = () => run !== sequence.current || useFlowStore.getState().code !== code;

    const analysis = await analyzeMermaidCode(code, useFlowStore.getState().theme);
    if (isStale()) return;
    const store = useFlowStore.getState();
    if (!analysis.ok) {
      store.setCodeStatus({ error: analysis.error, warnings: [] });
      return;
    }
    const parsed = analysis.parsed;

    const current = selectDocument(store);
    const { doc, warnings } = mergeParsedGraph(parsed, current);
    const allWarnings = [...parsed.warnings, ...warnings];
    if (serializeToMermaid(doc) === serializeToMermaid(current)) {
      useFlowStore.setState({ codeDirty: false, codeError: null, codeWarnings: allWarnings, lastOrigin: 'code' });
      return;
    }
    store.replaceDocument(doc, 'code');
    store.setCodeStatus({ error: null, warnings: allWarnings });
  }, []);

  const applyNow = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    void apply(useFlowStore.getState().code);
  }, [apply]);

  const onChange = useCallback(
    (code: string) => {
      useFlowStore.getState().setCode(code);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        void apply(code);
      }, CODE_TO_CANVAS_DELAY_MS);
    },
    [apply],
  );

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  return { onChange, applyNow };
}
