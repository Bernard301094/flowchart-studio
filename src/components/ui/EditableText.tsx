import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useT } from '@/hooks/useT';

interface EditableTextProps {
  value: string;
  multiline?: boolean;
  placeholder?: string;
  onCommit: (value: string) => void;
  onCancel: () => void;
}

/**
 * Campo de edición en línea para nodos y etiquetas de conexiones.
 * Enter confirma (Mayús+Enter añade línea en nodos), Escape cancela y perder el foco confirma.
 */
export function EditableText({ value, multiline = false, placeholder, onCommit, onCancel }: EditableTextProps) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);
  const t = useT();

  useEffect(() => {
    // Los nodos recién creados están ocultos hasta que React Flow los mide: se reintenta el foco unos fotogramas.
    let frame = 0;
    let attempts = 0;
    const tryFocus = () => {
      const element = ref.current;
      if (!element) return;
      element.focus();
      if (document.activeElement === element) {
        element.select();
        return;
      }
      attempts += 1;
      if (attempts < 10) frame = requestAnimationFrame(tryFocus);
    };
    tryFocus();
    return () => cancelAnimationFrame(frame);
  }, []);

  const commit = () => {
    if (finished.current) return;
    finished.current = true;
    onCommit(multiline ? draft.replace(/\s+$/g, '') : draft.replace(/\s*\n\s*/g, ' ').trim());
  };

  const cancel = () => {
    if (finished.current) return;
    finished.current = true;
    onCancel();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
    } else if (event.key === 'Enter' && (!multiline || !event.shiftKey)) {
      event.preventDefault();
      commit();
    }
  };

  const rows = multiline ? Math.max(1, draft.split('\n').length) : 1;

  return (
    <textarea
      ref={ref}
      value={draft}
      rows={rows}
      placeholder={placeholder}
      aria-label={t('action.editText')}
      spellCheck={false}
      className="fs-inline-input nodrag nopan nowheel"
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={commit}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    />
  );
}
