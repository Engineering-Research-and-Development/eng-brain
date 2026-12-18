import { getToken } from './auth.js';

// Route protette dell'API (le pubbliche, /api/v1/basic, servono solo all'avvio: vedi auth.js).
const BASE = '/api/v1/auth';

async function authHeaders() {
  const token = await getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Messaggio d'errore dalla risposta del server: { error: { message, details } }. */
function errorMessage(data, res) {
  return data?.error?.message || (typeof data?.error === 'string' ? data.error : '') || `${res.status} ${res.statusText}`;
}

async function call(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(await authHeaders()) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorMessage(data, res));
  return data;
}

/** Scarica un file da un endpoint protetto (un semplice link non porterebbe il token). */
async function download(path, fallbackName) {
  const res = await fetch(`${BASE}${path}`, { headers: await authHeaders() });
  if (!res.ok) throw new Error(errorMessage(await res.json().catch(() => ({})), res));
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || fallbackName;
  const href = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

const enc = encodeURIComponent;

export const api = {
  me: () => call('GET', '/me'),
  // Impostazioni
  getConfig: () => call('GET', '/settings'),
  saveConfig: (cfg) => call('PUT', '/settings', cfg),
  listModels: (llm) => call('POST', '/settings/llm/models', llm),
  testLlm: (llm) => call('POST', '/settings/llm/test', llm),
  // Grafo
  getGraph: () => call('GET', '/graph'),
  clearGraph: () => call('DELETE', '/graph'),
  subgraph: (ids, hops = 0) => call('POST', '/graph/subgraph', { ids, hops }),
  shortestPath: (from, to) => call('GET', `/graph/path?${new URLSearchParams({ from, to })}`),
  neighborhood: (id, hops) => call('GET', `/graph/neighborhood/${enc(id)}?hops=${hops}`),
  // Entità
  searchEntities: (q, { exclude } = {}) => call('GET', `/entities/search?${new URLSearchParams({ q, ...(exclude ? { exclude } : {}) })}`),
  editEntity: (id, patch) => call('PATCH', `/entities/${enc(id)}`, patch),
  mergeEntity: (id, into) => call('POST', `/entities/${enc(id)}/merge`, { into }),
  deleteEntity: (id) => call('DELETE', `/entities/${enc(id)}`),
  // Fonti
  lookupDocuments: (ids) => call('POST', '/documents/lookup', { ids }),
  getDocument: (id) => call('GET', `/documents/${enc(id)}`),
  removeDocument: (id) => call('DELETE', `/documents/${enc(id)}`),
  // Importazioni e job
  ingestSample: () => call('POST', '/ingest/sample'),
  ingestFiles: (files) => call('POST', '/ingest/files', { files }),
  ingestTeams: (opts) => call('POST', '/ingest/teams', opts),
  getJob: (id) => call('GET', `/jobs/${enc(id)}`),
  getActiveJob: () => call('GET', '/jobs/active'),
  cancelJob: (id) => call('POST', `/jobs/${enc(id)}/cancel`),
  // Domande e indice semantico
  ask: (question) => call('POST', '/ask', { question }),
  embeddingsStatus: () => call('GET', '/embeddings/status'),
  reindex: () => call('POST', '/embeddings/reindex'),
  // Backup ed export
  restoreBackup: (data) => call('POST', '/data/restore', data),
  downloadBackup: () => download('/data/backup', 'engbrain-backup.json'),
  downloadGraphml: () => download('/data/graphml', 'engbrain.graphml'),
};
