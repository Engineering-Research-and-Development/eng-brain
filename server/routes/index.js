import express from 'express';
import routes from './routes.js';

/** /api → /api/v1/... (versione dell'API nel percorso). */
export default function apiRouter(options) {
  const router = express.Router();
  router.use('/v1', routes(options));
  return router;
}
