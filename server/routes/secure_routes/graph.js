import express from 'express';
import { getGraph, getSubgraph, neighborhood, shortestPath, clearGraph } from '../../models/Graph.js';
import { clearIndex } from '../../models/Embedding.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { handle, httpError } from '../../services/errors.js';
import { idList } from './validate.js';

/** Grafo: vista (anche parziale), caricamento su richiesta, percorsi e vicinati. */
const router = express.Router();

// Le entità più collegate fino a ?limit= (default GRAPH_MAX_NODES); meta riporta i totali.
router.get('/', handle(async (req, res) => {
  res.json(await getGraph({ limit: Number(req.query.limit) || undefined }));
}));

// Entità richieste (con hops = 1 anche i vicini) e relazioni incidenti.
router.post('/subgraph', handle(async (req, res) => {
  res.json(await getSubgraph(idList(req.body?.ids), { hops: req.body?.hops === 1 ? 1 : 0 }));
}));

router.get('/path', handle(async (req, res) => {
  const { from, to } = req.query;
  if (!from || !to) throw httpError(400, 'Parametri from e to obbligatori');
  res.json({ from, to, result: await shortestPath(String(from), String(to)) });
}));

router.get('/neighborhood/:id', handle(async (req, res) => {
  res.json({ ids: await neighborhood(req.params.id, Number(req.query.hops) || 1) });
}));

// Svuota documenti, entità e correzioni (la configurazione resta).
router.delete('/', requireRole('admin'), handle(async (req, res) => {
  await clearGraph();
  await clearIndex();
  res.json({ ok: true });
}));

export default router;
