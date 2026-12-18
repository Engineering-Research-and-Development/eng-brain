// Migra i dati della versione su file JSON (server/data) in Neo4j.
//
//   npm run migrate:json                 → usa server/data (o ENGBRAIN_DATA_DIR)
//   npm run migrate:json -- <cartella>   → usa un'altra cartella
//   npm run migrate:json -- --force      → sovrascrive anche un grafo Neo4j non vuoto
//
// graph.json → documenti, estrazioni e modifiche manuali
// config.json → impostazioni (i segreti NON vengono copiati: vanno in .env)
// embeddings.json non viene migrato: l'indice semantico si ricostruisce dall'app.

import fs from 'node:fs';
import path from 'node:path';
import { SERVER_DIR } from '../config/index.js';
import { saveConfig } from '../models/Settings.js';
import { closeDb, connect, migrate } from '../db/index.js';
import { importStore, stats } from '../models/Graph.js';

const args = process.argv.slice(2);
const force = args.includes('--force');
const dir = args.find((a) => !a.startsWith('--')) || process.env.ENGBRAIN_DATA_DIR || path.join(SERVER_DIR, 'data');

const readJson = (file) => {
  const p = path.join(dir, file);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
};

try {
  await connect();
  await migrate();

  const graph = readJson('graph.json');
  const config = readJson('config.json');
  if (!graph && !config) {
    console.log(`Nessun graph.json o config.json in ${dir}: niente da migrare.`);
  }

  if (config) {
    await saveConfig(config);
    console.log('✓ Impostazioni copiate in Neo4j');
    const secrets = [
      config.llm?.apiKey && 'LLM_API_KEY',
      config.teams?.clientSecret && 'TEAMS_CLIENT_SECRET',
    ].filter(Boolean);
    if (secrets.length) {
      console.log(`⚠ config.json contiene segreti che NON sono stati copiati: impostali in .env (${secrets.join(', ')})`);
      console.log('  e poi elimina config.json, che li conserva in chiaro.');
    }
  }

  if (graph) {
    const { documents } = await stats();
    if (documents > 0 && !force) {
      throw new Error(`Neo4j contiene già ${documents} documenti. Usa --force per sostituirli.`);
    }
    const n = await importStore(graph);
    console.log(`✓ Grafo migrato: ${n} documenti`);
  }
} catch (err) {
  console.error(`✗ Migrazione non riuscita: ${err.message}`);
  process.exitCode = 1;
} finally {
  await closeDb();
}
