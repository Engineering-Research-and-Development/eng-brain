import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let g;
before(async () => {
  // Archivio isolato in una cartella temporanea: i dati reali non vengono toccati.
  process.env.ENGBRAIN_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'engbrain-test-'));
  g = await import('../graphStore.js');
});

const doc = (id, text, extra = {}) => ({ id, title: id, team: 'Eng', channel: 'Gen', authors: ['Anna Neri'], text, ...extra });
const node = (name) => g.getGraph().nodes.find((n) => n.name === name || n.aliases.includes(name));

test('costruisce nodi strutturali ed estratti, con voto sul tipo', () => {
  g.clearGraph();
  g.putDocument(doc('d1', 'a'), {
    entities: [{ name: 'Atlas', type: 'Project', description: 'Integrazione SAP' }, { name: 'SAP', type: 'Tecnologia' }],
    relations: [{ source: 'Atlas', target: 'SAP', type: 'integra' }, { source: 'Atlas', target: 'Anna Neri', type: 'gestito da' }],
  });
  const { nodes, links } = g.getGraph();
  assert.equal(node('Atlas').type, 'Progetto');
  assert.equal(node('Eng').type, 'Team');
  assert.equal(node('Eng / Gen').type, 'Canale');
  // L'estremo di relazione senza tipo non sovrascrive il tipo strutturale.
  assert.equal(node('Anna Neri').type, 'Persona');
  assert.ok(links.some((l) => l.type === 'gestito_da'));
  assert.ok(nodes.every((n) => typeof n.degree === 'number'));
});

test('documentStatus rileva documenti nuovi, invariati e modificati', () => {
  g.clearGraph();
  g.putDocument(doc('d1', 'testo'), { entities: [], relations: [] });
  assert.equal(g.documentStatus(doc('d1', 'testo')), 'unchanged');
  assert.equal(g.documentStatus(doc('d1', 'testo + risposta')), 'changed');
  assert.equal(g.documentStatus(doc('d2', 'x')), 'new');
});

test('rielaborare un documento sostituisce la vecchia estrazione', () => {
  g.clearGraph();
  g.putDocument(doc('d1', 'v1'), { entities: [{ name: 'Jenkins', type: 'Tecnologia' }], relations: [] });
  g.putDocument(doc('d1', 'v2'), { entities: [{ name: 'GitLab CI', type: 'Tecnologia' }], relations: [] });
  assert.equal(node('Jenkins'), undefined);
  assert.ok(node('GitLab CI'));
});

test('rinomina, cambio tipo, unione ed eliminazione persistono fra le rielaborazioni', () => {
  g.clearGraph();
  g.putDocument(doc('d1', 'a'), {
    entities: [{ name: 'Marco', type: 'Persona' }, { name: 'K8s', type: 'Argomento' }],
    relations: [{ source: 'Marco', target: 'K8s', type: 'usa' }],
  });
  g.putDocument(doc('d2', 'b'), {
    entities: [{ name: 'Marco Bianchi', type: 'Persona', description: 'Platform' }, { name: 'Obsoleto', type: 'Argomento' }],
    relations: [],
  });

  g.editNode(node('K8s').id, { name: 'Kubernetes', type: 'Tecnologia' });
  g.mergeNodes(node('Marco').id, node('Marco Bianchi').id);
  g.deleteNode(node('Obsoleto').id);

  const check = () => {
    const k = node('Kubernetes');
    assert.equal(k.type, 'Tecnologia');
    assert.ok(k.edited);
    const marco = node('Marco Bianchi');
    assert.ok(marco.aliases.includes('Marco'));
    assert.ok(['d1', 'd2'].every((d) => marco.sources.includes(d)));
    assert.ok(g.getGraph().links.some((l) => l.source === marco.id && l.target === k.id));
    assert.equal(node('Obsoleto'), undefined);
  };
  check();
  // Una nuova importazione che menziona di nuovo le stesse entità.
  g.putDocument(doc('d3', 'c'), { entities: [{ name: 'Obsoleto' }, { name: 'Marco', type: 'Persona' }], relations: [] });
  check();
  assert.throws(() => g.mergeNodes(node('Marco Bianchi').id, node('Marco Bianchi').id), /sé stessa/);
});

test('removeDocument elimina le entità citate solo da quel documento', () => {
  g.clearGraph();
  g.putDocument(doc('d1', 'a', { team: null, channel: null, authors: [] }), { entities: [{ name: 'Solo D1', type: 'Argomento' }], relations: [] });
  assert.ok(node('Solo D1'));
  g.removeDocument('d1');
  assert.equal(node('Solo D1'), undefined);
});

test('backup: export/import e migrazione dal formato v1', () => {
  g.clearGraph();
  g.putDocument(doc('d1', 'a'), { entities: [{ name: 'Atlas', type: 'Progetto' }], relations: [] });
  const backup = JSON.parse(JSON.stringify(g.exportStore()));
  g.clearGraph();
  assert.equal(g.importStore(backup), 1);
  assert.ok(node('Atlas'));

  const v1 = {
    nodes: {
      atlas: { id: 'atlas', name: 'Atlas', type: 'Progetto', descriptions: ['desc'], aliases: [], sources: ['x'] },
      sap: { id: 'sap', name: 'SAP', type: 'Tecnologia', descriptions: [], aliases: [], sources: ['x'] },
    },
    edges: { e: { id: 'e', source: 'atlas', target: 'sap', type: 'usa', weight: 1, sources: ['x'] } },
    documents: { x: { id: 'x', title: 'X', text: 't', authors: [] } },
  };
  g.importStore(v1);
  assert.equal(node('Atlas').descriptions[0], 'desc');
  assert.ok(g.getGraph().links.some((l) => l.type === 'usa'));
  assert.equal(g.documentStatus({ id: 'x', text: 'qualsiasi' }), 'unchanged');
  assert.throws(() => g.importStore({ foo: 1 }));
});
