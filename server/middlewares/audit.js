import * as AuditEvent from '../models/AuditEvent.js';

// POST che non modificano dati (percorsi relativi a /api/v1/auth).
const READ_ONLY_POSTS = new Set(['/ask', '/graph/subgraph', '/documents/lookup', '/settings/llm/models', '/settings/llm/test']);

/**
 * Ogni richiesta che modifica dati (POST/PUT/PATCH/DELETE) andata a buon fine diventa un
 * (:AuditEvent) e una riga JSON sul log del server (per il SIEM). Va montato sulle route
 * protette, dopo l'autenticazione.
 */
export function audit(req, res, next) {
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !READ_ONLY_POSTS.has(req.path);
  if (!mutating) return next();
  const path = req.originalUrl.split('?')[0];
  res.on('finish', () => {
    if (res.statusCode >= 400) return;
    const event = {
      at: new Date().toISOString(),
      userId: req.user?.id || 'anonymous',
      username: req.user?.username || '',
      role: req.user?.role || '',
      method: req.method,
      path,
      status: res.statusCode,
    };
    console.log(JSON.stringify({ audit: event }));
    AuditEvent.record(event).catch((err) => console.warn(`Audit non salvato: ${err.message}`));
  });
  return next();
}
