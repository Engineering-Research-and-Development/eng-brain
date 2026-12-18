// Indice semantico delle entità: un vettore per nodo, calcolato dal server LLM configurato e
// salvato su Neo4j (proprietà `embedding` di :Entity) con un indice vettoriale nativo.
// Viene aggiornato in modo incrementale (solo i nodi il cui testo è cambiato).

import { autoCommit, int, META_ID, read, write } from '../db/index.js';
import { embed } from '../services/llm.js';
import { getDerived, hashText } from './Graph.js';

const INDEX = 'entity_embedding';
const BATCH = 32;

export function nodeText(n) {
  return [
    `${n.name} (${n.type})`,
    n.aliases.length ? `Alias: ${n.aliases.join(', ')}` : '',
    n.descriptions.join(' '),
  ].filter(Boolean).join('. ');
}

export function isEnabled(config) {
  return Boolean(config.embeddings?.enabled && config.embeddings?.model);
}

async function meta() {
  const [row] = await read(
    'MATCH (m:Meta {id: $id}) RETURN m.embeddingModel AS model, m.embeddingDims AS dims',
    { id: META_ID },
  );
  return row || { model: null, dims: null };
}

async function storedHashes() {
  const rows = await read('MATCH (e:Entity) WHERE e.embeddingHash IS NOT NULL RETURN e.key AS id, e.embeddingHash AS h');
  return new Map(rows.map((r) => [r.id, r.h]));
}

/** Cancella indice e vettori; l'indice verrà ricreato per `model` al primo aggiornamento. */
async function resetIndex(model) {
  await autoCommit(`DROP INDEX ${INDEX} IF EXISTS`);
  await autoCommit(`
    MATCH (e:Entity) WHERE e.embedding IS NOT NULL OR e.embeddingHash IS NOT NULL
    CALL (e) { REMOVE e.embedding, e.embeddingHash } IN TRANSACTIONS OF 5000 ROWS`);
  await write('MERGE (m:Meta {id: $id}) SET m.embeddingModel = $model REMOVE m.embeddingDims', { id: META_ID, model });
}

async function ensureIndex(dims) {
  const { dims: current } = await meta();
  if (current === dims) return;
  if (current) await autoCommit(`DROP INDEX ${INDEX} IF EXISTS`);
  const n = Math.trunc(Number(dims));
  if (!(n > 0 && n <= 4096)) throw new Error(`Dimensione dei vettori non valida: ${dims}`);
  await autoCommit(`
    CREATE VECTOR INDEX ${INDEX} IF NOT EXISTS FOR (e:Entity) ON (e.embedding)
    OPTIONS { indexConfig: { \`vector.dimensions\`: ${n}, \`vector.similarity_function\`: 'cosine' } }`);
  await write('MERGE (m:Meta {id: $id}) SET m.embeddingDims = $dims', { id: META_ID, dims: int(n) });
}

export async function indexStatus(config) {
  const { nodes } = await getDerived();
  const { model } = await meta();
  let indexed = 0;
  if (model === config.embeddings?.model) {
    const hashes = await storedHashes();
    indexed = nodes.filter((n) => hashes.get(n.id) === hashText(nodeText(n))).length;
  }
  return { enabled: isEnabled(config), model: config.embeddings?.model, indexed, total: nodes.length };
}

/** Aggiorna i vettori dei nodi nuovi o modificati. */
export async function updateIndex(config, { log = () => {}, isCancelled = () => false } = {}) {
  if (!isEnabled(config)) return;
  const model = config.embeddings.model;
  if ((await meta()).model !== model) await resetIndex(model);

  // Rimuove i vettori di entità eliminate, unite o non più citate.
  await write(`
    MATCH (e:Entity) WHERE e.embedding IS NOT NULL
      AND (e.deleted IS NOT NULL OR e.mergedInto IS NOT NULL OR NOT EXISTS { ()-[:MENTIONS]->(e) })
    REMOVE e.embedding, e.embeddingHash`);

  const { nodes } = await getDerived();
  const hashes = await storedHashes();
  const todo = nodes
    .map((n) => ({ id: n.id, text: nodeText(n) }))
    .map((x) => ({ ...x, h: hashText(x.text) }))
    .filter((x) => hashes.get(x.id) !== x.h);

  log(`Indice semantico: ${todo.length} entità da indicizzare con ${model}`);
  for (let i = 0; i < todo.length && !isCancelled(); i += BATCH) {
    const batch = todo.slice(i, i + BATCH);
    const vectors = await embed(config.llm, model, batch.map((x) => x.text));
    const items = batch
      .map((x, j) => ({ id: x.id, h: x.h, v: vectors[j] }))
      .filter((x) => Array.isArray(x.v) && x.v.length);
    if (!items.length) continue;
    await ensureIndex(items[0].v.length);
    await write(`
      UNWIND $items AS x
      MATCH (e:Entity {key: x.id})
      CALL db.create.setNodeVectorProperty(e, 'embedding', x.v)
      SET e.embeddingHash = x.h`, { items });
  }
}

/** Entità più simili alla domanda: [{ id, score }] con score = similarità coseno, decrescente. */
export async function semanticSearch(config, query, k = 8) {
  if (!isEnabled(config)) return [];
  const { model, dims } = await meta();
  if (model !== config.embeddings.model || !dims) return [];
  const [q] = await embed(config.llm, config.embeddings.model, [query]);
  if (!q || q.length !== dims) return [];
  const rows = await read(`
    CALL db.index.vector.queryNodes($index, $candidates, $q) YIELD node, score
    WHERE node.deleted IS NULL AND node.mergedInto IS NULL
    RETURN node.key AS id, score
    ORDER BY score DESC
    LIMIT $k`, { index: INDEX, candidates: int(k * 3), q, k: int(k) });
  // Neo4j normalizza la similarità coseno in [0, 1] come (1 + cos) / 2: torniamo al coseno.
  return rows.map((r) => ({ id: r.id, score: 2 * r.score - 1 }));
}

export async function clearIndex() {
  await resetIndex(null);
}
