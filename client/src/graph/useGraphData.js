import { useEffect, useMemo, useRef, useState } from 'react';

export const idOf = (end) => (typeof end === 'object' ? end.id : end);

/**
 * Prepara i dati per la libreria di grafi. Gli oggetti nodo vengono riusati fra un
 * aggiornamento e l'altro (la libreria vi scrive le coordinate), così il layout non "salta".
 */
export function useGraphData(graph, hiddenTypes, visibleIds = null) {
  const cache = useRef(new Map());

  const data = useMemo(() => {
    const nodes = [];
    for (const n of graph.nodes) {
      if (hiddenTypes.has(n.type)) continue;
      if (visibleIds && !visibleIds.has(n.id)) continue;
      const cached = cache.current.get(n.id);
      const node = cached ? Object.assign(cached, n) : { ...n };
      cache.current.set(n.id, node);
      nodes.push(node);
    }
    const visible = new Set(nodes.map((n) => n.id));
    const links = graph.links
      .filter((l) => visible.has(idOf(l.source)) && visible.has(idOf(l.target)))
      .map((l) => ({ ...l, source: idOf(l.source), target: idOf(l.target) }));
    return { nodes, links };
  }, [graph, hiddenTypes, visibleIds]);

  const neighbors = useMemo(() => {
    const map = new Map();
    for (const l of data.links) {
      const s = idOf(l.source);
      const t = idOf(l.target);
      if (!map.has(s)) map.set(s, new Set());
      if (!map.has(t)) map.set(t, new Set());
      map.get(s).add(t);
      map.get(t).add(s);
    }
    return map;
  }, [data]);

  return { data, neighbors, cache };
}

/** Nodi "accesi": risultati di una domanda, oppure nodo attivo (hover/selezione) + vicini. */
export function useActiveSet({ highlightIds, hoverId, selectedId, neighbors }) {
  return useMemo(() => {
    if (highlightIds.length) return new Set(highlightIds);
    const focus = hoverId || selectedId;
    if (!focus) return null;
    return new Set([focus, ...(neighbors.get(focus) || [])]);
  }, [highlightIds, hoverId, selectedId, neighbors]);
}

export function useElementSize() {
  const ref = useRef();
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  useEffect(() => {
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ width, height });
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

export function tooltipHtml(node, typeLabel) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<div class="graph-tip"><b>${esc(node.name)}</b><span>${esc(typeLabel)}</span></div>`;
}
