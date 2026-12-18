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

// Spostamento massimo (px) fra pressione e rilascio perché valga come click e non come trascinamento.
const CLICK_TOLERANCE = { mouse: 5, pen: 8, touch: 12 };

/**
 * Click sul grafo gestito qui, non dalla libreria. La libreria scarta il click se il mouse si
 * sposta anche di un solo pixel e usa il nodo trovato all'ultimo frame (nel 2D una mappa
 * aggiornata al massimo ogni 800 ms): i click andavano persi o finivano sul nodo sbagliato.
 * Qui si tollera un piccolo movimento e il nodo si cerca nel punto e nel momento del rilascio.
 *
 * `pick(x, y)` riceve le coordinate relative al canvas e restituisce l'id del nodo o null.
 */
export function useGraphClick(wrapRef, pick, onSelect) {
  const latest = useRef({ pick, onSelect });
  latest.current = { pick, onSelect };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    let down = null;
    const onDown = (ev) => {
      down = ev.button === 0 && ev.isPrimary && ev.target.tagName === 'CANVAS'
        ? { id: ev.pointerId, x: ev.clientX, y: ev.clientY, moved: false, type: ev.pointerType }
        : null;
    };
    const onMove = (ev) => {
      if (!down || ev.pointerId !== down.id) return;
      const tol = CLICK_TOLERANCE[down.type] ?? CLICK_TOLERANCE.mouse;
      if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > tol) down.moved = true;
    };
    const onUp = (ev) => {
      const start = down;
      down = null;
      if (!start || ev.pointerId !== start.id || start.moved || ev.button !== 0) return;
      const rect = el.getBoundingClientRect();
      latest.current.onSelect(latest.current.pick(ev.clientX - rect.left, ev.clientY - rect.top));
    };
    const onCancel = () => { down = null; };
    // Fase di cattura: la libreria non può fermare l'evento prima che arrivi qui.
    el.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onCancel, true);
    return () => {
      el.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onCancel, true);
    };
  }, [wrapRef]);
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
