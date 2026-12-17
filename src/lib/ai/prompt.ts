/**
 * Instrucciones y utilidades para generar diagramas con IA. Este módulo lo usa la función serverless
 * (api/generate.ts), por eso no importa nada con el alias "@".
 */

export const MAX_PROMPT_LENGTH = 2000;

const LANGUAGE_NAMES: Record<string, string> = { es: 'Spanish', pt: 'Portuguese (Brazil)', en: 'English' };

export function buildSystemPrompt(language: string): string {
  const languageName = LANGUAGE_NAMES[language] ?? 'Spanish';
  return [
    'You convert process descriptions into Mermaid flowchart code for a visual editor.',
    'Reply with ONLY the Mermaid code inside a single ```mermaid code block. No explanations.',
    'Rules:',
    '- Start with "flowchart TD" (or "flowchart LR" for wide, sequential processes).',
    '- Node ids: short alphanumeric (A, B, C1...). Never use the word "end" as an id.',
    '- Classic shapes: A([Start/End]), B[Process], C{Decision?}, D[/Input or output/], E[(Database)], F[[Subprocess]], G{{Preparation}}.',
    '- Extra shapes with A@{ shape: NAME, label: "Text" } where NAME is one of: doc, docs, delay, manual-input, trap-t, notch-pent, lin-cyl, h-cyl, win-pane, curv-trap, tri, fork, sm-circ, fr-circ, brace, bolt, card, cross-circ.',
    '- Label decision branches: C -->|Yes| D and C -->|No| E.',
    '- Use subgraph ID [Title] ... end to group related steps or actors (swimlanes).',
    '- Do not use style, classDef, class, linkStyle, click or comments.',
    '- Wrap labels containing parentheses, quotes or symbols in double quotes.',
    '- Keep it between 4 and 40 nodes, covering every branch so the flow is complete.',
    `- Write every label in ${languageName}.`,
  ].join('\n');
}

/** Extrae el código Mermaid de la respuesta del modelo (con o sin bloque de código). */
export function extractMermaid(content: string): string | null {
  const fenced = /```(?:mermaid)?\s*\n([\s\S]*?)```/i.exec(content);
  const raw = (fenced?.[1] ?? content).trim();
  const start = raw.search(/^(flowchart|graph)\b/m);
  if (start === -1) return null;
  return `${raw.slice(start).trim()}\n`;
}
