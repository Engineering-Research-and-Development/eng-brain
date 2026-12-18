import { read, write, writeTx } from '../db/index.js';

/**
 * Importazioni (:Job) e lock globale (:Lock {id: 'ingest'}) con heartbeat.
 * - Un solo job alla volta in tutto il cluster: chi prende il lock lo rinnova a ogni salvataggio.
 * - Se l'istanza che lo detiene muore, dopo STALE_MS il lock può essere ripreso e il vecchio
 *   job risulta "interrupted".
 */

const LOCK_ID = 'ingest';
export const STALE_MS = 60_000;
export const LOG_KEEP = 200;
const RETENTION_DAYS = 30;

const PUBLIC_FIELDS = ['id', 'label', 'status', 'stage', 'total', 'done', 'skipped', 'updated', 'failed', 'log', 'startedAt', 'finishedAt'];

/** Vista pubblica di un job (quella che riceve il browser). */
export function toPublic(job) {
  const out = {};
  for (const k of PUBLIC_FIELDS) out[k] = job[k] ?? null;
  out.log = (job.log || []).slice(-LOG_KEEP);
  return out;
}

const isStale = (j) => j.status === 'running' && (j.heartbeat ?? 0) < Date.now() - STALE_MS;

/** Salva lo stato e rinnova il lock. Restituisce true se è stato chiesto l'annullamento. */
export async function save(job, instance) {
  const props = { ...toPublic(job), instance };
  delete props.id;
  if (job.startedBy) props.startedBy = job.startedBy;
  const [row] = await writeTx((tx) => tx.run(`
    MERGE (j:Job {id: $id})
    SET j += $props, j.heartbeat = $now
    WITH j
    OPTIONAL MATCH (l:Lock {id: $lock, jobId: $id})
    SET l.heartbeat = $now
    RETURN j.cancelRequested AS cancel`, { id: job.id, props, now: Date.now(), lock: LOCK_ID }));
  return Boolean(row?.cancel);
}

/** Prende il lock globale. Restituisce false se un altro job attivo lo detiene. */
export async function acquireLock(jobId) {
  const now = Date.now();
  const [row] = await writeTx((tx) => tx.run(`
    MERGE (l:Lock {id: $lock})
    // La scrittura prende il lock esclusivo sul nodo prima di leggerne lo stato.
    SET l.touchedAt = $now
    WITH l, l.jobId AS previous, (l.jobId IS NULL OR coalesce(l.heartbeat, 0) < $stale) AS free
    FOREACH (_ IN CASE WHEN free THEN [1] ELSE [] END | SET l.jobId = $id, l.heartbeat = $now)
    WITH free, previous
    OPTIONAL MATCH (old:Job {id: previous}) WHERE free AND old.status = 'running'
    SET old.status = 'interrupted', old.finishedAt = $iso
    RETURN free`, { lock: LOCK_ID, id: jobId, now, stale: now - STALE_MS, iso: new Date(now).toISOString() }));
  return Boolean(row?.free);
}

export async function releaseLock(jobId) {
  await write('MATCH (l:Lock {id: $lock, jobId: $id}) REMOVE l.jobId', { lock: LOCK_ID, id: jobId });
}

export async function get(id) {
  const [row] = await read('MATCH (j:Job {id: $id}) RETURN j {.*} AS j', { id });
  if (!row) return null;
  return toPublic(isStale(row.j) ? { ...row.j, status: 'interrupted' } : row.j);
}

/** Job attivo in qualsiasi istanza (lock preso e heartbeat recente). */
export async function getActive() {
  const [row] = await read(`
    MATCH (l:Lock {id: $lock}) WHERE l.jobId IS NOT NULL AND l.heartbeat >= $stale
    MATCH (j:Job {id: l.jobId}) WHERE j.status = 'running'
    RETURN j {.*} AS j`, { lock: LOCK_ID, stale: Date.now() - STALE_MS });
  return row ? toPublic(row.j) : null;
}

/** Chiede l'annullamento: l'istanza che esegue il job lo legge al salvataggio successivo. */
export async function requestCancel(id) {
  const [row] = await write(`
    MATCH (j:Job {id: $id})
    FOREACH (_ IN CASE WHEN j.status = 'running' THEN [1] ELSE [] END | SET j.cancelRequested = true)
    RETURN true AS found`, { id });
  return Boolean(row?.found);
}

/** All'avvio: chiude i job orfani e rimuove lo storico più vecchio di RETENTION_DAYS. */
export async function recover() {
  const now = Date.now();
  await write(`
    MATCH (j:Job {status: 'running'}) WHERE coalesce(j.heartbeat, 0) < $stale
    SET j.status = 'interrupted', j.finishedAt = $iso`,
  { stale: now - STALE_MS, iso: new Date(now).toISOString() });
  await write('MATCH (j:Job) WHERE j.startedAt < $cutoff DETACH DELETE j', {
    cutoff: new Date(now - RETENTION_DAYS * 86_400_000).toISOString(),
  });
}
