import express from 'express';
import { entraAuthenticate } from '../middlewares/entra.js';
import { checkRole } from '../middlewares/checkRole.js';
import { audit } from '../middlewares/audit.js';
import basicRoutes from './basic_routes/index.js';
import secureRoutes from './secure_routes/index.js';

/**
 * /basic → pubbliche (configurazione del login, stato del servizio)
 * /auth  → bearer token Entra ID obbligatorio (o utente locale con AUTH_MODE=none)
 *
 * @param {{ authConfig: object, jwks?: object }} options  jwks solo per i test
 */
export default function routes({ authConfig, jwks }) {
  const router = express.Router();
  router.use('/basic', basicRoutes({ authConfig }));
  router.use('/auth', entraAuthenticate(authConfig, { jwks }), checkRole(authConfig), audit, secureRoutes());
  return router;
}
