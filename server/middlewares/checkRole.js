import { httpError } from '../services/errors.js';

/**
 * Con Entra ID: se AUTH_READER_ROLE è impostato, serve quel ruolo applicativo (o un ruolo
 * operator/admin) per usare l'app. Senza, basta appartenere al tenant.
 */
export const checkRole = (cfg) => (req, res, next) => {
  if (cfg.mode !== 'entra' || !cfg.readerRole) return next();
  const roles = req.tokenData?.roles || [];
  if (roles.includes(cfg.readerRole) || req.user?.role !== 'viewer') return next();
  return next(httpError(403, 'Accesso negato: non hai i permessi per usare EngBrain'));
};
