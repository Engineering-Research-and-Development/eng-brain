import express from 'express';
import { deleteNode, editNode, mergeNodes, searchEntities } from '../../models/Graph.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { handle } from '../../services/errors.js';

/** Entità: ricerca su tutto il grafo e correzioni manuali (operator). */
const router = express.Router();

router.get('/search', handle(async (req, res) => {
  const nodes = await searchEntities(String(req.query.q || ''), {
    limit: Number(req.query.limit) || 50,
    exclude: req.query.exclude ? String(req.query.exclude) : undefined,
  });
  res.json({ nodes });
}));

// Rinomina / cambio tipo: { name?, type? }
router.patch('/:id', requireRole('operator'), handle(async (req, res) => {
  res.json(await editNode(req.params.id, { name: req.body?.name, type: req.body?.type }));
}));

// Unisce l'entità in un'altra: { into }
router.post('/:id/merge', requireRole('operator'), handle(async (req, res) => {
  res.json(await mergeNodes(req.params.id, req.body?.into));
}));

// Elimina l'entità, anche dalle importazioni future.
router.delete('/:id', requireRole('operator'), handle(async (req, res) => {
  await deleteNode(req.params.id);
  res.json({ ok: true });
}));

export default router;
