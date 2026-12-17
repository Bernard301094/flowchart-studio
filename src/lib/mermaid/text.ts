/**
 * Codificación de etiquetas entre el modelo del editor y la sintaxis Mermaid.
 * Mermaid usa entidades del tipo `#quot;` o `#35;` dentro del texto y `<br/>` para saltos de línea.
 */

const NAMED_ENTITIES: Record<string, string> = {
  quot: '"',
  amp: '&',
  lt: '<',
  gt: '>',
  nbsp: '\u00a0',
  apos: "'",
};

/** Caracteres que pueden ir sin comillas en una etiqueta de nodo o arista. */
const SAFE_UNQUOTED = /^[\p{L}\p{N} .,:!?¿¡'_+*=]+$/u;

/** Palabras que Mermaid interpreta como palabras clave si aparecen solas en una etiqueta sin comillas. */
const RESERVED_TEXT = /^(end|graph|flowchart|subgraph|style|class|classDef|click|linkStyle|direction)$/i;

export function encodeLabel(label: string): string {
  return label
    .replace(/#/g, '#35;')
    .replace(/"/g, '#quot;')
    .replace(/\|/g, '#124;')
    .replace(/\r?\n/g, '<br/>');
}

export function decodeLabel(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/#([a-zA-Z]+);/g, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

/** Devuelve el texto listo para escribir entre los delimitadores de una forma o de una arista. */
export function formatLabel(label: string): string {
  const trimmed = label.trim();
  if (trimmed === '') return '" "';
  if (SAFE_UNQUOTED.test(trimmed) && !RESERVED_TEXT.test(trimmed)) {
    return trimmed;
  }
  return `"${encodeLabel(trimmed)}"`;
}

/** Elimina comillas envolventes y decodifica entidades. */
export function readLabel(raw: string): string {
  let text = raw.trim();
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    text = text.slice(1, -1);
  } else if (text.length >= 2 && text.startsWith('`') && text.endsWith('`')) {
    // Etiquetas markdown de Mermaid: `"`texto`"` — se conserva el texto plano.
    text = text.slice(1, -1);
  }
  return decodeLabel(text).trim();
}

const VALID_ID = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED_ID = /^(end|graph|flowchart|subgraph|style|class|classDef|click|linkStyle|direction|default)$/i;

export function isValidMermaidId(id: string): boolean {
  return VALID_ID.test(id) && !RESERVED_ID.test(id);
}

/**
 * Asigna identificadores Mermaid válidos y únicos a los ids del editor.
 * Los ids ya válidos se conservan tal cual para que el ida y vuelta mantenga la identidad de los nodos.
 */
export function buildIdMap(ids: readonly string[]): Map<string, string> {
  const map = new Map<string, string>();
  const used = new Set<string>();
  for (const id of ids) {
    if (isValidMermaidId(id) && !used.has(id)) {
      map.set(id, id);
      used.add(id);
    }
  }
  for (const id of ids) {
    if (map.has(id)) continue;
    let base = id.replace(/[^A-Za-z0-9_]/g, '_');
    if (!/^[A-Za-z_]/.test(base)) base = `n_${base}`;
    if (RESERVED_ID.test(base)) base = `${base}_`;
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      candidate = `${base}_${suffix}`;
      suffix += 1;
    }
    map.set(id, candidate);
    used.add(candidate);
  }
  return map;
}
