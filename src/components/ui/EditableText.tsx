import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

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

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.focus();
    element.select();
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
      aria-label="Editar texto"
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
