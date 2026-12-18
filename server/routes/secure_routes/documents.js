import express from 'express';
import { getDocument, getDocuments, removeDocument } from '../../models/Graph.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { handle, httpError } from '../../services/errors.js';
import { idList } from './validate.js';

/** Fonti (thread): metadati in blocco, testo su richiesta. */
const router = express.Router();

router.post('/lookup', handle(async (req, res) => {
  res.json({ documents: await getDocuments(idList(req.body?.ids)) });
}));

router.get('/:id', handle(async (req, res) => res.json(await getDocument(req.params.id))));

// Rimuove il documento e la sua estrazione.
router.delete('/:id', requireRole('operator'), handle(async (req, res) => {
  if (!(await removeDocument(req.params.id))) throw httpError(404, 'Documento non trovato');
  res.json({ ok: true });
}));

export default router;
