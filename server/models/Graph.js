// Archivio del knowledge graph su Neo4j.
//
// Modello:
//   (:Document {id, title, team, channel, authors, date, url, text, hash, extraction})
//       Fonte di verità: il thread e l'estrazione LLM grezza (JSON). Serve per backup e ricostruzione.
//   (:Entity {key, editName?, editType?, deleted?, mergedInto?})
//       Un nodo per chiave normalizzata. Le proprietà edit* sono le correzioni manuali e
//       sopravvivono alle importazioni; `mergedInto` rende l'entità un rinvio verso un'altra.
//   (:Document)-[:MENTIONS {name, type, weight, description}]->(:Entity)
//       Una menzione per occorrenza: nome, tipo e descrizione finali si ricavano per voto.
//   (:Entity)-[:RELATES {type, doc, count, cost}]->(:Entity)
//       Relazione affermata da un documento. Il grafo mostrato aggrega per (origine, tipo, destinazione).
//
// MENTIONS e RELATES sono una proiezione dei documenti, aggiornata in modo incrementale:
// rielaborare un thread sostituisce solo la sua proiezione, nella stessa transazione.

import crypto from 'node:crypto';
import { autoCommit, BUMP_REV, int, META_ID, read, writeTx } from '../db/index.js';
import config from '../config/index.js';
import { httpError } from '../services/errors.js';

const STORE_VERSION = 2;
const MAX_STORED_TEXT = 4000;
const MAX_DESCRIPTIONS = 8;
const STRUCTURAL_RELATIONS = new Set(['parte_di', 'attivo_in']);
// Le relazioni strutturali (persona → canale → team) collegano quasi tutto: nel percorso più
// breve costano di più, così vengono preferiti i legami di contenuto (lavora su, usa, cliente di…).
const STRUCTURAL_COST = 3;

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
// Proiezione di un documento (funzioni pure, senza database)
// ---------------------------------------------------------------------------

/**
 * Menzioni e relazioni di un documento, con chiavi normalizzate ma non ancora risolte
 * (unioni ed eliminazioni manuali si applicano dopo, con `resolveProjection`).
 */
export function projectDocument(doc) {
  const mentions = [];
  const relations = [];

  const addNode = (name, type, description) => {
    const clean = String(name || '').trim();
    const raw = normKey(clean);
    if (raw.length < 2) return null;
    // Le menzioni senza tipo (estremi di relazione) pesano pochissimo nel voto sul tipo.
    mentions.push({ raw, name: clean, type: normalizeType(type), weight: type ? 1 : 0.01, description: String(description || '').trim() });
    return raw;
  };
  const addEdge = (s, t, type) => {
    if (s && t) relations.push({ s, t, type: relKey(type) });
  };

  // Struttura dai metadati Teams (senza LLM)
  const team = doc.team && addNode(doc.team, 'Team', 'Team Microsoft Teams');
  const channel = doc.channel && addNode(
    doc.team ? `${doc.team} / ${doc.channel}` : doc.channel,
    'Canale',
    `Canale "${doc.channel}"${doc.team ? ` del team ${doc.team}` : ''}`,
  );
  if (team && channel) addEdge(channel, team, 'parte_di');
  for (const author of doc.authors || []) {
    const person = addNode(author, 'Persona', '');
    if (person && channel) addEdge(person, channel, 'attivo_in');
  }

  // Estrazione LLM
  const { entities = [], relations: rels = [] } = doc.extraction || {};
  const declared = new Set();
  for (const e of entities) {
    const raw = addNode(e.name, e.type, e.description);
    if (raw) declared.add(raw);
  }
  for (const r of rels) {
    const s = normKey(r.source);
    const t = normKey(r.target);
    addEdge(declared.has(s) ? s : addNode(r.source, null, ''), declared.has(t) ? t : addNode(r.target, null, ''), r.type);
  }
  return { mentions, relations };
}

/**
 * Applica unioni ed eliminazioni. `resolution`: Map chiave grezza → { key, deleted }.
 * Le relazioni vengono aggregate per (origine, tipo, destinazione) con il numero di occorrenze.
 */
export function resolveProjection({ mentions, relations }, resolution) {
  const keyOf = (raw) => {
    const r = resolution.get(raw) || { key: raw, deleted: false };
    return r.deleted ? null : r.key;
  };
  const outMentions = [];
  for (const { raw, ...m } of mentions) {
    const key = keyOf(raw);
    if (key) outMentions.push({ key, ...m });
  }
  const edges = new Map();
  for (const r of relations) {
    const s = keyOf(r.s);
    const t = keyOf(r.t);
    if (!s || !t || s === t) continue;
    const id = `${s}|${r.type}|${t}`;
    const e = edges.get(id) || { s, t, type: r.type, count: 0, cost: STRUCTURAL_RELATIONS.has(r.type) ? STRUCTURAL_COST : 1 };
    e.count += 1;
    edges.set(id, e);
  }
  return { mentions: outMentions, relations: [...edges.values()] };
}

// ---------------------------------------------------------------------------
// Scrittura dei documenti
// ---------------------------------------------------------------------------

const ORPHAN_CLEANUP = `
  UNWIND $keys AS k
  MATCH (e:Entity {key: k})
  WHERE NOT EXISTS { ()-[:MENTIONS]->(e) }
    AND e.editName IS NULL AND e.editType IS NULL AND e.deleted IS NULL AND e.mergedInto IS NULL
  DETACH DELETE e`;

/** Rimuove la proiezione di un documento e restituisce le chiavi delle entità che menzionava. */
async function dropProjection(tx, id) {
  const [{ keys }] = await tx.run(`
    OPTIONAL MATCH (d:Document {id: $id})-[m:MENTIONS]->(e:Entity)
    WITH collect(DISTINCT e.key) AS keys, collect(m) AS ms
    FOREACH (m IN ms | DELETE m)
    RETURN keys`, { id });
  await tx.run('MATCH ()-[r:RELATES {doc: $id}]->() DELETE r', { id });
  return keys;
}

/** Scrive un documento (già completo di hash ed estrazione) e la sua proiezione. */
async function writeDocument(tx, record) {
  const oldKeys = await dropProjection(tx, record.id);
  const { extraction, ...props } = record;
  await tx.run('MERGE (d:Document {id: $id}) SET d = $props', {
    id: record.id,
    props: { ...props, extraction: JSON.stringify(extraction) },
  });

  const projection = projectDocument(record);
  const raws = [...new Set(projection.mentions.map((m) => m.raw))];
  const resolved = await tx.run(`
    UNWIND $raws AS raw
    OPTIONAL MATCH (e:Entity {key: raw})
    WITH raw, coalesce(e.mergedInto, raw) AS key
    OPTIONAL MATCH (c:Entity {key: key})
    RETURN raw, key, c.deleted IS NOT NULL AS deleted`, { raws });
  const { mentions, relations } = resolveProjection(projection, new Map(resolved.map((r) => [r.raw, r])));

  await tx.run(`
    MATCH (d:Document {id: $id})
    UNWIND $mentions AS m
    MERGE (e:Entity {key: m.key})
    CREATE (d)-[:MENTIONS {name: m.name, type: m.type, weight: m.weight, description: m.description}]->(e)`,
  { id: record.id, mentions });
  await tx.run(`
    UNWIND $relations AS r
    MATCH (s:Entity {key: r.s}), (t:Entity {key: r.t})
    CREATE (s)-[:RELATES {type: r.type, doc: $id, count: r.count, cost: r.cost}]->(t)`,
  { id: record.id, relations });
  await tx.run(ORPHAN_CLEANUP, { keys: oldKeys });
}

function toRecord(doc, extraction, hash = hashText(doc.text)) {
  const record = {
    id: String(doc.id),
    title: doc.title,
    team: doc.team,
    channel: doc.channel,
    authors: doc.authors || [],
    date: doc.date,
    url: doc.url,
    text: String(doc.text || '').slice(0, MAX_STORED_TEXT),
    hash,
    extraction: {
      entities: (extraction?.entities || []).map(({ name, type, description }) => ({ name, type, description })),
      relations: (extraction?.relations || []).map(({ source, target, type }) => ({ source, target, type })),
    },
  };
  // Neo4j non memorizza proprietà nulle.
  for (const k of Object.keys(record)) if (record[k] == null) delete record[k];
  return record;
}

export async function putDocument(doc, extraction) {
  await writeTx(async (tx) => {
    await writeDocument(tx, toRecord(doc, extraction));
    await tx.run(BUMP_REV);
  });
}

export async function removeDocument(id) {
  return writeTx(async (tx) => {
    const [{ found }] = await tx.run('OPTIONAL MATCH (d:Document {id: $id}) RETURN d IS NOT NULL AS found', { id });
    if (!found) return false;
    const keys = await dropProjection(tx, id);
    await tx.run('MATCH (d:Document {id: $id}) DETACH DELETE d', { id });
    await tx.run(ORPHAN_CLEANUP, { keys });
    await tx.run(BUMP_REV);
    return true;
  });
}

/** Stato di più documenti rispetto al grafo: Map id → 'new' | 'changed' | 'unchanged'. */
export async function documentStatuses(docs) {
  const rows = await read(`
    UNWIND $ids AS id
    MATCH (d:Document {id: id})
    RETURN d.id AS id, d.hash AS hash`, { ids: docs.map((d) => String(d.id)) });
  const hashes = new Map(rows.map((r) => [r.id, r.hash]));
  return new Map(docs.map((d) => {
    const id = String(d.id);
    if (!hashes.has(id)) return [id, 'new'];
    const hash = hashes.get(id);
    // I documenti migrati dal vecchio formato non hanno hash: li consideriamo invariati.
    if (!hash) return [id, 'unchanged'];
    return [id, hash === hashText(d.text) ? 'unchanged' : 'changed'];
  }));
}

export async function documentStatus(doc) {
  return (await documentStatuses([doc])).get(String(doc.id));
}

// ---------------------------------------------------------------------------
// Lettura: grafo aggregato, con cache invalidata dalla revisione
// ---------------------------------------------------------------------------

let cache = null; // { rev, value }
let pending = null;

async function currentRev() {
  const [row] = await read('MATCH (m:Meta {id: $id}) RETURN m.rev AS rev', { id: META_ID });
  return row?.rev ?? 0;
}

async function loadDerived(rev) {
  const nodeRows = await read(`
    MATCH (e:Entity) WHERE e.deleted IS NULL AND e.mergedInto IS NULL
    MATCH (d:Document)-[m:MENTIONS]->(e)
    WITH e, d, m ORDER BY d.date, d.id
    RETURN e.key AS id, e.editName AS editName, e.editType AS editType,
           collect({name: m.name, type: m.type, weight: m.weight, description: m.description}) AS mentions,
           collect(DISTINCT d.id) AS sources`);
  const linkRows = await read(`
    MATCH (s:Entity)-[r:RELATES]->(t:Entity)
    RETURN s.key AS source, t.key AS target, r.type AS type, sum(r.count) AS weight, collect(DISTINCT r.doc) AS sources`);
  // Solo i metadati: il testo dei thread si legge da Neo4j quando serve (getDocument).
  const docRows = await read(`
    MATCH (d:Document)
    RETURN d {.id, .title, .team, .channel, .authors, .date, .url} AS doc`);

  const nodes = nodeRows.map((row) => {
    const names = {};
    const typeVotes = {};
    const descriptions = [];
    for (const m of row.mentions) {
      names[m.name] = (names[m.name] || 0) + 1;
      typeVotes[m.type] = (typeVotes[m.type] || 0) + m.weight;
      if (m.description && !descriptions.includes(m.description) && descriptions.length < MAX_DESCRIPTIONS) descriptions.push(m.description);
    }
    const byFreq = Object.entries(names).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).map(([name]) => name);
    const name = row.editName || byFreq[0];
    return {
      id: row.id,
      name,
      type: row.editType || topVoted(typeVotes) || 'Argomento',
      descriptions,
      aliases: byFreq.filter((x) => x !== name),
      sources: row.sources,
      edited: Boolean(row.editName || row.editType),
    };
  });

  const links = linkRows.map((l) => ({ id: `${l.source}|${l.type}|${l.target}`, ...l }));
  const degree = {};
  for (const e of links) {
    degree[e.source] = (degree[e.source] || 0) + 1;
    degree[e.target] = (degree[e.target] || 0) + 1;
  }
  for (const n of nodes) n.degree = degree[n.id] || 0;

  const documents = {};
  for (const { doc } of docRows) documents[doc.id] = doc;

  return {
    rev,
    value: {
      nodes,
      nodesById: new Map(nodes.map((n) => [n.id, n])),
      links,
      linksById: new Map(links.map((l) => [l.id, l])),
      documents,
    },
  };
}

/** Grafo aggregato. In cache finché la revisione nel database non cambia. */
export async function getDerived() {
  const rev = await currentRev();
  if (cache?.rev === rev) return cache.value;
  if (!pending || pending.rev !== rev) {
    const p = loadDerived(rev).then((c) => {
      if (!cache || c.rev >= cache.rev) cache = c;
      return c.value;
    }).finally(() => {
      if (pending === entry) pending = null;
    });
    const entry = { rev, promise: p };
    pending = entry;
  }
  return pending.promise;
}

/** Default per GET /api/graph: oltre qualche migliaio di nodi la vista 3D non è più leggibile. */
const defaultLimit = () => config.graph.maxNodes;

const linksAmong = (links, ids) => links.filter((l) => ids.has(l.source) && ids.has(l.target));

/**
 * Grafo per la visualizzazione: le `limit` entità più collegate e le relazioni fra di esse.
 * `meta` riporta i totali, così il client sa se sta vedendo solo una parte del grafo.
 */
export async function getGraph({ limit = defaultLimit() } = {}) {
  const { nodes, links, documents } = await getDerived();
  const max = Math.max(1, Math.trunc(limit) || defaultLimit());
  const meta = {
    totalNodes: nodes.length,
    totalLinks: links.length,
    totalDocuments: Object.keys(documents).length,
    truncated: nodes.length > max,
  };
  if (!meta.truncated) return { nodes, links, meta };
  const top = [...nodes].sort((a, b) => b.degree - a.degree || a.id.localeCompare(b.id)).slice(0, max);
  const ids = new Set(top.map((n) => n.id));
  return { nodes: top, links: linksAmong(links, ids), meta };
}

/** Grafo completo (export GraphML). */
export async function getFullGraph() {
  const { nodes, links } = await getDerived();
  return { nodes, links };
}

/**
 * Entità richieste (più i loro vicini se `hops` = 1) con tutte le relazioni incidenti.
 * Serve al client per caricare su richiesta le parti del grafo non ancora visualizzate.
 */
export async function getSubgraph(ids, { hops = 0 } = {}) {
  const { nodesById, links } = await getDerived();
  const wanted = new Set(ids.filter((id) => nodesById.has(id)));
  const incident = links.filter((l) => wanted.has(l.source) || wanted.has(l.target));
  const nodeIds = new Set(wanted);
  if (hops >= 1) for (const l of incident) { nodeIds.add(l.source); nodeIds.add(l.target); }
  return {
    nodes: [...nodeIds].map((id) => nodesById.get(id)),
    links: incident.filter((l) => nodeIds.has(l.source) && nodeIds.has(l.target)),
  };
}

const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Ricerca per nome, alias e descrizione su tutto il grafo (anche la parte non visualizzata). */
export async function searchEntities(query, { limit = 50, exclude } = {}) {
  const q = fold(query.trim());
  if (!q) return [];
  const { nodes } = await getDerived();
  const scored = [];
  for (const n of nodes) {
    if (n.id === exclude) continue;
    const name = fold(n.name);
    const names = fold([n.name, ...n.aliases].join(' '));
    let score = 0;
    if (name === q) score = 4;
    else if (name.startsWith(q)) score = 3;
    else if (names.includes(q)) score = 2;
    else if (fold(n.descriptions.join(' ')).includes(q)) score = 1;
    if (score) scored.push({ n, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || b.n.degree - a.n.degree)
    .slice(0, Math.min(200, Math.max(1, limit)))
    .map((x) => x.n);
}

/** Metadati dei documenti richiesti (senza testo), nell'ordine dato. */
export async function getDocuments(ids) {
  const { documents } = await getDerived();
  return ids.map((id) => documents[id]).filter(Boolean);
}

/** Documenti completi di testo, letti da Neo4j. */
export async function getDocumentsWithText(ids) {
  if (!ids.length) return [];
  const rows = await read(`
    UNWIND range(0, size($ids) - 1) AS i
    MATCH (d:Document {id: $ids[i]})
    RETURN d {.id, .title, .team, .channel, .authors, .date, .url, .text} AS doc
    ORDER BY i`, { ids });
  return rows.map((r) => r.doc);
}

export async function getDocument(id) {
  const [doc] = await getDocumentsWithText([id]);
  if (!doc) throw httpError(404, 'Documento non trovato');
  return doc;
}

async function requireNode(id) {
  const node = (await getDerived()).nodesById.get(id);
  if (!node) throw httpError(404, 'Entità non trovata');
  return node;
}

// ---------------------------------------------------------------------------
// Esplorazione: percorso più breve e vicinato (calcolati da Neo4j)
// ---------------------------------------------------------------------------

/**
 * Percorso di costo minimo (non orientato) fra due entità.
 * Restituisce { nodes: [id…], links: [link…] } oppure null se non sono collegate.
 */
export async function shortestPath(from, to) {
  await requireNode(from);
  await requireNode(to);
  if (from === to) return { nodes: [from], links: [] };
  const [row] = await read(`
    MATCH (a:Entity {key: $from}), (b:Entity {key: $to})
    CALL apoc.algo.dijkstra(a, b, 'RELATES', 'cost', 1.0, 1) YIELD path
    RETURN [n IN nodes(path) | n.key] AS nodes,
           [r IN relationships(path) | startNode(r).key + '|' + r.type + '|' + endNode(r).key] AS links`,
  { from, to });
  if (!row) return null;
  const { linksById } = await getDerived();
  return { nodes: row.nodes, links: row.links.map((id) => linksById.get(id)).filter(Boolean) };
}

/** Entità entro `hops` salti (1–3) da `id`, inclusa `id`. */
export async function neighborhood(id, hops) {
  await requireNode(id);
  const maxLevel = Math.min(3, Math.max(1, Number(hops) || 1));
  const [row] = await read(`
    MATCH (e:Entity {key: $id})
    CALL apoc.path.subgraphNodes(e, {relationshipFilter: 'RELATES', maxLevel: $maxLevel}) YIELD node
    RETURN collect(node.key) AS ids`,
  { id, maxLevel: int(maxLevel) });
  return row?.ids || [id];
}

// ---------------------------------------------------------------------------
// Modifiche manuali alle entità
// ---------------------------------------------------------------------------

export async function editNode(id, { name, type }) {
  await requireNode(id);
  const set = {};
  if (name !== undefined) {
    const clean = String(name).trim();
    if (!clean) throw httpError(400, 'Il nome non può essere vuoto');
    set.editName = clean;
  }
  if (type !== undefined) {
    if (!ENTITY_TYPES.includes(type)) throw httpError(400, 'Tipo non valido');
    set.editType = type;
  }
  await writeTx(async (tx) => {
    await tx.run('MATCH (e:Entity {key: $id}) SET e += $set', { id, set });
    await tx.run(BUMP_REV);
  });
  return (await getDerived()).nodesById.get(id);
}

/** Unisce `fromId` in `intoId`: menzioni, relazioni e rinvii passano all'entità di destinazione. */
export async function mergeNodes(fromId, intoId) {
  await requireNode(fromId);
  const into = await requireNode(intoId);
  if (fromId === intoId) throw httpError(400, 'Non puoi unire un\'entità con sé stessa');
  await writeTx(async (tx) => {
    await tx.run(`
      MATCH (f:Entity {key: $from}), (i:Entity {key: $into})
      CALL (f, i) {
        MATCH (d)-[m:MENTIONS]->(f)
        CREATE (d)-[m2:MENTIONS]->(i) SET m2 = properties(m)
        DELETE m
      }
      CALL (f, i) {
        MATCH (f)-[r:RELATES]->(x) WHERE x <> i
        CREATE (i)-[r2:RELATES]->(x) SET r2 = properties(r)
        DELETE r
      }
      CALL (f, i) {
        MATCH (x)-[r:RELATES]->(f) WHERE x <> i
        CREATE (x)-[r2:RELATES]->(i) SET r2 = properties(r)
        DELETE r
      }
      CALL (f, i) {
        // Le relazioni fra le due entità diventerebbero anelli su sé stessa.
        MATCH (f)-[r:RELATES]-(i)
        DELETE r
      }
      CALL (f) {
        // Chi rinviava a f ora rinvia direttamente alla nuova destinazione.
        MATCH (x:Entity {mergedInto: f.key})
        SET x.mergedInto = $into
      }
      SET f.mergedInto = $into
      REMOVE f.editName, f.editType, f.embedding, f.embeddingHash
      // L'utente ha scelto il nome di destinazione: lo fissiamo, così le menzioni future
      // della variante unita non lo sostituiscono per frequenza.
      SET i.editName = coalesce(i.editName, $intoName)`,
    { from: fromId, into: intoId, intoName: into.name });
    await tx.run(BUMP_REV);
  });
  return (await getDerived()).nodesById.get(intoId);
}

/** Elimina un'entità: resterà ignorata anche nelle importazioni future. */
export async function deleteNode(id) {
  await requireNode(id);
  await writeTx(async (tx) => {
    await tx.run(`
      MATCH (e:Entity {key: $id})
      CALL (e) { MATCH ()-[m:MENTIONS]->(e) DELETE m }
      CALL (e) { MATCH (e)-[r:RELATES]-() DELETE r }
      SET e.deleted = true
      REMOVE e.embedding, e.embeddingHash`, { id });
    await tx.run(BUMP_REV);
  });
}

// ---------------------------------------------------------------------------
// Backup / ripristino / reset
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

/** Esporta documenti e modifiche manuali nel formato di backup JSON (v2). */
export async function exportStore() {
  const store = emptyStore();
  const docs = await read('MATCH (d:Document) RETURN d {.*} AS d ORDER BY d.id');
  for (const { d } of docs) {
    let extraction = { entities: [], relations: [] };
    try { extraction = JSON.parse(d.extraction); } catch { /* estrazione illeggibile: vuota */ }
    store.documents[d.id] = { ...d, hash: d.hash ?? null, extraction };
  }
  const edits = await read(`
    MATCH (e:Entity)
    WHERE e.editName IS NOT NULL OR e.editType IS NOT NULL OR e.deleted IS NOT NULL OR e.mergedInto IS NOT NULL
    RETURN e.key AS key, e.editName AS name, e.editType AS type, e.deleted AS deleted, e.mergedInto AS mergedInto`);
  for (const e of edits) {
    if (e.mergedInto) store.edits.merges[e.key] = e.mergedInto;
    const edit = {};
    if (e.name) edit.name = e.name;
    if (e.type) edit.type = e.type;
    if (e.deleted) edit.deleted = true;
    if (Object.keys(edit).length) store.edits.nodes[e.key] = edit;
  }
  return store;
}

const IMPORT_BATCH = 100;

/** Sostituisce l'intero grafo con il contenuto di un backup. Restituisce il numero di documenti. */
export async function importStore(raw) {
  const store = parseStore(raw);
  await clearGraph();

  // Le catene di unioni (a → b → c) diventano rinvii diretti (a → c).
  const { merges, nodes } = store.edits;
  const resolve = (key) => {
    for (let i = 0; i < 25 && merges[key]; i++) key = merges[key];
    return key;
  };
  const edits = new Map();
  for (const [key, e] of Object.entries(nodes)) {
    edits.set(key, { key, editName: e.name || null, editType: e.type || null, deleted: e.deleted ? true : null, mergedInto: null });
  }
  for (const key of Object.keys(merges)) {
    const target = resolve(key);
    if (target === key) continue;
    edits.set(key, { ...(edits.get(key) || { key, editName: null, editType: null, deleted: null }), mergedInto: target });
  }
  await writeTx(async (tx) => {
    await tx.run(`
      UNWIND $edits AS x
      MERGE (e:Entity {key: x.key})
      SET e.editName = x.editName, e.editType = x.editType, e.deleted = x.deleted, e.mergedInto = x.mergedInto`,
    { edits: [...edits.values()] });
  });

  const docs = Object.values(store.documents);
  for (let i = 0; i < docs.length; i += IMPORT_BATCH) {
    const batch = docs.slice(i, i + IMPORT_BATCH);
    await writeTx(async (tx) => {
      for (const d of batch) await writeDocument(tx, toRecord(d, d.extraction, d.hash ?? null));
    });
  }
  await writeTx((tx) => tx.run(BUMP_REV));
  return docs.length;
}

/** Svuota il grafo: documenti, entità e modifiche manuali. Configurazione e metadati restano. */
export async function clearGraph() {
  await autoCommit(`
    MATCH (n) WHERE n:Document OR n:Entity
    CALL (n) { DETACH DELETE n } IN TRANSACTIONS OF 5000 ROWS`);
  await writeTx((tx) => tx.run(BUMP_REV));
}

export async function stats() {
  const [row] = await read('MATCH (d:Document) RETURN count(d) AS documents');
  return { documents: row.documents };
}
