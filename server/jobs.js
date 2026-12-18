import crypto from 'node:crypto';
import { loadConfig } from './config.js';
import { extractFromDocument } from './extract.js';
import { documentStatuses, putDocument } from './graphStore.js';
import { isEnabled, updateIndex } from './embeddings.js';

const jobs = new Map();
let activeJob = null;

function publicJob(job) {
  const { cancelled, ...rest } = job;
  return { ...rest, log: job.log.slice(-200) };
}

export function getJob(id) {
  const job = jobs.get(id);
  return job && publicJob(job);
}

export function getActiveJob() {
  return activeJob && publicJob(activeJob);
}

export function cancelJob(id) {
  const job = jobs.get(id);
  if (job && job.status === 'running') job.cancelled = true;
  return Boolean(job);
}

/**
 * Avvia un'elaborazione asincrona in tre fasi:
 *  loading   → `loadDocs` (può essere async, es. download da Teams)
 *  extracting → estrazione LLM dei documenti nuovi o modificati
 *  indexing  → aggiornamento dell'indice semantico (se attivo)
 */
export function startIngestJob(label, loadDocs) {
  if (activeJob?.status === 'running') {
    throw Object.assign(new Error('Un\'importazione è già in corso'), { httpStatus: 409 });
  }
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
    cancelled: false,
  };
  const log = (msg) => job.log.push(`${new Date().toLocaleTimeString('it-IT')}  ${msg}`);
  jobs.set(job.id, job);
  activeJob = job;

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
      job.stage = null;
      job.finishedAt = new Date().toISOString();
    }
  })();

  return publicJob(job);
}
