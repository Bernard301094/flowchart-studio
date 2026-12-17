/**
 * Función serverless de Vercel: genera un diagrama Mermaid a partir de una descripción usando OpenRouter.
 *
 * Variables de entorno (Vercel → Settings → Environment Variables):
 * - OPENROUTER_API_KEY  (obligatoria) clave de https://openrouter.ai/keys
 * - OPENROUTER_MODEL    (opcional) modelo, p. ej. "anthropic/claude-sonnet-4.5"
 * - AI_ACCESS_CODE      (opcional) si se define, el cliente debe enviarlo; evita que terceros gasten tu saldo
 */
import { buildSystemPrompt, extractMermaid, MAX_PROMPT_LENGTH } from '../src/lib/ai/prompt.js';

const DEFAULT_MODEL = 'anthropic/claude-sonnet-4.5';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const TIMEOUT_MS = 55_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function config() {
  return {
    apiKey: process.env.OPENROUTER_API_KEY?.trim() ?? '',
    model: process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL,
    accessCode: process.env.AI_ACCESS_CODE?.trim() ?? '',
  };
}

/** Indica al cliente si la IA está disponible (sin revelar la clave). */
export function GET(): Response {
  const { apiKey, model, accessCode } = config();
  return json({ enabled: apiKey.length > 0, requiresCode: accessCode.length > 0, model });
}

interface GenerateBody {
  prompt?: unknown;
  language?: unknown;
  accessCode?: unknown;
}

export async function POST(request: Request): Promise<Response> {
  const { apiKey, model, accessCode } = config();
  if (!apiKey) return json({ error: 'not_configured' }, 503);

  let body: GenerateBody;
  try {
    body = (await request.json()) as GenerateBody;
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const language = typeof body.language === 'string' ? body.language : 'es';
  if (prompt.length < 3 || prompt.length > MAX_PROMPT_LENGTH) return json({ error: 'bad_prompt' }, 400);
  if (accessCode && body.accessCode !== accessCode) return json({ error: 'unauthorized' }, 401);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(OPENROUTER_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': request.headers.get('origin') ?? 'https://flowchart-studio.vercel.app',
        'X-Title': 'Flowchart Studio',
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 2500,
        messages: [
          { role: 'system', content: buildSystemPrompt(language) },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (response.status === 401 || response.status === 403) return json({ error: 'provider_auth' }, 502);
    if (response.status === 402) return json({ error: 'provider_credits' }, 502);
    if (response.status === 429) return json({ error: 'rate_limited' }, 429);
    if (!response.ok) return json({ error: 'provider_error', status: response.status }, 502);
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content ?? '';
    const code = extractMermaid(content);
    if (!code) return json({ error: 'no_diagram' }, 502);
    return json({ code, model });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return json({ error: aborted ? 'timeout' : 'network' }, 504);
  } finally {
    clearTimeout(timer);
  }
}
