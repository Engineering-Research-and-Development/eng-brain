import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neighborhood, shortestPath } from './paths.js';

const L = (source, target, type = 'usa') => ({ source, target, type });

test('shortestPath trova il percorso ignorando la direzione delle relazioni', () => {
  const links = [L('a', 'b'), L('c', 'b'), L('c', 'd')];
  assert.deepEqual(shortestPath(links, 'a', 'd').nodes, ['a', 'b', 'c', 'd']);
  assert.equal(shortestPath(links, 'a', 'zz'), null);
  assert.deepEqual(shortestPath(links, 'a', 'a'), { nodes: ['a'], links: [] });
});

test('shortestPath preferisce le relazioni di contenuto a quelle strutturali', () => {
  const links = [
    L('anna', 'canale', 'attivo_in'), L('bruno', 'canale', 'attivo_in'), // costo 6
    L('anna', 'atlas', 'lavora_su'), L('atlas', 'sap', 'usa'), L('sap', 'bruno', 'gestito_da'), // costo 3
  ];
  assert.deepEqual(shortestPath(links, 'anna', 'bruno').nodes, ['anna', 'atlas', 'sap', 'bruno']);
});

test('neighborhood rispetta il numero di salti', () => {
  const links = [L('a', 'b'), L('b', 'c'), L('c', 'd')];
  assert.deepEqual([...neighborhood(links, 'a', 1)].sort(), ['a', 'b']);
  assert.deepEqual([...neighborhood(links, 'a', 2)].sort(), ['a', 'b', 'c']);
});
