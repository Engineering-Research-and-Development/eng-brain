import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlToText, normalizeImport } from '../services/sources.js';
import { parseJsonLoose } from '../services/llm.js';

test('parseJsonLoose tollera code fence, testo extra, <think> e virgole finali', () => {
  const raw = '<think>ragiono…</think>Ecco il risultato:\n```json\n{"entities":[{"name":"A",},],"relations":[]}\n```\nFine.';
  assert.deepEqual(parseJsonLoose(raw), { entities: [{ name: 'A' }], relations: [] });
  assert.throws(() => parseJsonLoose('nessun json qui'));
});

test('htmlToText converte l\'HTML dei messaggi Teams', () => {
  assert.equal(htmlToText('<p>Ciao&nbsp;<b>Marco</b></p><p>a&amp;b</p>'), 'Ciao Marco\na&b');
});

test('normalizeImport: export Teams → un documento per thread', () => {
  const docs = normalizeImport({
    teams: [{
      name: 'Eng',
      channels: [{
        name: 'Gen',
        messages: [
          { id: 'm1', from: 'Anna', date: '2026-01-02T10:00:00Z', text: 'Primo', replies: [{ from: 'Bo', date: '2026-01-02T11:00:00Z', text: 'Risposta' }] },
          { id: 'm2', from: 'Anna', text: '' },
        ],
      }],
    }],
  });
  assert.equal(docs.length, 1);
  assert.equal(docs[0].id, 'Eng/Gen/m1');
  assert.deepEqual(docs[0].authors, ['Anna', 'Bo']);
  assert.match(docs[0].text, /\[2026-01-02\] Bo: Risposta/);
});

test('normalizeImport: risposta Graph ignora i messaggi di sistema', () => {
  const docs = normalizeImport({
    value: [
      { id: '1', messageType: 'message', createdDateTime: '2026-01-01T00:00:00Z', from: { user: { displayName: 'Ugo' } }, body: { contentType: 'html', content: '<p>Ciao</p>' } },
      { id: '2', messageType: 'systemEventMessage', createdDateTime: '2026-01-01T00:00:00Z', body: { content: '' } },
    ],
  }, 'canale.json');
  assert.equal(docs.length, 1);
  assert.equal(docs[0].channel, 'canale');
  assert.equal(docs[0].authors[0], 'Ugo');
});

test('normalizeImport: testo semplice e lista di documenti', () => {
  assert.equal(normalizeImport('# Nota\ntesto', 'nota.md')[0].title, 'nota.md');
  assert.equal(normalizeImport([{ title: 'T', text: 'x' }, { title: 'vuoto' }], 'docs.json').length, 1);
  assert.throws(() => normalizeImport({ foo: 1 }, 'x.json'));
});
