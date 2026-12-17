import { useCallback } from 'react';
import { useFlowStore } from '@/store/flowStore';
import { translate, translateMessage, type Message, type MessageKey, type MessageParams } from '@/lib/i18n';

export type TranslateFn = (key: MessageKey, params?: MessageParams) => string;

/** Traducción reactiva: el componente se vuelve a pintar al cambiar el idioma. */
export function useT(): TranslateFn {
  const language = useFlowStore((state) => state.language);
  return useCallback((key: MessageKey, params?: MessageParams) => translate(language, key, params), [language]);
}

export function useTranslateMessage(): (message: Message) => string {
  const language = useFlowStore((state) => state.language);
  return useCallback((message: Message) => translateMessage(language, message), [language]);
}

/** Traducción puntual fuera de componentes (avisos, exportaciones). */
export function tNow(key: MessageKey, params?: MessageParams): string {
  return translate(useFlowStore.getState().language, key, params);
}
