import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keywordSearch, tokens } from '../services/ask.js';

test('tokens rimuove stopword e parole corte', () => {
  assert.deepEqual(tokens('Chi lavora sul progetto Atlas?'), ['lavora', 'progetto', 'atlas']);
});

test('keywordSearch privilegia il match sul nome', () => {
  const nodes = [
    { id: 'atlas', name: 'Atlas', aliases: [], descriptions: ['progetto SAP'] },
    { id: 'sara', name: 'Sara', aliases: [], descriptions: ['lavora sul progetto Atlas'] },
    { id: 'altro', name: 'Altro', aliases: [], descriptions: [] },
  ];
  const res = keywordSearch(nodes, 'Chi lavora su Atlas?');
  assert.equal(res[0].id, 'atlas');
  assert.ok(res.some((r) => r.id === 'sara'));
  assert.ok(!res.some((r) => r.id === 'altro'));
});
