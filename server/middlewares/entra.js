import { createVerifier, LOCAL_USER, principalFromClaims } from '../auth/index.js';
import { httpError } from '../services/errors.js';

/**
 * Bearer token Entra ID obbligatorio: dopo la verifica, req.tokenData contiene i claim e
 * req.user il principal con il ruolo dell'app. Con AUTH_MODE=none l'utente è quello locale.
 */
export function entraAuthenticate(cfg, { jwks } = {}) {
  if (cfg.mode !== 'entra') {
    return (req, res, next) => {
      req.user = LOCAL_USER;
      next();
    };
  }
  const verify = createVerifier(cfg, { jwks });
  return async (req, res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
    if (!match) {
      res.set('WWW-Authenticate', 'Bearer');
      return next(httpError(401, 'Autenticazione richiesta'));
    }
    try {
      req.tokenData = await verify(match[1]);
    } catch {
      res.set('WWW-Authenticate', 'Bearer error="invalid_token"');
      return next(httpError(401, 'Token mancante, non valido o scaduto'));
    }
    req.user = principalFromClaims(req.tokenData, cfg);
    return next();
  };
}
