// Connessione a Neo4j: driver unico per processo, helper transazionali e schema.
//
// Configurazione da variabili d'ambiente (vedi .env.example):
//   NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD, NEO4J_DATABASE

import neo4j from 'neo4j-driver';

export const META_ID = 'engbrain';
// Ogni scrittura sul grafo incrementa questa revisione: le cache in memoria (anche di altre
// istanze del server) la confrontano per sapere se sono ancora valide.
export const BUMP_REV = 'MERGE (meta:Meta {id: $metaId}) SET meta.rev = coalesce(meta.rev, 0) + 1';

let driver = null;
const database = () => process.env.NEO4J_DATABASE || 'neo4j';

export function getDriver() {
  if (!driver) {
    const uri = process.env.NEO4J_URI || 'bolt://localhost:7687';
    const user = process.env.NEO4J_USER || 'neo4j';
    const password = process.env.NEO4J_PASSWORD;
    if (!password) throw new Error('NEO4J_PASSWORD non impostata: copia .env.example in .env e compilalo');
    driver = neo4j.driver(uri, neo4j.auth.basic(user, password), {
      // Interi Neo4j come numeri JS: i conteggi del grafo stanno ampiamente sotto 2^53.
      disableLosslessIntegers: true,
      maxConnectionPoolSize: 50,
      connectionAcquisitionTimeout: 30_000,
    });
  }
  return driver;
}

/** Intero Cypher: i numeri JS vengono inviati come float, LIMIT e simili vogliono un intero. */
export const int = (n) => neo4j.int(Math.trunc(n));

const rows = (result) => result.records.map((r) => r.toObject());

function session(mode) {
  return getDriver().session({ database: database(), defaultAccessMode: mode });
}

/** Query in sola lettura (transazione gestita, con retry sugli errori transitori). */
export async function read(cypher, params = {}) {
  const s = session(neo4j.session.READ);
  try {
    return await s.executeRead(async (tx) => rows(await tx.run(cypher, params)));
  } finally {
    await s.close();
  }
}

/** Singola query di scrittura in una transazione gestita. */
export async function write(cypher, params = {}) {
  return writeTx((tx) => tx.run(cypher, params));
}

/**
 * Più query nella stessa transazione: o vanno tutte a buon fine o nessuna.
 * `fn` riceve { run(cypher, params) → righe } e può essere rieseguita in caso di deadlock,
 * quindi non deve avere effetti collaterali fuori dal database.
 */
export async function writeTx(fn) {
  const s = session(neo4j.session.WRITE);
  try {
    return await s.executeWrite((tx) => fn({
      run: async (cypher, params = {}) => rows(await tx.run(cypher, { metaId: META_ID, ...params })),
    }));
  } finally {
    await s.close();
  }
}

/** Transazione implicita: serve per lo schema e per `CALL { … } IN TRANSACTIONS`. */
export async function autoCommit(cypher, params = {}) {
  const s = session(neo4j.session.WRITE);
  try {
    return rows(await s.run(cypher, { metaId: META_ID, ...params }));
  } finally {
    await s.close();
  }
}

const SCHEMA = [
  'CREATE CONSTRAINT entity_key IF NOT EXISTS FOR (e:Entity) REQUIRE e.key IS UNIQUE',
  'CREATE CONSTRAINT document_id IF NOT EXISTS FOR (d:Document) REQUIRE d.id IS UNIQUE',
  'CREATE CONSTRAINT meta_id IF NOT EXISTS FOR (m:Meta) REQUIRE m.id IS UNIQUE',
  'CREATE INDEX entity_merged_into IF NOT EXISTS FOR (e:Entity) ON (e.mergedInto)',
  'CREATE INDEX relates_doc IF NOT EXISTS FOR ()-[r:RELATES]-() ON (r.doc)',
];

/** Crea vincoli e indici (idempotente) e il nodo Meta. */
export async function initSchema() {
  for (const stmt of SCHEMA) await autoCommit(stmt);
  await autoCommit('MERGE (m:Meta {id: $metaId}) ON CREATE SET m.rev = 0, m.schemaVersion = 1');
  await autoCommit('CALL db.awaitIndexes(120)');
}

/** Attende che Neo4j sia raggiungibile (utile all'avvio insieme a docker compose). */
export async function connect({ attempts = 30, delayMs = 2000, log = console.log } = {}) {
  for (let i = 1; ; i++) {
    try {
      await getDriver().verifyConnectivity({ database: database() });
      return;
    } catch (err) {
      const fatal = /unauthorized|authentication|NEO4J_PASSWORD/i.test(`${err.code} ${err.message}`);
      if (fatal || i >= attempts) throw err;
      if (i === 1) log(`In attesa di Neo4j su ${process.env.NEO4J_URI || 'bolt://localhost:7687'}…`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

export async function closeDb() {
  if (driver) {
    const d = driver;
    driver = null;
    await d.close();
  }
}
