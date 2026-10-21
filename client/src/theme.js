import { useEffect, useState } from 'react';
import { usePref } from './prefs.js';

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

/** mode: 'light' | 'dark' | 'system'; resolved: 'light' | 'dark' */
export function useTheme() {
  const [mode, setMode] = usePref('theme', 'system');
  const [systemDark, setSystemDark] = useState(() => media().matches);

  useEffect(() => {
    const mq = media();
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolved = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.style.colorScheme = resolved;
  }, [resolved]);

  return { mode, setMode, resolved };
}
