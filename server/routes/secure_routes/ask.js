import express from 'express';
import { loadConfig } from '../../models/Settings.js';
import { askGraph } from '../../services/ask.js';
import { handle, httpError } from '../../services/errors.js';

/** "Chiedi al grafo": { question } → risposta, entità citate e fonti. */
const router = express.Router();

router.post('/', handle(async (req, res) => {
  if (!req.body?.question?.trim()) throw httpError(400, 'Domanda vuota');
  res.json(await askGraph(req.body.question, await loadConfig()));
}));

export default router;
