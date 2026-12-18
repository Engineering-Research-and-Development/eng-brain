import express from 'express';
import { indexStatus } from '../../models/Embedding.js';
import { loadConfig } from '../../models/Settings.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { startIngestJob } from '../../services/ingest.js';
import { handle } from '../../services/errors.js';
import { userLabel } from './validate.js';

/** Indice semantico: stato e ricostruzione (job). */
const router = express.Router();

router.get('/status', handle(async (req, res) => res.json(await indexStatus(await loadConfig()))));

router.post('/reindex', requireRole('operator'), handle(async (req, res) => {
  res.json(await startIngestJob('Indice semantico', async () => [], { user: userLabel(req) }));
}));

export default router;
