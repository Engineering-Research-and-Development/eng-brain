import express from 'express';
import { requireRole } from '../../middlewares/requireRole.js';
import { cancelJob, getActiveJob, getJob } from '../../services/ingest.js';
import { handle, httpError } from '../../services/errors.js';

/** Stato delle importazioni (da qualsiasi istanza del server). */
const router = express.Router();

router.get('/active', handle(async (req, res) => res.json(await getActiveJob())));

router.get('/:id', handle(async (req, res) => {
  const job = await getJob(req.params.id);
  if (!job) throw httpError(404, 'Job non trovato');
  res.json(job);
}));

router.post('/:id/cancel', requireRole('operator'), handle(async (req, res) => {
  res.json({ ok: await cancelJob(req.params.id) });
}));

export default router;
