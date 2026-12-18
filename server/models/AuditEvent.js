import { int, read, write } from '../db/index.js';

/** Registro delle modifiche (:AuditEvent): chi ha fatto cosa e quando. */

export async function record(event) {
  await write('CREATE (a:AuditEvent) SET a = $event', { event });
}

export async function list(limit = 100) {
  const rows = await read(
    'MATCH (a:AuditEvent) RETURN a {.*} AS e ORDER BY a.at DESC LIMIT $limit',
    { limit: int(Math.min(1000, Math.max(1, limit))) },
  );
  return rows.map((r) => r.e);
}
