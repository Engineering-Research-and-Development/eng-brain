// Carica in Neo4j i dati di esempio con estrazioni già pronte, per vedere una demo senza LLM.
//
//   npm run db:seed              → aggiunge (o riscrive) i 12 thread di esempio
//   npm run db:seed -- --reset   → prima svuota il grafo
//
// Thread: server/sample/teams-export.json. Estrazioni: server/sample/demo-extractions.js.
// Le correzioni manuali già presenti sulle entità vengono mantenute. "Chiedi al grafo" e la
// ricerca semantica richiedono comunque un LLM configurato.

import fs from 'node:fs';
import path from 'node:path';
import { SERVER_DIR } from '../config/index.js';
import { closeDb, connect, migrate } from '../db/index.js';
import { clearGraph, getGraph, putDocument } from '../models/Graph.js';
import { normalizeImport } from '../services/sources.js';
import extractions from '../sample/demo-extractions.js';

const reset = process.argv.includes('--reset');

try {
  await connect();
  await migrate();
  if (reset) {
    await clearGraph();
    console.log('✓ Grafo svuotato');
  }

  const content = fs.readFileSync(path.join(SERVER_DIR, 'sample', 'teams-export.json'), 'utf8');
  const docs = normalizeImport(content, 'teams-export.json');
  let missing = 0;
  for (const doc of docs) {
    const extraction = extractions[doc.id.split('/').pop()];
    if (!extraction) missing++;
    await putDocument(doc, extraction || { entities: [], relations: [] });
  }
  if (missing) console.log(`⚠ ${missing} thread senza estrazione precalcolata: solo struttura (team, canale, autori)`);

  const { meta } = await getGraph();
  console.log(`✓ Demo caricata: ${docs.length} thread. Nel grafo: ${meta.totalNodes} entità, ${meta.totalLinks} relazioni, ${meta.totalDocuments} documenti`);
} catch (err) {
  console.error(`✗ Caricamento non riuscito: ${err.message}`);
  process.exitCode = 1;
} finally {
  await closeDb();
}
