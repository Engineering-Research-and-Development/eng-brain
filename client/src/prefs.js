// Preferenze per-utente salvate nel browser (tema, vista, pannelli). Ogni accesso è protetto:
// in finestre private o con storage bloccato l'app funziona comunque con i default.
import { useEffect, useState } from 'react';

export function usePref(key, initial) {
  const storageKey = `engbrain.${key}`;
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw === null ? initial : JSON.parse(raw);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      /* storage non disponibile */
    }
  }, [storageKey, value]);
  return [value, setValue];
}
