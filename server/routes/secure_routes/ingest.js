import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { SERVER_DIR } from '../../config/index.js';
import { loadConfig } from '../../models/Settings.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { startIngestJob } from '../../services/ingest.js';
import { normalizeImport } from '../../services/sources.js';
import { fetchTeamsDocuments } from '../../services/teams.js';
import { handle, httpError } from '../../services/errors.js';
import { userLabel } from './validate.js';

/** Importazioni (operator): avviano un job asincrono e ne restituiscono lo stato iniziale. */
const router = express.Router();
router.use(requireRole('operator'));

router.post('/sample', handle(async (req, res) => {
  const content = fs.readFileSync(path.join(SERVER_DIR, 'sample', 'teams-export.json'), 'utf8');
  const docs = normalizeImport(content, 'teams-export.json');
  res.json(await startIngestJob('Dati di esempio', async () => docs, { user: userLabel(req) }));
}));

// { files: [{ name, content }] }
router.post('/files', handle(async (req, res) => {
  const files = req.body?.files || [];
  const docs = [];
  for (const f of files) {
    try {
      docs.push(...normalizeImport(f.content, f.name));
    } catch (err) {
      throw httpError(400, `${f.name}: ${err.message}`);
    }
  }
  if (!docs.length) throw httpError(400, 'Nessun documento trovato nei file');
  res.json(await startIngestJob(`File: ${files.map((f) => f.name).join(', ')}`, async () => docs, { user: userLabel(req) }));
}));

// { token?, teamFilter?, maxThreadsPerChannel?, sinceDays? }
router.post('/teams', handle(async (req, res) => {
  const { token, teamFilter, maxThreadsPerChannel, sinceDays } = req.body || {};
  const { teams } = await loadConfig();
  if (!token && !(teams.tenantId && teams.clientId && teams.clientSecret)) {
    throw httpError(400, 'Fornisci un access token oppure configura Tenant ID e Client ID e imposta TEAMS_CLIENT_SECRET.');
  }
  res.json(await startIngestJob('Microsoft Teams', (log) => fetchTeamsDocuments({
    ...teams, token, teamFilter, maxThreadsPerChannel, sinceDays, log,
  }), { user: userLabel(req) }));
}));

export default router;
