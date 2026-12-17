import { useEffect } from 'react';
import { useFlowStore } from '@/store/flowStore';

/** Aplica el tema al documento: clase `dark` para Tailwind y `color-scheme` para controles nativos. */
export function useThemeEffect(): void {
  const theme = useFlowStore((state) => state.theme);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
  }, [theme]);
}
