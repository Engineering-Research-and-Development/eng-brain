// Indice semantico delle entità: un vettore per nodo, calcolato dal server LLM configurato.
// Viene aggiornato in modo incrementale (solo i nodi il cui testo è cambiato).

import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';
import { embed } from './llm.js';
import { getDerived, hashText } from './graphStore.js';

const FILE = path.join(DATA_DIR, 'embeddings.json');
const BATCH = 32;

let index = load();

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    return { model: null, items: {} };
  }
}

function save() {
  fs.writeFileSync(FILE, JSON.stringify(index));
}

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

export function indexStatus(config) {
  const { nodes } = getDerived();
  const sameModel = index.model === config.embeddings?.model;
  const indexed = sameModel ? nodes.filter((n) => index.items[n.id]?.h === hashText(nodeText(n))).length : 0;
  return { enabled: isEnabled(config), model: config.embeddings?.model, indexed, total: nodes.length };
}

/** Aggiorna i vettori dei nodi nuovi o modificati. */
export async function updateIndex(config, { log = () => {}, isCancelled = () => false } = {}) {
  if (!isEnabled(config)) return;
  const model = config.embeddings.model;
  if (index.model !== model) index = { model, items: {} };
  const { nodes } = getDerived();
  const todo = nodes
    .map((n) => ({ id: n.id, text: nodeText(n) }))
    .filter((x) => index.items[x.id]?.h !== hashText(x.text));

  // Rimuove i vettori di nodi che non esistono più.
  const alive = new Set(nodes.map((n) => n.id));
  for (const id of Object.keys(index.items)) if (!alive.has(id)) delete index.items[id];

  log(`Indice semantico: ${todo.length} entità da indicizzare con ${model}`);
  for (let i = 0; i < todo.length && !isCancelled(); i += BATCH) {
    const batch = todo.slice(i, i + BATCH);
    const vectors = await embed(config.llm, model, batch.map((x) => x.text));
    batch.forEach((x, j) => {
      if (vectors[j]) index.items[x.id] = { h: hashText(x.text), v: vectors[j] };
    });
    save();
  }
  save();
}

function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

/** Entità più simili alla domanda: [{ id, score }] in ordine decrescente. */
export async function semanticSearch(config, query, k = 8) {
  if (!isEnabled(config) || index.model !== config.embeddings.model) return [];
  const [q] = await embed(config.llm, config.embeddings.model, [query]);
  if (!q) return [];
  return Object.entries(index.items)
    .map(([id, item]) => ({ id, score: cosine(q, item.v) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

export function clearIndex() {
  index = { model: null, items: {} };
  save();
}
