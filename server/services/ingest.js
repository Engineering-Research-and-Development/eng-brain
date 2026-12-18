// Esecuzione delle importazioni. Lo stato è persistito da models/Job.js, così qualsiasi istanza
// può mostrarne l'avanzamento e ricevere l'annullamento. Un job rimasto "running" senza
// heartbeat (istanza riavviata o caduta) diventa "interrupted": basta rilanciare l'importazione,
// i documenti già elaborati vengono saltati.

import crypto from 'node:crypto';
import os from 'node:os';
import { loadConfig } from '../models/Settings.js';
import { documentStatuses, putDocument } from '../models/Graph.js';
import { isEnabled, updateIndex } from '../models/Embedding.js';
import * as Job from '../models/Job.js';
import { extractFromDocument } from './extract.js';
import { httpError } from './errors.js';

const FLUSH_MS = 1000;
const INSTANCE = `${os.hostname()}:${process.pid}`;

/** Job in esecuzione su QUESTA istanza (id → stato in memoria, più aggiornato del database). */
const local = new Map();

export async function getJob(id) {
  return local.has(id) ? Job.toPublic(local.get(id)) : Job.get(id);
}

export async function getActiveJob() {
  for (const job of local.values()) if (job.status === 'running') return Job.toPublic(job);
  return Job.getActive();
}

export async function cancelJob(id) {
  const job = local.get(id);
  if (job?.status === 'running') job.cancelled = true;
  return (await Job.requestCancel(id)) || Boolean(job);
}

export const recoverJobs = () => Job.recover();

/**
 * Avvia un'elaborazione asincrona in tre fasi:
 *  loading    → `loadDocs` (può essere async, es. download da Teams)
 *  extracting → estrazione LLM dei documenti nuovi o modificati
 *  indexing   → aggiornamento dell'indice semantico (se attivo)
 * `meta.user` (facoltativo) viene registrato come autore del job.
 */
export async function startIngestJob(label, loadDocs, meta = {}) {
  const job = {
    id: crypto.randomUUID(),
    label,
    status: 'running',
    stage: 'loading',
    total: 0,
    done: 0,
    skipped: 0,
    updated: 0,
    failed: 0,
    log: [],
    startedAt: new Date().toISOString(),
    finishedAt: null,
    startedBy: meta.user || null,
    cancelled: false,
  };
  if (!(await Job.acquireLock(job.id))) throw httpError(409, 'Un\'importazione è già in corso');
  local.set(job.id, job);
  try {
    await Job.save(job, INSTANCE);
  } catch (err) {
    local.delete(job.id);
    await Job.releaseLock(job.id).catch(() => {});
    throw err;
  }

  const log = (msg) => {
    job.log.push(`${new Date().toLocaleTimeString('it-IT')}  ${msg}`);
    if (job.log.length > Job.LOG_KEEP * 2) job.log.splice(0, job.log.length - Job.LOG_KEEP);
  };

  // Salvataggi periodici in serie (mai due scritture dello stesso job in parallelo).
  let flushing = Promise.resolve();
  const flush = () => {
    flushing = flushing
      .then(async () => { if (await Job.save(job, INSTANCE)) job.cancelled = true; })
      .catch((err) => console.warn(`Job ${job.id}: stato non salvato (${err.message})`));
    return flushing;
  };
  const timer = setInterval(flush, FLUSH_MS);
  timer.unref();

  (async () => {
    try {
      const docs = await loadDocs(log);
      const config = await loadConfig();
      const statuses = await documentStatuses(docs);
      const todo = [];
      for (const d of docs) {
        const status = statuses.get(String(d.id));
        if (status === 'unchanged') job.skipped++;
        else {
          if (status === 'changed') job.updated++;
          todo.push(d);
        }
      }
      job.total = todo.length;
      job.stage = 'extracting';
      if (docs.length) {
        log(`${docs.length} documenti: ${todo.length - job.updated} nuovi, ${job.updated} modificati, ${job.skipped} invariati`);
      }

      let next = 0;
      const worker = async () => {
        while (next < todo.length && !job.cancelled) {
          const doc = todo[next++];
          const t0 = Date.now();
          try {
            const extraction = await extractFromDocument(doc, config);
            await putDocument(doc, extraction);
            log(`✓ ${doc.title} — ${extraction.entities.length} entità, ${extraction.relations.length} relazioni (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
          } catch (err) {
            job.failed++;
            log(`✗ ${doc.title} — ${err.message}`);
          }
          job.done++;
        }
      };
      await Promise.all(Array.from({ length: Math.max(1, config.extraction.concurrency) }, worker));

      if (!job.cancelled && isEnabled(config)) {
        job.stage = 'indexing';
        try {
          await updateIndex(config, { log, isCancelled: () => job.cancelled });
        } catch (err) {
          // L'indice semantico è un di più: un errore non invalida l'importazione.
          log(`⚠ Indice semantico non aggiornato: ${err.message}`);
        }
      }

      job.status = job.cancelled ? 'cancelled' : 'completed';
      log(job.cancelled ? 'Operazione annullata' : 'Operazione completata');
    } catch (err) {
      job.status = 'error';
      log(`Errore: ${err.message}`);
    } finally {
      clearInterval(timer);
      job.stage = null;
      job.finishedAt = new Date().toISOString();
      await flush();
      await Job.releaseLock(job.id).catch((err) => console.warn(`Lock del job ${job.id} non rilasciato: ${err.message}`));
      local.delete(job.id);
    }
  })();

  return Job.toPublic(job);
}
