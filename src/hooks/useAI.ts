import { useEffect, useState } from 'react';
import type { Language } from '@/types/flow';
import type { MessageKey } from '@/lib/i18n';

export interface AIStatus {
  enabled: boolean;
  requiresCode: boolean;
  model: string;
}

const ENDPOINT = '/api/generate';
let statusPromise: Promise<AIStatus> | null = null;

function fetchStatus(): Promise<AIStatus> {
  statusPromise ??= fetch(ENDPOINT, { method: 'GET', headers: { Accept: 'application/json' } })
    .then(async (response) => {
      if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) {
        return { enabled: false, requiresCode: false, model: '' };
      }
      const data = (await response.json()) as Partial<AIStatus>;
      return { enabled: data.enabled === true, requiresCode: data.requiresCode === true, model: String(data.model ?? '') };
    })
    .catch(() => ({ enabled: false, requiresCode: false, model: '' }));
  return statusPromise;
}

/** Estado de la IA (solo existe al desplegar en Vercel con OPENROUTER_API_KEY). */
export function useAIStatus(): AIStatus | null {
  const [status, setStatus] = useState<AIStatus | null>(null);
  useEffect(() => {
    let alive = true;
    void fetchStatus().then((value) => {
      if (alive) setStatus(value);
    });
    return () => {
      alive = false;
    };
  }, []);
  return status;
}

export class AIError extends Error {
  readonly key: MessageKey;
  constructor(key: MessageKey) {
    super(key);
    this.key = key;
  }
}

const ERROR_KEYS: Record<string, MessageKey> = {
  not_configured: 'ai.error.notConfigured',
  unauthorized: 'ai.error.unauthorized',
  bad_prompt: 'ai.error.badPrompt',
  provider_auth: 'ai.error.providerAuth',
  provider_credits: 'ai.error.credits',
  rate_limited: 'ai.error.rateLimited',
  no_diagram: 'ai.error.noDiagram',
  timeout: 'ai.error.timeout',
};

export async function generateDiagram(prompt: string, language: Language, accessCode: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, language, accessCode }),
    });
  } catch {
    throw new AIError('ai.error.network');
  }
  const data = (await response.json().catch(() => ({}))) as { code?: string; error?: string };
  if (!response.ok || !data.code) throw new AIError(ERROR_KEYS[data.error ?? ''] ?? 'ai.error.generic');
  return data.code;
}
