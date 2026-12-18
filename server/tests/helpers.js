// Collegamento all'istanza Neo4j DEDICATA ai test (docker compose --profile test up -d).
// I test svuotano il database: non usano mai NEO4J_URI, solo NEO4J_TEST_URI.

process.env.NEO4J_URI = process.env.NEO4J_TEST_URI || 'bolt://localhost:7688';
process.env.NEO4J_USER = process.env.NEO4J_TEST_USER || 'neo4j';
process.env.NEO4J_PASSWORD = process.env.NEO4J_TEST_PASSWORD || 'engbrain-test';
process.env.NEO4J_DATABASE = 'neo4j';

const db = await import('../db/index.js');

let reason = null;
try {
  await db.connect({ attempts: 1, log: () => {} });
  await db.migrate({ log: () => {} });
} catch (err) {
  reason = `Neo4j di test non raggiungibile su ${process.env.NEO4J_URI} (${err.message}). Avvialo con: npm run db:test`;
  console.warn(`⚠ ${reason}`);
}

/** Opzioni per `test()`: salta i test di integrazione se il database di test non c'è. */
export const needsDb = reason ? { skip: reason } : {};
export const { closeDb } = db;
