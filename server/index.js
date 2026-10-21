import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { loadConfig, publicConfig, saveConfig, SERVER_DIR } from './config.js';
import { chat, listModels } from './llm.js';
import {
  clearGraph, deleteNode, editNode, ENTITY_TYPES, exportStore, getGraph, importStore, mergeNodes, removeDocument,
} from './graphStore.js';
import { clearIndex, indexStatus } from './embeddings.js';
import { toGraphML } from './exporters.js';
import { cancelJob, getActiveJob, getJob, startIngestJob } from './jobs.js';
import { normalizeImport } from './sources.js';
import { fetchTeamsDocuments } from './teams.js';
import { askGraph } from './ask.js';

const PORT = Number(process.env.PORT || 3001);
// Di default solo localhost: l'app non ha autenticazione. HOST=0.0.0.0 per esporla in rete.
const HOST = process.env.HOST || '127.0.0.1';
const app = express();
app.use(express.json({ limit: '100mb' }));

const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((err) => {
  res.status(err.httpStatus || 500).json({ error: err.message });
});

// I campi segreti vuoti nel body significano "non modificare".
function withSecrets(patch) {
  const next = structuredClone(patch);
  if (next.llm && !next.llm.apiKey && !next.llm.clearApiKey) delete next.llm.apiKey;
  if (next.llm) delete next.llm.clearApiKey;
  if (next.teams && !next.teams.clientSecret) delete next.teams.clientSecret;
  delete next.llm?.hasApiKey;
  delete next.teams?.hasClientSecret;
  return next;
}

// Unisce la config LLM salvata con quella (eventualmente non salvata) inviata dal form.
function llmFromBody(body) {
  const saved = loadConfig().llm;
  const llm = { ...saved, ...(body || {}) };
  if (!body?.apiKey) llm.apiKey = saved.apiKey;
  return llm;
}

// ---- Config & LLM ----
app.get('/api/config', (req, res) => res.json({ ...publicConfig(), entityTypes: ENTITY_TYPES }));

app.put('/api/config', (req, res) => {
  const cfg = saveConfig(withSecrets(req.body));
  res.json(publicConfig(cfg));
});

app.post('/api/llm/models', wrap(async (req, res) => {
  res.json({ models: await listModels(llmFromBody(req.body)) });
}));

app.post('/api/llm/test', wrap(async (req, res) => {
  const llm = llmFromBody(req.body);
  const t0 = Date.now();
  const reply = await chat(llm, [{ role: 'user', content: 'Rispondi solo con la parola: OK' }]);
  res.json({ ok: true, reply: reply.slice(0, 200), ms: Date.now() - t0 });
}));

// ---- Grafo ----
app.get('/api/graph', (req, res) => res.json(getGraph()));
app.delete('/api/graph', (req, res) => {
  clearGraph();
  clearIndex();
  res.json({ ok: true });
});

// ---- Modifiche manuali ----
app.patch('/api/entities/:id', wrap(async (req, res) => {
  res.json(editNode(req.params.id, { name: req.body.name, type: req.body.type }));
}));
app.post('/api/entities/:id/merge', wrap(async (req, res) => {
  res.json(mergeNodes(req.params.id, req.body.into));
}));
app.delete('/api/entities/:id', wrap(async (req, res) => {
  deleteNode(req.params.id);
  res.json({ ok: true });
}));
app.delete('/api/documents/:id', (req, res) => {
  const ok = removeDocument(req.params.id);
  return ok ? res.json({ ok }) : res.status(404).json({ error: 'Documento non trovato' });
});

// ---- Backup ed export ----
const stamp = () => new Date().toISOString().slice(0, 10);
app.get('/api/export/backup', (req, res) => {
  res.setHeader('Content-Disposition', `attachment; filename="engbrain-backup-${stamp()}.json"`);
  res.json(exportStore());
});
app.get('/api/export/graphml', (req, res) => {
  res.setHeader('Content-Type', 'application/graphml+xml; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="engbrain-${stamp()}.graphml"`);
  res.send(toGraphML(getGraph()));
});
app.post('/api/import/backup', wrap(async (req, res) => {
  try {
    const documents = importStore(req.body);
    clearIndex();
    res.json({ ok: true, documents });
  } catch (err) {
    err.httpStatus = 400;
    throw err;
  }
}));

// ---- Indice semantico ----
app.get('/api/embeddings/status', (req, res) => res.json(indexStatus(loadConfig())));
app.post('/api/embeddings/reindex', wrap(async (req, res) => {
  res.json(startIngestJob('Indice semantico', async () => []));
}));

// ---- Importazione ----
app.post('/api/ingest/sample', wrap(async (req, res) => {
  const content = fs.readFileSync(path.join(SERVER_DIR, 'sample', 'teams-export.json'), 'utf8');
  const docs = normalizeImport(content, 'teams-export.json');
  res.json(startIngestJob('Dati di esempio', async () => docs));
}));

app.post('/api/ingest/files', wrap(async (req, res) => {
  const files = req.body.files || [];
  const docs = [];
  for (const f of files) {
    try {
      docs.push(...normalizeImport(f.content, f.name));
    } catch (err) {
      err.httpStatus = 400;
      err.message = `${f.name}: ${err.message}`;
      throw err;
    }
  }
  if (!docs.length) return res.status(400).json({ error: 'Nessun documento trovato nei file' });
  res.json(startIngestJob(`File: ${files.map((f) => f.name).join(', ')}`, async () => docs));
}));

app.post('/api/ingest/teams', wrap(async (req, res) => {
  const { token, teamFilter, maxThreadsPerChannel, sinceDays } = req.body;
  const teams = loadConfig().teams;
  if (!token && !(teams.tenantId && teams.clientId && teams.clientSecret)) {
    return res.status(400).json({ error: 'Fornisci un access token oppure configura Tenant ID, Client ID e Client Secret.' });
  }
  res.json(startIngestJob('Microsoft Teams', (log) => fetchTeamsDocuments({
    ...teams, token, teamFilter, maxThreadsPerChannel, sinceDays, log,
  })));
}));

app.get('/api/jobs/active', (req, res) => res.json(getActiveJob()));
app.get('/api/jobs/:id', (req, res) => {
  const job = getJob(req.params.id);
  return job ? res.json(job) : res.status(404).json({ error: 'Job non trovato' });
});
app.post('/api/jobs/:id/cancel', (req, res) => res.json({ ok: cancelJob(req.params.id) }));

// ---- Domande ----
app.post('/api/ask', wrap(async (req, res) => {
  if (!req.body.question?.trim()) return res.status(400).json({ error: 'Domanda vuota' });
  res.json(await askGraph(req.body.question, loadConfig()));
}));

// ---- Frontend buildato (npm run build && npm start) ----
const dist = path.join(SERVER_DIR, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, HOST, () => console.log(`EngBrain server su http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`));
