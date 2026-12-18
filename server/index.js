import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { loadConfig, publicConfig, saveConfig, SERVER_DIR } from './config.js';
import { closeDb, connect, initSchema, read } from './db.js';
import { chat, listModels } from './llm.js';
import {
  clearGraph, deleteNode, editNode, ENTITY_TYPES, exportStore, getGraph, importStore, mergeNodes, neighborhood,
  removeDocument, shortestPath,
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
  const status = err.httpStatus || 500;
  if (status >= 500) console.error(`${req.method} ${req.path}:`, err);
  res.status(status).json({ error: err.message });
});

// Unisce la config LLM salvata con quella (eventualmente non salvata) inviata dal form.
// L'API key viene sempre e solo dall'ambiente.
async function llmFromBody(body) {
  const saved = (await loadConfig()).llm;
  return { ...saved, ...(body || {}), apiKey: saved.apiKey };
}

// ---- Stato ----
app.get('/api/health', wrap(async (req, res) => {
  await read('RETURN 1 AS ok');
  res.json({ ok: true, database: 'up' });
}));

// ---- Config & LLM ----
app.get('/api/config', wrap(async (req, res) => {
  res.json({ ...publicConfig(await loadConfig()), entityTypes: ENTITY_TYPES });
}));

app.put('/api/config', wrap(async (req, res) => {
  res.json(publicConfig(await saveConfig(req.body)));
}));

app.post('/api/llm/models', wrap(async (req, res) => {
  res.json({ models: await listModels(await llmFromBody(req.body)) });
}));

app.post('/api/llm/test', wrap(async (req, res) => {
  const llm = await llmFromBody(req.body);
  const t0 = Date.now();
  const reply = await chat(llm, [{ role: 'user', content: 'Rispondi solo con la parola: OK' }]);
  res.json({ ok: true, reply: reply.slice(0, 200), ms: Date.now() - t0 });
}));

// ---- Grafo ----
app.get('/api/graph', wrap(async (req, res) => res.json(await getGraph())));
app.delete('/api/graph', wrap(async (req, res) => {
  await clearGraph();
  await clearIndex();
  res.json({ ok: true });
}));

app.get('/api/graph/path', wrap(async (req, res) => {
  const { from, to } = req.query;
  if (!from || !to) return res.status(400).json({ error: 'Parametri from e to obbligatori' });
  res.json({ from, to, result: await shortestPath(String(from), String(to)) });
}));
app.get('/api/graph/neighborhood/:id', wrap(async (req, res) => {
  res.json({ ids: await neighborhood(req.params.id, Number(req.query.hops) || 1) });
}));

// ---- Modifiche manuali ----
app.patch('/api/entities/:id', wrap(async (req, res) => {
  res.json(await editNode(req.params.id, { name: req.body.name, type: req.body.type }));
}));
app.post('/api/entities/:id/merge', wrap(async (req, res) => {
  res.json(await mergeNodes(req.params.id, req.body.into));
}));
app.delete('/api/entities/:id', wrap(async (req, res) => {
  await deleteNode(req.params.id);
  res.json({ ok: true });
}));
app.delete('/api/documents/:id', wrap(async (req, res) => {
  const ok = await removeDocument(req.params.id);
  return ok ? res.json({ ok }) : res.status(404).json({ error: 'Documento non trovato' });
}));

// ---- Backup ed export ----
const stamp = () => new Date().toISOString().slice(0, 10);
app.get('/api/export/backup', wrap(async (req, res) => {
  const store = await exportStore();
  res.setHeader('Content-Disposition', `attachment; filename="engbrain-backup-${stamp()}.json"`);
  res.json(store);
}));
app.get('/api/export/graphml', wrap(async (req, res) => {
  const xml = toGraphML(await getGraph());
  res.setHeader('Content-Type', 'application/graphml+xml; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="engbrain-${stamp()}.graphml"`);
  res.send(xml);
}));
app.post('/api/import/backup', wrap(async (req, res) => {
  if (getActiveJob()?.status === 'running') {
    return res.status(409).json({ error: 'Un\'importazione è in corso: riprova quando è terminata' });
  }
  let documents;
  try {
    documents = await importStore(req.body);
  } catch (err) {
    if (!err.code) err.httpStatus = 400; // errori di formato; quelli di Neo4j restano 500
    throw err;
  }
  await clearIndex();
  res.json({ ok: true, documents });
}));

// ---- Indice semantico ----
app.get('/api/embeddings/status', wrap(async (req, res) => res.json(await indexStatus(await loadConfig()))));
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
  const { teams } = await loadConfig();
  if (!token && !(teams.tenantId && teams.clientId && teams.clientSecret)) {
    return res.status(400).json({ error: 'Fornisci un access token oppure configura Tenant ID e Client ID e imposta TEAMS_CLIENT_SECRET.' });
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
  res.json(await askGraph(req.body.question, await loadConfig()));
}));

// ---- Frontend buildato (npm run build && npm start) ----
const dist = path.join(SERVER_DIR, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// ---- Avvio ----
try {
  await connect();
  await initSchema();
} catch (err) {
  console.error(`Impossibile collegarsi a Neo4j: ${err.message}`);
  console.error('Avvia il database con "docker compose up -d" e controlla NEO4J_URI / NEO4J_PASSWORD in .env');
  await closeDb();
  process.exit(1);
}

const server = app.listen(PORT, HOST, () => {
  console.log(`EngBrain server su http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT} (Neo4j ${process.env.NEO4J_URI || 'bolt://localhost:7687'})`);
});

const shutdown = (signal) => {
  console.log(`${signal}: chiusura in corso…`);
  server.close(() => closeDb().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
