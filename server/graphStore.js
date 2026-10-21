// Archivio del knowledge graph.
//
// Lo stato persistito è composto da:
//  - documents: ogni documento con la propria estrazione (entità + relazioni);
//  - edits: modifiche manuali (rinomina, cambio tipo, eliminazione, unione di entità).
// Nodi e relazioni sono DERIVATI da questi dati e ricalcolati quando cambiano. Così un thread
// aggiornato o rimosso viene rielaborato in modo pulito e le modifiche manuali sopravvivono
// alle importazioni successive.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR } from './config.js';

const GRAPH_FILE = path.join(DATA_DIR, 'graph.json');
const STORE_VERSION = 2;
const MAX_STORED_TEXT = 4000;
const STRUCTURAL_RELATIONS = new Set(['parte_di', 'attivo_in']);

export const ENTITY_TYPES = [
  'Persona', 'Progetto', 'Cliente', 'Organizzazione', 'Prodotto', 'Tecnologia',
  'Team', 'Canale', 'Argomento', 'Decisione', 'Documento',
];

// Sinonimi che i modelli tendono a usare al posto dei tipi canonici.
const TYPE_ALIASES = {
  person: 'Persona', people: 'Persona', persona: 'Persona', utente: 'Persona', dipendente: 'Persona',
  project: 'Progetto', progetto: 'Progetto', iniziativa: 'Progetto',
  client: 'Cliente', customer: 'Cliente', cliente: 'Cliente',
  organization: 'Organizzazione', organisation: 'Organizzazione', company: 'Organizzazione',
  azienda: 'Organizzazione', fornitore: 'Organizzazione', vendor: 'Organizzazione', organizzazione: 'Organizzazione',
  product: 'Prodotto', prodotto: 'Prodotto', servizio: 'Prodotto', service: 'Prodotto',
  technology: 'Tecnologia', tecnologia: 'Tecnologia', tool: 'Tecnologia', strumento: 'Tecnologia',
  software: 'Tecnologia', framework: 'Tecnologia', sistema: 'Tecnologia', system: 'Tecnologia',
  team: 'Team', reparto: 'Team', department: 'Team', gruppo: 'Team',
  channel: 'Canale', canale: 'Canale',
  topic: 'Argomento', argomento: 'Argomento', concept: 'Argomento', concetto: 'Argomento', tema: 'Argomento',
  decision: 'Decisione', decisione: 'Decisione',
  document: 'Documento', documento: 'Documento', file: 'Documento', specifica: 'Documento',
};

export function normalizeType(t) {
  if (!t) return 'Argomento';
  if (ENTITY_TYPES.includes(t)) return t;
  return TYPE_ALIASES[String(t).toLowerCase().trim()] || 'Argomento';
}

export function normKey(name) {
  return String(name)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const hashText = (s) => crypto.createHash('sha1').update(String(s)).digest('hex');

const relKey = (type) => String(type || 'collegato_a').toLowerCase().trim().replace(/\s+/g, '_').slice(0, 40) || 'collegato_a';
const topVoted = (votes) => Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0];

// ---------------------------------------------------------------------------
// Persistenza
// ---------------------------------------------------------------------------

function emptyStore() {
  return { version: STORE_VERSION, documents: {}, edits: { nodes: {}, merges: {} } };
}

/** Converte il formato v1 (nodi/relazioni salvati direttamente) nel formato per-documento. */
function migrateV1(old) {
  const store = emptyStore();
  for (const d of Object.values(old.documents || {})) {
    store.documents[d.id] = { ...d, hash: null, extraction: { entities: [], relations: [] } };
  }
  for (const n of Object.values(old.nodes || {})) {
    if (n.type === 'Team' || n.type === 'Canale') continue; // ricavati dai metadati
    (n.sources || []).forEach((docId, i) => {
      store.documents[docId]?.extraction.entities.push({ name: n.name, type: n.type, description: n.descriptions?.[i] || '' });
    });
  }
  for (const e of Object.values(old.edges || {})) {
    if (STRUCTURAL_RELATIONS.has(e.type)) continue;
    const source = old.nodes[e.source]?.name;
    const target = old.nodes[e.target]?.name;
    if (!source || !target) continue;
    for (const docId of e.sources || []) store.documents[docId]?.extraction.relations.push({ source, target, type: e.type });
  }
  return store;
}

export function parseStore(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Backup non valido');
  if (raw.version === STORE_VERSION) {
    return { ...emptyStore(), ...raw, edits: { nodes: {}, merges: {}, ...raw.edits } };
  }
  if (raw.nodes || raw.documents) return migrateV1(raw);
  throw new Error('Formato di backup non riconosciuto');
}

function load() {
  try {
    return parseStore(JSON.parse(fs.readFileSync(GRAPH_FILE, 'utf8')));
  } catch {
    return emptyStore();
  }
}

let store = load();
let derived = null;
let saveTimer = null;

function changed() {
  derived = null;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}

export function flush() {
  clearTimeout(saveTimer);
  fs.writeFileSync(GRAPH_FILE, JSON.stringify(store));
}

// ---------------------------------------------------------------------------
// Costruzione del grafo derivato
// ---------------------------------------------------------------------------

function resolveKey(key) {
  const { merges } = store.edits;
  for (let i = 0; i < 25 && merges[key]; i++) key = merges[key];
  return key;
}

function rebuild() {
  const nodeEdits = store.edits.nodes;
  const nodes = new Map();
  const edges = new Map();

  const addNode = (name, type, description, docId) => {
    const clean = String(name || '').trim();
    const raw = normKey(clean);
    if (raw.length < 2) return null;
    const key = resolveKey(raw);
    if (nodeEdits[key]?.deleted) return null;
    let n = nodes.get(key);
    if (!n) {
      n = { id: key, names: {}, typeVotes: {}, descriptions: [], sources: [] };
      nodes.set(key, n);
    }
    n.names[clean] = (n.names[clean] || 0) + 1;
    // Le menzioni senza tipo (estremi di relazione) pesano pochissimo nel voto.
    const t = normalizeType(type);
    n.typeVotes[t] = (n.typeVotes[t] || 0) + (type ? 1 : 0.01);
    const desc = String(description || '').trim();
    if (desc && !n.descriptions.includes(desc) && n.descriptions.length < 8) n.descriptions.push(desc);
    if (docId && !n.sources.includes(docId)) n.sources.push(docId);
    return key;
  };

  const addEdge = (s, t, type, docId) => {
    if (!s || !t || s === t) return;
    const rel = relKey(type);
    const id = `${s}|${rel}|${t}`;
    let e = edges.get(id);
    if (!e) {
      e = { id, source: s, target: t, type: rel, weight: 0, sources: [] };
      edges.set(id, e);
    }
    e.weight += 1;
    if (docId && !e.sources.includes(docId)) e.sources.push(docId);
  };

  for (const doc of Object.values(store.documents)) {
    // Struttura dai metadati Teams (senza LLM)
    const team = doc.team && addNode(doc.team, 'Team', 'Team Microsoft Teams', doc.id);
    const channel = doc.channel && addNode(
      doc.team ? `${doc.team} / ${doc.channel}` : doc.channel,
      'Canale',
      `Canale "${doc.channel}"${doc.team ? ` del team ${doc.team}` : ''}`,
      doc.id,
    );
    if (team && channel) addEdge(channel, team, 'parte_di', doc.id);
    for (const author of doc.authors || []) {
      const person = addNode(author, 'Persona', '', doc.id);
      if (person && channel) addEdge(person, channel, 'attivo_in', doc.id);
    }

    // Estrazione LLM
    const { entities = [], relations = [] } = doc.extraction || {};
    const keyOf = new Map();
    for (const e of entities) {
      const key = addNode(e.name, e.type, e.description, doc.id);
      if (key) keyOf.set(normKey(e.name), key);
    }
    for (const r of relations) {
      const s = keyOf.get(normKey(r.source)) || addNode(r.source, null, '', doc.id);
      const t = keyOf.get(normKey(r.target)) || addNode(r.target, null, '', doc.id);
      addEdge(s, t, r.type, doc.id);
    }
  }

  // Nome e tipo finali: modifiche manuali, altrimenti i più frequenti.
  const nodeList = [];
  for (const n of nodes.values()) {
    const edit = nodeEdits[n.id] || {};
    const byFreq = Object.entries(n.names).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).map(([name]) => name);
    const name = edit.name || byFreq[0];
    nodeList.push({
      id: n.id,
      name,
      type: edit.type || topVoted(n.typeVotes) || 'Argomento',
      descriptions: n.descriptions,
      aliases: byFreq.filter((x) => x !== name),
      sources: n.sources,
      edited: Boolean(edit.name || edit.type),
    });
  }

  const links = [...edges.values()];
  const degree = {};
  for (const e of links) {
    degree[e.source] = (degree[e.source] || 0) + 1;
    degree[e.target] = (degree[e.target] || 0) + 1;
  }
  for (const n of nodeList) n.degree = degree[n.id] || 0;

  const documents = {};
  for (const d of Object.values(store.documents)) {
    const { extraction, hash, ...pub } = d;
    documents[d.id] = pub;
  }

  derived = { nodes: nodeList, nodesById: new Map(nodeList.map((n) => [n.id, n])), links, documents };
  return derived;
}

/** Grafo derivato (cache). */
export function getDerived() {
  return derived || rebuild();
}

export function getGraph() {
  const { nodes, links, documents } = getDerived();
  return { nodes, links, documents };
}

// ---------------------------------------------------------------------------
// Documenti
// ---------------------------------------------------------------------------

/** 'new' | 'changed' | 'unchanged' rispetto a quanto già nel grafo. */
export function documentStatus(doc) {
  const existing = store.documents[doc.id];
  if (!existing) return 'new';
  // I documenti migrati dal vecchio formato non hanno hash: li consideriamo invariati.
  if (!existing.hash) return 'unchanged';
  return existing.hash === hashText(doc.text) ? 'unchanged' : 'changed';
}

export function putDocument(doc, extraction) {
  store.documents[doc.id] = {
    id: doc.id,
    title: doc.title,
    team: doc.team,
    channel: doc.channel,
    authors: doc.authors || [],
    date: doc.date,
    url: doc.url,
    text: doc.text.slice(0, MAX_STORED_TEXT),
    hash: hashText(doc.text),
    extraction: {
      entities: (extraction.entities || []).map(({ name, type, description }) => ({ name, type, description })),
      relations: (extraction.relations || []).map(({ source, target, type }) => ({ source, target, type })),
    },
  };
  changed();
}

export function removeDocument(id) {
  if (!store.documents[id]) return false;
  delete store.documents[id];
  changed();
  return true;
}

// ---------------------------------------------------------------------------
// Modifiche manuali alle entità
// ---------------------------------------------------------------------------

function requireNode(id) {
  const node = getDerived().nodesById.get(id);
  if (!node) {
    const err = new Error('Entità non trovata');
    err.httpStatus = 404;
    throw err;
  }
  return node;
}

export function editNode(id, { name, type }) {
  requireNode(id);
  const edit = { ...store.edits.nodes[id] };
  if (name !== undefined) {
    const clean = String(name).trim();
    if (!clean) throw Object.assign(new Error('Il nome non può essere vuoto'), { httpStatus: 400 });
    edit.name = clean;
  }
  if (type !== undefined) {
    if (!ENTITY_TYPES.includes(type)) throw Object.assign(new Error('Tipo non valido'), { httpStatus: 400 });
    edit.type = type;
  }
  store.edits.nodes[id] = edit;
  changed();
  return getDerived().nodesById.get(id);
}

/** Unisce `fromId` in `intoId`: relazioni, fonti e descrizioni vengono combinate. */
export function mergeNodes(fromId, intoId) {
  requireNode(fromId);
  const into = requireNode(intoId);
  const target = resolveKey(intoId);
  if (resolveKey(fromId) === target) throw Object.assign(new Error('Non puoi unire un\'entità con sé stessa'), { httpStatus: 400 });
  store.edits.merges[fromId] = target;
  delete store.edits.nodes[fromId];
  // L'utente ha scelto il nome di destinazione: lo fissiamo, così le menzioni future
  // della variante unita non lo sostituiscono per frequenza.
  store.edits.nodes[target] = { name: into.name, ...store.edits.nodes[target] };
  changed();
  return getDerived().nodesById.get(target);
}

/** Elimina un'entità: resterà ignorata anche nelle importazioni future. */
export function deleteNode(id) {
  requireNode(id);
  store.edits.nodes[id] = { ...store.edits.nodes[id], deleted: true };
  changed();
}

// ---------------------------------------------------------------------------
// Backup / ripristino / reset
// ---------------------------------------------------------------------------

export function exportStore() {
  return store;
}

export function importStore(raw) {
  store = parseStore(raw);
  changed();
  flush();
  return Object.keys(store.documents).length;
}

export function clearGraph() {
  store = emptyStore();
  changed();
}

export function stats() {
  return { documents: Object.keys(store.documents).length };
}
