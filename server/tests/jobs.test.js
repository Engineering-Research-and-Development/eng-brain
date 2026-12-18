import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeDb, needsDb } from './helpers.js';
import { read, write } from '../db/index.js';
import * as jobs from '../services/ingest.js';
import { STALE_MS } from '../models/Job.js';

after(closeDb);

const waitFor = async (fn, ms = 10_000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('timeout');
    await new Promise((r) => setTimeout(r, 50));
  }
};
const reset = () => write('MATCH (n) WHERE n:Job OR n:Lock DETACH DELETE n');

test('un solo job alla volta; stato e autore persistiti su Neo4j', needsDb, async () => {
  await reset();
  let release;
  const gate = new Promise((r) => { release = r; });
  const job = await jobs.startIngestJob('Primo', async () => { await gate; return []; }, { user: 'Anna' });
  assert.equal(job.status, 'running');
  await assert.rejects(jobs.startIngestJob('Secondo', async () => []), (err) => err.status === 409);
  assert.equal((await jobs.getActiveJob()).id, job.id);

  release();
  const done = await waitFor(async () => {
    const j = await jobs.getJob(job.id);
    return j.status === 'completed' && j.finishedAt ? j : null;
  });
  assert.ok(done.log.some((l) => l.includes('Operazione completata')));
  const [{ j }] = await read('MATCH (j:Job {id: $id}) RETURN j {.*} AS j', { id: job.id });
  assert.equal(j.status, 'completed');
  assert.equal(j.startedBy, 'Anna');
  // Lock rilasciato: un nuovo job può partire.
  assert.equal(await jobs.getActiveJob(), null);
  const next = await jobs.startIngestJob('Terzo', async () => []);
  await waitFor(async () => (await jobs.getJob(next.id)).status === 'completed');
});

test('annullamento richiesto da un\'altra istanza (flag nel database)', needsDb, async () => {
  await reset();
  let release;
  const gate = new Promise((r) => { release = r; });
  const docs = [{ id: 'x1', title: 'X1', text: 'testo' }];
  const job = await jobs.startIngestJob('Da annullare', async () => { await gate; return docs; });
  // Simula un'altra istanza: scrive solo la richiesta su Neo4j.
  await write('MATCH (j:Job {id: $id}) SET j.cancelRequested = true', { id: job.id });
  await new Promise((r) => setTimeout(r, 1300)); // il job legge il flag al salvataggio periodico
  release();
  const end = await waitFor(async () => {
    const j = await jobs.getJob(job.id);
    return j.status !== 'running' && j.finishedAt ? j : null;
  });
  assert.equal(end.status, 'cancelled');
  assert.equal(end.done, 0, 'nessun documento elaborato dopo l\'annullamento');
});

test('lock di un\'istanza caduta: viene ripreso e il vecchio job risulta interrotto', needsDb, async () => {
  await reset();
  const old = Date.now() - STALE_MS - 5000;
  await write(`
    CREATE (:Job {id: 'orfano', label: 'Vecchio', status: 'running', heartbeat: $old, startedAt: '2026-01-01T00:00:00Z', log: []})
    CREATE (:Lock {id: 'ingest', jobId: 'orfano', heartbeat: $old})`, { old });
  assert.equal((await jobs.getJob('orfano')).status, 'interrupted', 'senza heartbeat appare interrotto');
  assert.equal(await jobs.getActiveJob(), null);

  const job = await jobs.startIngestJob('Nuovo', async () => []);
  await waitFor(async () => (await jobs.getJob(job.id)).status === 'completed');
  const [{ status }] = await read("MATCH (j:Job {id: 'orfano'}) RETURN j.status AS status");
  assert.equal(status, 'interrupted');
});

test('recoverJobs chiude i job orfani e rimuove lo storico vecchio', needsDb, async () => {
  await reset();
  await write(`
    CREATE (:Job {id: 'zombie', status: 'running', heartbeat: 0, startedAt: $recent})
    CREATE (:Job {id: 'antico', status: 'completed', startedAt: '2020-01-01T00:00:00Z'})`,
  { recent: new Date().toISOString() });
  await jobs.recoverJobs();
  const rows = await read('MATCH (j:Job) RETURN j.id AS id, j.status AS status ORDER BY id');
  assert.deepEqual(rows, [{ id: 'zombie', status: 'interrupted' }]);
});
