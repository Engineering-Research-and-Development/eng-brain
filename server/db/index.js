// Connessione a Neo4j: driver unico per processo, helper transazionali e migrazioni dello schema.
// Configurazione: NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD, NEO4J_DATABASE (vedi config/).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import neo4j from 'neo4j-driver';
import config from '../config/index.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

export const META_ID = 'engbrain';
// Ogni scrittura sul grafo incrementa questa revisione: le cache in memoria (anche di altre
// istanze del server) la confrontano per sapere se sono ancora valide.
export const BUMP_REV = 'MERGE (meta:Meta {id: $metaId}) SET meta.rev = coalesce(meta.rev, 0) + 1';

let driver = null;
const database = () => config.neo4j.database;

export function getDriver() {
  if (!driver) {
    const { uri, user, password } = config.neo4j;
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

/** Istruzioni di un file .cypher: separate da ';' a fine riga, commenti '//' ignorati. */
function statements(file) {
  return fs.readFileSync(file, 'utf8')
    .split('\n').filter((line) => !line.trim().startsWith('//')).join('\n')
    .split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean);
}

/**
 * Applica le migrazioni mancanti (db/migrations/NNN_nome.cypher), in ordine, e le registra
 * come (:SchemaMigration). Neo4j non permette modifiche di schema e dati nella stessa
 * transazione: ogni istruzione è eseguita a sé, quindi devono essere idempotenti
 * (IF NOT EXISTS, MERGE) e una migrazione interrotta si può semplicemente rieseguire.
 */
export async function migrate({ log = console.log } = {}) {
  const applied = new Set((await read('MATCH (m:SchemaMigration) RETURN m.name AS name')).map((r) => r.name));
  for (const name of fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.cypher')).sort()) {
    if (applied.has(name)) continue;
    try {
      for (const stmt of statements(path.join(MIGRATIONS_DIR, name))) await autoCommit(stmt);
    } catch (err) {
      throw new Error(`Migrazione ${name} non riuscita: ${err.message}`);
    }
    await autoCommit('MERGE (m:SchemaMigration {name: $name}) ON CREATE SET m.appliedAt = datetime()', { name });
    log(`Migrazione applicata: ${name}`);
  }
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
      if (i === 1) log(`In attesa di Neo4j su ${config.neo4j.uri}…`);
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
