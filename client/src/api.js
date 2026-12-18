async function call(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status} ${res.statusText}`);
  return data;
}

export const api = {
  getConfig: () => call('GET', '/api/config'),
  saveConfig: (cfg) => call('PUT', '/api/config', cfg),
  listModels: (llm) => call('POST', '/api/llm/models', llm),
  testLlm: (llm) => call('POST', '/api/llm/test', llm),
  getGraph: () => call('GET', '/api/graph'),
  clearGraph: () => call('DELETE', '/api/graph'),
  shortestPath: (from, to) => call('GET', `/api/graph/path?${new URLSearchParams({ from, to })}`),
  neighborhood: (id, hops) => call('GET', `/api/graph/neighborhood/${encodeURIComponent(id)}?hops=${hops}`),
  ingestSample: () => call('POST', '/api/ingest/sample'),
  ingestFiles: (files) => call('POST', '/api/ingest/files', { files }),
  ingestTeams: (opts) => call('POST', '/api/ingest/teams', opts),
  getJob: (id) => call('GET', `/api/jobs/${id}`),
  getActiveJob: () => call('GET', '/api/jobs/active'),
  cancelJob: (id) => call('POST', `/api/jobs/${id}/cancel`),
  ask: (question) => call('POST', '/api/ask', { question }),
  editEntity: (id, patch) => call('PATCH', `/api/entities/${encodeURIComponent(id)}`, patch),
  mergeEntity: (id, into) => call('POST', `/api/entities/${encodeURIComponent(id)}/merge`, { into }),
  deleteEntity: (id) => call('DELETE', `/api/entities/${encodeURIComponent(id)}`),
  removeDocument: (id) => call('DELETE', `/api/documents/${encodeURIComponent(id)}`),
  restoreBackup: (data) => call('POST', '/api/import/backup', data),
  embeddingsStatus: () => call('GET', '/api/embeddings/status'),
  reindex: () => call('POST', '/api/embeddings/reindex'),
  backupUrl: '/api/export/backup',
  graphmlUrl: '/api/export/graphml',
};
