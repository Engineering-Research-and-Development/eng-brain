import express from 'express';
import { exportStore, getFullGraph, importStore } from '../../models/Graph.js';
import { clearIndex } from '../../models/Embedding.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { getActiveJob } from '../../services/ingest.js';
import { toGraphML } from '../../services/exporters.js';
import { handle, httpError } from '../../services/errors.js';

/** Backup JSON e ripristino (admin), export GraphML (tutti). */
const router = express.Router();
const stamp = () => new Date().toISOString().slice(0, 10);

router.get('/graphml', handle(async (req, res) => {
  const xml = toGraphML(await getFullGraph());
  res.setHeader('Content-Type', 'application/graphml+xml; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="engbrain-${stamp()}.graphml"`);
  res.send(xml);
}));

// Il backup contiene il testo dei thread: solo admin.
router.get('/backup', requireRole('admin'), handle(async (req, res) => {
  const store = await exportStore();
  res.setHeader('Content-Disposition', `attachment; filename="engbrain-backup-${stamp()}.json"`);
  res.json(store);
}));

// Sostituisce l'intero grafo con il contenuto del backup.
router.post('/restore', requireRole('admin'), handle(async (req, res) => {
  if ((await getActiveJob())?.status === 'running') throw httpError(409, 'Un\'importazione è in corso: riprova quando è terminata');
  let documents;
  try {
    documents = await importStore(req.body);
  } catch (err) {
    // Errori di formato del backup → 400; quelli di Neo4j (con code) restano 500.
    if (!err.code && !err.status) err.status = 400;
    throw err;
  }
  await clearIndex();
  res.json({ ok: true, documents });
}));

export default router;
