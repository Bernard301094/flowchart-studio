import type { Language } from '@/types/flow';
import { es } from './es';
import { pt } from './pt';
import { en } from './en';

export type MessageKey = keyof typeof es;
export type MessageParams = Record<string, string | number>;

/** Mensaje traducible: se guarda la clave y se traduce al mostrarlo (cambia con el idioma). */
export interface Message {
  key: MessageKey;
  params?: MessageParams;
}

export type Dictionary = Record<MessageKey, string>;

const DICTIONARIES: Record<Language, Dictionary> = { es, pt, en };

export function translate(language: Language, key: MessageKey, params?: MessageParams): string {
  const template = DICTIONARIES[language][key] ?? es[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] !== undefined ? String(params[name]) : match,
  );
}

export function translateMessage(language: Language, message: Message): string {
  return translate(language, message.key, message.params);
}

export function msg(key: MessageKey, params?: MessageParams): Message {
  return params ? { key, params } : { key };
}

export function detectLanguage(): Language {
  try {
    const preferred = (navigator.languages?.[0] ?? navigator.language ?? 'es').toLowerCase();
    if (preferred.startsWith('pt')) return 'pt';
    if (preferred.startsWith('en')) return 'en';
    return 'es';
  } catch {
    return 'es';
  }
}

/** Normaliza para búsquedas: minúsculas y sin tildes. */
export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
