import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeDb, needsDb } from './helpers.js';
import * as g from '../models/Graph.js';

after(closeDb);

const doc = (id, text, extra = {}) => ({ id, title: id, team: 'Eng', channel: 'Gen', authors: ['Anna Neri'], text, ...extra });
const bare = (id, text = id) => doc(id, text, { team: null, channel: null, authors: [] });
const node = async (name) => (await g.getGraph()).nodes.find((n) => n.name === name || n.aliases.includes(name));

// ---- Proiezione (senza database) ----

test('projectDocument: struttura dai metadati ed estremi di relazione non dichiarati', () => {
  const p = g.projectDocument({
    ...doc('d1', 'x'),
    extraction: {
      entities: [{ name: 'Atlas', type: 'Project' }],
      relations: [{ source: 'Atlas', target: 'SAP', type: 'integra con' }],
    },
  });
  const byRaw = (raw) => p.mentions.filter((m) => m.raw === raw);
  assert.equal(byRaw('eng')[0].type, 'Team');
  assert.equal(byRaw('eng gen')[0].type, 'Canale');
  assert.equal(byRaw('atlas').length, 1, 'un\'entità dichiarata non riceve una seconda menzione come estremo');
  assert.equal(byRaw('sap')[0].weight, 0.01, 'l\'estremo non dichiarato pesa pochissimo nel voto sul tipo');
  assert.ok(p.relations.some((r) => r.s === 'eng gen' && r.t === 'eng' && r.type === 'parte_di'));
  assert.ok(p.relations.some((r) => r.s === 'atlas' && r.t === 'sap' && r.type === 'integra_con'));
});

test('resolveProjection applica rinvii ed eliminazioni e scarta gli anelli', () => {
  const projection = {
    mentions: [
      { raw: 'marco', name: 'Marco', type: 'Persona', weight: 1, description: '' },
      { raw: 'marco bianchi', name: 'Marco Bianchi', type: 'Persona', weight: 1, description: '' },
      { raw: 'obsoleto', name: 'Obsoleto', type: 'Argomento', weight: 1, description: '' },
    ],
    relations: [
      { s: 'marco', t: 'marco bianchi', type: 'alias' },
      { s: 'marco', t: 'obsoleto', type: 'usa' },
      { s: 'marco', t: 'kubernetes', type: 'usa' },
      { s: 'marco bianchi', t: 'kubernetes', type: 'usa' },
    ],
  };
  const resolution = new Map([
    ['marco', { key: 'marco bianchi', deleted: false }],
    ['obsoleto', { key: 'obsoleto', deleted: true }],
  ]);
  const { mentions, relations } = g.resolveProjection(projection, resolution);
  assert.deepEqual(mentions.map((m) => m.key), ['marco bianchi', 'marco bianchi']);
  assert.deepEqual(relations, [{ s: 'marco bianchi', t: 'kubernetes', type: 'usa', count: 2, cost: 1 }]);
});

// ---- Integrazione con Neo4j ----

test('costruisce nodi strutturali ed estratti, con voto sul tipo', needsDb, async () => {
  await g.clearGraph();
  await g.putDocument(doc('d1', 'a'), {
    entities: [{ name: 'Atlas', type: 'Project', description: 'Integrazione SAP' }, { name: 'SAP', type: 'Tecnologia' }],
    relations: [{ source: 'Atlas', target: 'SAP', type: 'integra' }, { source: 'Atlas', target: 'Anna Neri', type: 'gestito da' }],
  });
  const { nodes, links } = await g.getGraph();
  const [d1] = await g.getDocumentsWithText(['d1']);
  assert.equal((await node('Atlas')).type, 'Progetto');
  assert.deepEqual((await node('Atlas')).descriptions, ['Integrazione SAP']);
  assert.equal((await node('Eng')).type, 'Team');
  assert.equal((await node('Eng / Gen')).type, 'Canale');
  // L'estremo di relazione senza tipo non sovrascrive il tipo strutturale.
  assert.equal((await node('Anna Neri')).type, 'Persona');
  assert.ok(links.some((l) => l.type === 'gestito_da' && l.sources.includes('d1')));
  assert.ok(nodes.every((n) => typeof n.degree === 'number'));
  assert.equal(d1.text, 'a');
  assert.equal(d1.extraction, undefined, 'l\'estrazione grezza non va al browser');
});

test('documentStatus rileva documenti nuovi, invariati e modificati', needsDb, async () => {
  await g.clearGraph();
  await g.putDocument(doc('d1', 'testo'), { entities: [], relations: [] });
  assert.equal(await g.documentStatus(doc('d1', 'testo')), 'unchanged');
  assert.equal(await g.documentStatus(doc('d1', 'testo + risposta')), 'changed');
  assert.equal(await g.documentStatus(doc('d2', 'x')), 'new');
});

test('rielaborare un documento sostituisce la vecchia estrazione', needsDb, async () => {
  await g.clearGraph();
  await g.putDocument(doc('d1', 'v1'), { entities: [{ name: 'Jenkins', type: 'Tecnologia' }], relations: [] });
  await g.putDocument(doc('d1', 'v2'), { entities: [{ name: 'GitLab CI', type: 'Tecnologia' }], relations: [] });
  assert.equal(await node('Jenkins'), undefined);
  assert.ok(await node('GitLab CI'));
});

test('rinomina, cambio tipo, unione ed eliminazione persistono fra le rielaborazioni', needsDb, async () => {
  await g.clearGraph();
  await g.putDocument(doc('d1', 'a'), {
    entities: [{ name: 'Marco', type: 'Persona' }, { name: 'K8s', type: 'Argomento' }],
    relations: [{ source: 'Marco', target: 'K8s', type: 'usa' }],
  });
  await g.putDocument(doc('d2', 'b'), {
    entities: [{ name: 'Marco Bianchi', type: 'Persona', description: 'Platform' }, { name: 'Obsoleto', type: 'Argomento' }],
    relations: [],
  });

  await g.editNode((await node('K8s')).id, { name: 'Kubernetes', type: 'Tecnologia' });
  await g.mergeNodes((await node('Marco')).id, (await node('Marco Bianchi')).id);
  await g.deleteNode((await node('Obsoleto')).id);

  const check = async () => {
    const k = await node('Kubernetes');
    assert.equal(k.type, 'Tecnologia');
    assert.ok(k.edited);
    const marco = await node('Marco Bianchi');
    assert.ok(marco.aliases.includes('Marco'));
    assert.ok(['d1', 'd2'].every((d) => marco.sources.includes(d)));
    assert.ok((await g.getGraph()).links.some((l) => l.source === marco.id && l.target === k.id));
    assert.equal(await node('Obsoleto'), undefined);
  };
  await check();
  // Una nuova importazione che menziona di nuovo le stesse entità.
  await g.putDocument(doc('d3', 'c'), { entities: [{ name: 'Obsoleto' }, { name: 'Marco', type: 'Persona' }], relations: [] });
  await check();
  // Rielaborare il documento originale non annulla l'unione.
  await g.putDocument(doc('d1', 'a2'), {
    entities: [{ name: 'Marco', type: 'Persona' }, { name: 'K8s', type: 'Argomento' }],
    relations: [{ source: 'Marco', target: 'K8s', type: 'usa' }],
  });
  await check();
  const marcoId = (await node('Marco Bianchi')).id;
  await assert.rejects(g.mergeNodes(marcoId, marcoId), /sé stessa/);
  await assert.rejects(g.editNode('non-esiste', { name: 'x' }), /non trovata/);
});

test('unioni a catena: chi rinviava all\'entità unita segue la nuova destinazione', needsDb, async () => {
  await g.clearGraph();
  await g.putDocument(bare('d1'), {
    entities: [{ name: 'Alfa', type: 'Progetto' }, { name: 'Beta', type: 'Progetto' }, { name: 'Gamma', type: 'Progetto' }],
    relations: [{ source: 'Alfa', target: 'Gamma', type: 'dipende da' }],
  });
  await g.mergeNodes('alfa', 'beta');
  await g.mergeNodes('beta', 'gamma');
  // La relazione Alfa → Gamma ora unirebbe Gamma a sé stessa: scompare.
  assert.equal((await g.getGraph()).links.length, 0);
  await g.putDocument(bare('d2'), { entities: [{ name: 'Alfa', type: 'Progetto' }], relations: [] });
  const gamma = await node('Gamma');
  assert.ok(gamma.aliases.includes('Alfa') && gamma.sources.includes('d2'));
});

test('removeDocument elimina le entità citate solo da quel documento', needsDb, async () => {
  await g.clearGraph();
  await g.putDocument(bare('d1', 'a'), { entities: [{ name: 'Solo D1', type: 'Argomento' }], relations: [] });
  assert.ok(await node('Solo D1'));
  assert.equal(await g.removeDocument('d1'), true);
  assert.equal(await node('Solo D1'), undefined);
  assert.equal(await g.removeDocument('d1'), false);
  assert.deepEqual(await g.stats(), { documents: 0 });
});

test('shortestPath preferisce le relazioni di contenuto a quelle strutturali', needsDb, async () => {
  await g.clearGraph();
  // Anna e Bruno sono entrambi attivi nel canale (costo 3 + 3), ma collegati anche via Atlas e SAP (1 + 1 + 1).
  await g.putDocument(doc('d1', 'a', { authors: ['Anna', 'Bruno'] }), {
    entities: [{ name: 'Atlas', type: 'Progetto' }, { name: 'SAP', type: 'Tecnologia' }],
    relations: [
      { source: 'Anna', target: 'Atlas', type: 'lavora su' },
      { source: 'Atlas', target: 'SAP', type: 'usa' },
      { source: 'SAP', target: 'Bruno', type: 'gestito da' },
    ],
  });
  const path = await g.shortestPath('anna', 'bruno');
  assert.deepEqual(path.nodes, ['anna', 'atlas', 'sap', 'bruno']);
  assert.deepEqual(path.links.map((l) => l.type), ['lavora_su', 'usa', 'gestito_da']);
  assert.ok(path.links.every((l) => l.id && l.weight >= 1));
  assert.deepEqual(await g.shortestPath('anna', 'anna'), { nodes: ['anna'], links: [] });

  await g.putDocument(bare('d2'), { entities: [{ name: 'Isola', type: 'Argomento' }], relations: [] });
  assert.equal(await g.shortestPath('anna', 'isola'), null);
});

test('neighborhood rispetta il numero di salti, ignorando la direzione', needsDb, async () => {
  await g.clearGraph();
  await g.putDocument(bare('d1'), {
    entities: ['Alfa', 'Beta', 'Gamma', 'Delta'].map((name) => ({ name, type: 'Argomento' })),
    relations: [
      { source: 'Alfa', target: 'Beta', type: 'x' },
      { source: 'Gamma', target: 'Beta', type: 'x' },
      { source: 'Gamma', target: 'Delta', type: 'x' },
    ],
  });
  assert.deepEqual((await g.neighborhood('alfa', 1)).sort(), ['alfa', 'beta']);
  assert.deepEqual((await g.neighborhood('alfa', 2)).sort(), ['alfa', 'beta', 'gamma']);
  assert.deepEqual((await g.neighborhood('alfa', 3)).sort(), ['alfa', 'beta', 'delta', 'gamma']);
});

test('caricamento parziale: limite, sottografo, ricerca e documenti su richiesta', needsDb, async () => {
  await g.clearGraph();
  // Hub collegato a tre foglie; "Isolato" senza relazioni.
  await g.putDocument(bare('d1', 'testo lungo del thread'), {
    entities: ['Hub', 'Foglia Uno', 'Foglia Due', 'Foglia Tre', 'Isolato'].map((name) => ({ name, type: 'Argomento', description: `desc ${name}` })),
    relations: ['Foglia Uno', 'Foglia Due', 'Foglia Tre'].map((t) => ({ source: 'Hub', target: t, type: 'include' })),
  });

  const full = await g.getGraph();
  assert.equal(full.meta.truncated, false);
  assert.deepEqual([full.meta.totalNodes, full.meta.totalLinks, full.meta.totalDocuments], [5, 3, 1]);
  assert.equal(full.documents, undefined, 'il grafo non trasporta più i documenti');

  const part = await g.getGraph({ limit: 2 });
  assert.equal(part.meta.truncated, true);
  assert.equal(part.nodes.length, 2);
  assert.equal(part.nodes[0].id, 'hub', 'prima le entità più collegate');
  assert.ok(part.links.every((l) => part.nodes.some((n) => n.id === l.source) && part.nodes.some((n) => n.id === l.target)));

  const sub0 = await g.getSubgraph(['foglia due', 'non-esiste']);
  assert.deepEqual(sub0.nodes.map((n) => n.id), ['foglia due']);
  assert.equal(sub0.links.length, 0, 'senza vicini, la relazione con Hub resta fuori');
  const sub1 = await g.getSubgraph(['foglia due'], { hops: 1 });
  assert.deepEqual(sub1.nodes.map((n) => n.id).sort(), ['foglia due', 'hub']);
  assert.equal(sub1.links.length, 1);

  assert.deepEqual((await g.searchEntities('foglia')).map((n) => n.id).sort(), ['foglia due', 'foglia tre', 'foglia uno']);
  assert.equal((await g.searchEntities('HUB'))[0].id, 'hub');
  assert.deepEqual((await g.searchEntities('desc isolato')).map((n) => n.id), ['isolato'], 'cerca anche nelle descrizioni');
  assert.deepEqual(await g.searchEntities('hub', { exclude: 'hub' }), []);

  const [meta] = await g.getDocuments(['d1', 'manca']);
  assert.equal(meta.id, 'd1');
  assert.equal(meta.text, undefined);
  assert.equal((await g.getDocument('d1')).text, 'testo lungo del thread');
  await assert.rejects(g.getDocument('manca'), /non trovato/);
});

test('backup: export/import con modifiche manuali e migrazione dal formato v1', needsDb, async () => {
  await g.clearGraph();
  await g.putDocument(doc('d1', 'a'), {
    entities: [{ name: 'Atlas', type: 'Progetto' }, { name: 'Atlas Project', type: 'Progetto' }, { name: 'Vecchio', type: 'Argomento' }],
    relations: [],
  });
  await g.mergeNodes('atlas project', 'atlas');
  await g.editNode('atlas', { type: 'Cliente' });
  await g.deleteNode('vecchio');
  const backup = JSON.parse(JSON.stringify(await g.exportStore()));
  assert.equal(backup.version, 2);
  assert.equal(backup.edits.merges['atlas project'], 'atlas');
  assert.equal(backup.edits.nodes.vecchio.deleted, true);

  await g.clearGraph();
  assert.equal(await g.importStore(backup), 1);
  const atlas = await node('Atlas');
  assert.equal(atlas.type, 'Cliente');
  assert.ok(atlas.aliases.includes('Atlas Project'));
  assert.equal(await node('Vecchio'), undefined);
  assert.equal(await g.documentStatus(doc('d1', 'a')), 'unchanged');

  const v1 = {
    nodes: {
      atlas: { id: 'atlas', name: 'Atlas', type: 'Progetto', descriptions: ['desc'], aliases: [], sources: ['x'] },
      sap: { id: 'sap', name: 'SAP', type: 'Tecnologia', descriptions: [], aliases: [], sources: ['x'] },
    },
    edges: { e: { id: 'e', source: 'atlas', target: 'sap', type: 'usa', weight: 1, sources: ['x'] } },
    documents: { x: { id: 'x', title: 'X', text: 't', authors: [] } },
  };
  await g.importStore(v1);
  assert.equal((await node('Atlas')).descriptions[0], 'desc');
  assert.ok((await g.getGraph()).links.some((l) => l.type === 'usa'));
  assert.equal(await g.documentStatus({ id: 'x', text: 'qualsiasi' }), 'unchanged');
  await assert.rejects(g.importStore({ foo: 1 }));
});
