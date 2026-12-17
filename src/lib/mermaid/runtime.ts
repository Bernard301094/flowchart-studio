import type { Mermaid } from 'mermaid';
import type { CodeError, ThemeMode } from '@/types/flow';
import { msg } from '@/lib/i18n';

/**
 * Mermaid pesa varios MB: se carga bajo demanda la primera vez que hace falta validar o renderizar.
 */
let mermaidPromise: Promise<Mermaid> | null = null;
let currentTheme: ThemeMode | null = null;
let renderCounter = 0;

async function loadMermaid(theme: ThemeMode): Promise<Mermaid> {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((module) => module.default);
  }
  let mermaid: Mermaid;
  try {
    mermaid = await mermaidPromise;
  } catch (error) {
    mermaidPromise = null;
    throw error;
  }
  if (currentTheme !== theme) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: theme === 'dark' ? 'dark' : 'default',
      flowchart: { htmlLabels: true, curve: 'basis' },
    });
    currentTheme = theme;
  }
  return mermaid;
}

/** Extrae la línea y un fragmento del error lanzado por el parser de Mermaid. */
export function describeMermaidError(error: unknown): CodeError {
  const raw = error instanceof Error ? error.message : String(error);
  const hash = (error as { hash?: { loc?: { first_line?: number }; line?: number } } | null)?.hash;
  let line: number | null = null;
  if (typeof hash?.loc?.first_line === 'number') line = hash.loc.first_line;
  else if (typeof hash?.line === 'number') line = hash.line + 1;
  else {
    const match = /line\s+(\d+)/i.exec(raw);
    if (match) line = Number(match[1]);
  }
  const lines = raw.split('\n').map((text) => text.trimEnd());
  const header = lines[0] ?? '';
  if (header.startsWith('Parse error') || header.startsWith('Lexical error')) {
    const rawSnippet = (lines[1] ?? '').replace(/^\.\.\./, '').trim();
    const near = rawSnippet.length > 32 ? `…${rawSnippet.slice(-32)}` : rawSnippet;
    return { msg: msg('parse.mermaidSyntax', { line: line ?? '?', near }), line };
  }
  return { msg: msg('parse.generic', { message: header }), line };
}

/** Valida el código con el parser oficial de Mermaid. Devuelve null si es válido. */
export async function validateWithMermaid(code: string, theme: ThemeMode): Promise<CodeError | null> {
  let mermaid: Mermaid;
  try {
    mermaid = await loadMermaid(theme);
  } catch (error) {
    // Si Mermaid no se puede cargar (p. ej. sin conexión), el parser propio sigue validando la estructura.
    mermaidPromise = null;
    console.warn('[flowchart-studio] Mermaid no disponible; se valida solo con el parser interno.', error);
    return null;
  }
  try {
    await mermaid.parse(code);
    return null;
  } catch (error) {
    return describeMermaidError(error);
  }
}

/** Renderiza el código con Mermaid y devuelve el SVG vectorial (para exportar "SVG Mermaid"). */
export async function renderMermaidSvg(code: string, theme: ThemeMode): Promise<string> {
  const mermaid = await loadMermaid(theme);
  renderCounter += 1;
  const { svg } = await mermaid.render(`fs-mermaid-export-${renderCounter}`, code);
  return svg;
}
