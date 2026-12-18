import express from 'express';
import { clientConfig } from '../../auth/index.js';
import { read } from '../../db/index.js';

/** Route pubbliche: nessun token richiesto. */
export default function basicRoutes({ authConfig }) {
  const router = express.Router();

  /** Come il browser deve fare login: Entra ID (con client, authority e scope) o nessun login. */
  router.get('/config', (req, res) => res.json(clientConfig(authConfig)));

  router.get('/health', async (req, res) => {
    try {
      await read('RETURN 1 AS ok');
      res.json({ status: 'ok', database: 'up' });
    } catch (error) {
      res.status(503).json({ status: 'unavailable', database: 'down', error: error.message });
    }
  });

  return router;
}
