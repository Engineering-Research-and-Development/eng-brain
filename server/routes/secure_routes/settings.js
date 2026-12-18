import express from 'express';
import { ENTITY_TYPES } from '../../models/Graph.js';
import { loadConfig, publicConfig, saveConfig } from '../../models/Settings.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { chat, listModels } from '../../services/llm.js';
import { handle } from '../../services/errors.js';

/** Impostazioni: lettura per tutti (senza segreti), modifica e prove LLM per admin. */
const router = express.Router();

// Config LLM salvata più quella (eventualmente non salvata) del form. L'API key viene solo dall'ambiente.
async function llmFromBody(body) {
  const saved = (await loadConfig()).llm;
  return { ...saved, ...(body || {}), apiKey: saved.apiKey };
}

router.get('/', handle(async (req, res) => {
  res.json({ ...publicConfig(await loadConfig()), entityTypes: ENTITY_TYPES });
}));

router.put('/', requireRole('admin'), handle(async (req, res) => {
  res.json(publicConfig(await saveConfig(req.body || {})));
}));

router.post('/llm/models', requireRole('admin'), handle(async (req, res) => {
  res.json({ models: await listModels(await llmFromBody(req.body)) });
}));

router.post('/llm/test', requireRole('admin'), handle(async (req, res) => {
  const llm = await llmFromBody(req.body);
  const t0 = Date.now();
  const reply = await chat(llm, [{ role: 'user', content: 'Rispondi solo con la parola: OK' }]);
  res.json({ ok: true, reply: reply.slice(0, 200), ms: Date.now() - t0 });
}));

export default router;
