import { httpError } from '../../services/errors.js';

const MAX_IDS = 5000;

/** Elenco di id dal body: array di stringhe, con un tetto per richiesta. */
export function idList(value) {
  if (!Array.isArray(value)) throw httpError(400, 'ids deve essere un elenco');
  if (value.length > MAX_IDS) throw httpError(400, `Al massimo ${MAX_IDS} ids per richiesta`);
  return value.map(String);
}

/** Autore leggibile per i job e il registro. */
export const userLabel = (req) => (req.user ? `${req.user.displayName || req.user.username} (${req.user.username})` : null);
