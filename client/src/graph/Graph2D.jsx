import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import { useTranslation } from 'react-i18next';
import { colorOf, GRAPH_THEME, hexToRgba } from '../colors.js';
import { idOf, tooltipHtml, useActiveSet, useElementSize, useGraphClick, useGraphData } from './useGraphData.js';

const radius = (n) => 3.5 + Math.sqrt(n.degree || 0) * 1.9;
const NO_INSETS = { left: 0, right: 0, top: 0, bottom: 0 };
const NOOP = () => {};
// Margine (in unità del grafo) attorno al nodo che conta ancora come click sul nodo.
const HIT_MARGIN = 3;

const Graph2D = forwardRef(function Graph2D(
  { graph, hiddenTypes, visibleIds, selectedId, highlightIds, showLabels, theme, insets = NO_INSETS, onSelect }, ref,
) {
  const { t } = useTranslation();
  const fgRef = useRef();
  const fitted = useRef(false);
  const [wrapRef, size] = useElementSize();
  const [hoverId, setHoverId] = useState(null);
  const { data, neighbors, cache } = useGraphData(graph, hiddenTypes, visibleIds);
  const active = useActiveSet({ highlightIds, hoverId, selectedId, neighbors });
  const colors = GRAPH_THEME[theme];
  // Valori correnti letti dai callback asincroni (timer, eventi della libreria).
  const live = useRef({});
  live.current = { insets, size, data };

  // "Adatta alla vista" nell'area libera fra i pannelli fluttuanti (non nell'intero canvas).
  const fitCentered = (ms = 600, filter) => {
    fitted.current = true;
    const fg = fgRef.current;
    const { insets: ins, size: sz, data: d } = live.current;
    const nodes = d.nodes.filter((n) => Number.isFinite(n.x) && (!filter || filter(n)));
    if (!fg || !nodes.length) return;
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const pad = 48;
    const availW = Math.max(120, sz.width - ins.left - ins.right - pad * 2);
    const availH = Math.max(120, sz.height - ins.top - ins.bottom - pad * 2);
    // Con pochi nodi (es. modalità focus) lo zoom sarebbe eccessivo: massimo 3×.
    const k = Math.min(availW / Math.max(maxX - minX, 1), availH / Math.max(maxY - minY, 1), 3);
    const dx = (ins.left - ins.right) / 2;
    const dy = (ins.top - ins.bottom) / 2;
    fg.centerAt((minX + maxX) / 2 - dx / k, (minY + maxY) / 2 - dy / k, ms);
    fg.zoom(k, ms);
  };

  useImperativeHandle(ref, () => ({
    zoomIn: () => fgRef.current?.zoom(fgRef.current.zoom() * 1.4, 300),
    zoomOut: () => fgRef.current?.zoom(fgRef.current.zoom() / 1.4, 300),
    fit: () => fitCentered(),
    focus: (id) => {
      const node = cache.current.get(id);
      if (node?.x === undefined) return;
      fitted.current = true; // l'adattamento automatico iniziale non deve più spostare la vista
      const k = Math.max(fgRef.current.zoom(), 2.6);
      const { insets: ins } = live.current;
      fgRef.current?.centerAt(node.x - (ins.left - ins.right) / 2 / k, node.y - (ins.top - ins.bottom) / 2 / k, 700);
      fgRef.current?.zoom(k, 700);
    },
  }), [cache]);

  // Inquadra le entità evidenziate (risposta di "Chiedi" o percorso).
  useEffect(() => {
    if (!highlightIds.length) return undefined;
    const ids = new Set(highlightIds);
    const timer = setTimeout(() => fitCentered(600, (n) => ids.has(n.id)), 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightIds]);

  // Su PC lenti la simulazione può impiegare molto a fermarsi: inquadra comunque dopo qualche secondo.
  useEffect(() => {
    const timer = setTimeout(() => !fitted.current && fitCentered(700), 3500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fgRef.current?.d3Force('charge')?.strength(-140);
    fgRef.current?.d3Force('link')?.distance(55);
  }, []);

  // Nodo sotto il puntatore, calcolato sulle posizioni correnti (non sulla mappa ritardata della libreria).
  useGraphClick(wrapRef, (x, y) => {
    const fg = fgRef.current;
    if (!fg) return null;
    const p = fg.screen2GraphCoords(x, y);
    // Tolleranza minima di qualche pixel anche a zoom molto basso, dove i nodi sono minuscoli.
    const minReach = 6 / fg.zoom();
    let best = null;
    let bestGap = Infinity;
    for (const n of live.current.data.nodes) {
      if (!Number.isFinite(n.x)) continue;
      const gap = Math.hypot(n.x - p.x, n.y - p.y) - Math.max(radius(n) + HIT_MARGIN, minReach);
      if (gap <= 0 && gap < bestGap) {
        best = n;
        bestGap = gap;
      }
    }
    return best?.id ?? null;
  }, onSelect);

  const isActiveLink = (l) => active && active.has(idOf(l.source)) && active.has(idOf(l.target));

  return (
    <div ref={wrapRef} className="graph-canvas">
      <ForceGraph2D
        ref={fgRef}
        width={size.width}
        height={size.height}
        graphData={data}
        backgroundColor="rgba(0,0,0,0)"
        autoPauseRedraw={false}
        cooldownTicks={160}
        onEngineStop={() => {
          if (!fitted.current) fitCentered(700);
          fitted.current = true;
        }}
        nodeLabel={(n) => tooltipHtml(n, t(`types.${n.type}`, n.type))}
        // I click li gestisce useGraphClick; il callback vuoto serve solo al cursore a manina.
        onNodeClick={NOOP}
        onNodeHover={(n) => setHoverId(n?.id || null)}
        linkCurvature={0.14}
        linkColor={(l) => (isActiveLink(l) ? colors.linkActive : active ? colors.linkDim : colors.link)}
        linkWidth={(l) => (isActiveLink(l) ? 1.6 : Math.min(2.5, 0.6 + l.weight * 0.3))}
        linkDirectionalParticles={(l) => (isActiveLink(l) ? 3 : 0)}
        linkDirectionalParticleWidth={2.4}
        linkDirectionalParticleSpeed={0.006}
        linkDirectionalParticleColor={() => colors.particle}
        linkLabel={(l) => l.type.replace(/_/g, ' ')}
        nodeCanvasObject={(node, ctx, scale) => {
          if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) return;
          const r = radius(node);
          const color = colorOf(node.type);
          const dim = active && !active.has(node.id);
          const on = active && active.has(node.id);
          ctx.globalAlpha = dim ? 0.13 : 1;

          // Alone morbido
          if (!dim) {
            const halo = ctx.createRadialGradient(node.x, node.y, r * 0.6, node.x, node.y, r * (on ? 3.2 : 2.3));
            halo.addColorStop(0, hexToRgba(color, colors.glow ? 0.45 : 0.22));
            halo.addColorStop(1, hexToRgba(color, 0));
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(node.x, node.y, r * (on ? 3.2 : 2.3), 0, 2 * Math.PI);
            ctx.fill();
          }

          // Sfera con luce in alto a sinistra
          const body = ctx.createRadialGradient(node.x - r * 0.35, node.y - r * 0.35, r * 0.1, node.x, node.y, r);
          body.addColorStop(0, hexToRgba('#ffffff', 0.85));
          body.addColorStop(0.25, color);
          body.addColorStop(1, color);
          ctx.fillStyle = body;
          ctx.beginPath();
          ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
          ctx.fill();

          // Anello pulsante sul nodo selezionato
          if (node.id === selectedId) {
            const pulse = (Math.sin(performance.now() / 320) + 1) / 2;
            ctx.lineWidth = 1.6 / scale;
            ctx.strokeStyle = colors.ring;
            ctx.beginPath();
            ctx.arc(node.x, node.y, r + 2.5, 0, 2 * Math.PI);
            ctx.stroke();
            ctx.strokeStyle = hexToRgba(color, 0.6 * (1 - pulse));
            ctx.lineWidth = 2 / scale;
            ctx.beginPath();
            ctx.arc(node.x, node.y, r + 3 + pulse * 7, 0, 2 * Math.PI);
            ctx.stroke();
          }

          const important = node.degree >= 6 || on || node.id === selectedId;
          if (showLabels && !dim && (scale > 1.5 || important)) {
            const fontSize = 11.5 / scale;
            ctx.font = `${on || node.id === selectedId ? 600 : 500} ${fontSize}px 'Inter Variable', Inter, system-ui, sans-serif`;
            const w = ctx.measureText(node.name).width;
            const y = node.y + r + 3 / scale + fontSize * 0.2;
            const padX = 5 / scale;
            const h = fontSize * 1.45;
            ctx.fillStyle = colors.labelBg;
            ctx.beginPath();
            ctx.roundRect(node.x - w / 2 - padX, y - fontSize * 0.2, w + padX * 2, h, h / 2);
            ctx.fill();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = colors.label;
            ctx.fillText(node.name, node.x, y + fontSize * 0.05);
          }
          ctx.globalAlpha = 1;
        }}
        nodePointerAreaPaint={(node, color, ctx) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(node.x, node.y, radius(node) + HIT_MARGIN, 0, 2 * Math.PI);
          ctx.fill();
        }}
      />
    </div>
  );
});

export default Graph2D;
