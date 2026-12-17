import type { StateStorage } from 'zustand/middleware';

/**
 * localStorage con escritura diferida: durante un arrastre el store cambia decenas de veces por segundo
 * y serializar en cada fotograma bloquearía la interfaz. Se escribe como mucho cada 400 ms y siempre
 * al ocultar o cerrar la pestaña.
 */
const WRITE_DELAY_MS = 400;
const pending = new Map<string, string>();
let timer: ReturnType<typeof setTimeout> | null = null;

function getLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function flushStorage(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  const storage = getLocalStorage();
  if (!storage) {
    pending.clear();
    return;
  }
  for (const [key, value] of pending) {
    try {
      storage.setItem(key, value);
    } catch (error) {
      console.warn('[flowchart-studio] No se pudo guardar en localStorage:', error);
    }
  }
  pending.clear();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushStorage);
  window.addEventListener('beforeunload', flushStorage);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushStorage();
  });
}

export const debouncedLocalStorage: StateStorage = {
  getItem: (key) => {
    if (pending.has(key)) return pending.get(key) ?? null;
    try {
      return getLocalStorage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    pending.set(key, value);
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(flushStorage, WRITE_DELAY_MS);
  },
  removeItem: (key) => {
    pending.delete(key);
    try {
      getLocalStorage()?.removeItem(key);
    } catch {
      /* almacenamiento no disponible (modo privado estricto): no hay nada que borrar */
    }
  },
};
