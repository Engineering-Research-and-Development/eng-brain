import { httpError } from '../services/errors.js';

export const RANK = { viewer: 1, operator: 2, admin: 3 };

/**
 * Ruolo minimo per una route:
 *   viewer   legge il grafo, cerca, fa domande, esporta GraphML
 *   operator importa dati e corregge entità e fonti
 *   admin    configurazione, backup/ripristino, svuotamento, registro modifiche
 */
export const requireRole = (min) => (req, res, next) => {
  if (RANK[req.user?.role] >= RANK[min]) return next();
  return next(httpError(403, `Serve il ruolo '${min}'`));
};
