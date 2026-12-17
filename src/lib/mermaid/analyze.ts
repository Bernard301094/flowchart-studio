import type { CodeError, ThemeMode } from '@/types/flow';
import { msg } from '@/lib/i18n';
import { MermaidSyntaxError, parseMermaid, type ParsedGraph } from './parse';
import { validateWithMermaid } from './runtime';

export type CodeAnalysis = { ok: true; parsed: ParsedGraph } | { ok: false; error: CodeError };

function toCodeError(error: unknown): CodeError {
  if (error instanceof MermaidSyntaxError) return { msg: error.msg, line: error.line };
  return { msg: msg('parse.generic', { message: error instanceof Error ? error.message : String(error) }), line: null };
}

/**
 * Valida el código en dos capas:
 * 1. Parser oficial de Mermaid: garantiza que el código es Mermaid válido.
 * 2. Parser propio: construye el grafo y da mensajes claros y traducibles.
 * Si ambos fallan se muestra el mensaje propio (más legible); si solo falla el propio,
 * el código es Mermaid válido pero usa algo que el lienzo no puede representar.
 */
export async function analyzeMermaidCode(code: string, theme: ThemeMode): Promise<CodeAnalysis> {
  let parsed: ParsedGraph | null = null;
  let ownError: CodeError | null = null;
  try {
    parsed = parseMermaid(code);
  } catch (error) {
    ownError = toCodeError(error);
  }

  const mermaidError = await validateWithMermaid(code, theme);
  if (mermaidError) return { ok: false, error: ownError ?? mermaidError };
  if (ownError || !parsed) {
    return {
      ok: false,
      error: { msg: msg('parse.notRepresentable'), ...(ownError ? { cause: ownError.msg } : {}), line: ownError?.line ?? null },
    };
  }
  return { ok: true, parsed };
}
