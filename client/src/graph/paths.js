import { idOf } from './useGraphData.js';

// Le relazioni strutturali (persona → canale → team) collegano quasi tutto: costano di più,
// così il percorso preferisce i legami di contenuto (lavora su, usa, cliente di…).
const STRUCTURAL = new Set(['attivo_in', 'parte_di']);
const cost = (link) => (STRUCTURAL.has(link.type) ? 3 : 1);

function adjacency(links) {
  const adj = new Map();
  const add = (a, b, link) => {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a).push({ to: b, link });
  };
  for (const l of links) {
    const s = idOf(l.source);
    const t = idOf(l.target);
    add(s, t, l);
    add(t, s, l);
  }
  return adj;
}

/**
 * Percorso di costo minimo (non orientato) fra due entità (Dijkstra).
 * Restituisce { nodes: [id…], links: [link…] } oppure null se non sono collegate.
 */
export function shortestPath(links, from, to) {
  if (from === to) return { nodes: [from], links: [] };
  const adj = adjacency(links);
  const dist = new Map([[from, 0]]);
  const prev = new Map();
  const done = new Set();
  const queue = [from];
  while (queue.length) {
    // coda a priorità minimale: i grafi aziendali qui hanno al più qualche migliaio di nodi
    queue.sort((a, b) => dist.get(a) - dist.get(b));
    const cur = queue.shift();
    if (done.has(cur)) continue;
    done.add(cur);
    if (cur === to) break;
    for (const { to: next, link } of adj.get(cur) || []) {
      const d = dist.get(cur) + cost(link);
      if (d < (dist.get(next) ?? Infinity)) {
        dist.set(next, d);
        prev.set(next, { node: cur, link });
        queue.push(next);
      }
    }
  }
  if (!prev.has(to)) return null;
  const nodes = [to];
  const path = [];
  for (let step = prev.get(to); step; step = prev.get(step.node)) {
    nodes.unshift(step.node);
    path.unshift(step.link);
  }
  return { nodes, links: path };
}

/** Insieme delle entità entro `hops` salti da `id`. */
export function neighborhood(links, id, hops) {
  const adj = adjacency(links);
  const seen = new Set([id]);
  let frontier = [id];
  for (let h = 0; h < hops; h++) {
    const next = [];
    for (const cur of frontier) {
      for (const { to } of adj.get(cur) || []) {
        if (!seen.has(to)) {
          seen.add(to);
          next.push(to);
        }
      }
    }
    frontier = next;
  }
  return seen;
}
