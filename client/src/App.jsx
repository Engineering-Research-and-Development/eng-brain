import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Focus, LoaderCircle, PanelRightOpen, X } from 'lucide-react';
import { api } from './api.js';
import { useTheme } from './theme.js';
import { usePref } from './prefs.js';
import { colorOf } from './colors.js';
import Graph2D from './graph/Graph2D.jsx';
import { idOf } from './graph/useGraphData.js';
import { signOut, authEnabled } from './auth.js';
import TopBar from './components/TopBar.jsx';
import FilterPanel from './components/FilterPanel.jsx';
import Inspector from './components/Inspector.jsx';
import ViewControls from './components/ViewControls.jsx';
import CommandPalette from './components/CommandPalette.jsx';
import EmptyState from './components/EmptyState.jsx';
import JobToast from './components/JobToast.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import ImportModal from './components/ImportModal.jsx';
import EntityEditModal from './components/EntityEditModal.jsx';

const Graph3D = lazy(() => import('./graph/Graph3D.jsx'));
const EMPTY = { nodes: [], links: [], meta: { totalNodes: 0, totalLinks: 0, totalDocuments: 0, truncated: false } };
const MAX_PINNED = 2000;

/**
 * Aggiunge al grafo visualizzato una parte caricata su richiesta (entità cercate, vicinati,
 * percorsi). Le relazioni entrano solo se entrambi gli estremi sono presenti.
 */
function mergeGraph(base, sub) {
  const have = new Set(base.nodes.map((n) => n.id));
  const nodes = [...base.nodes, ...sub.nodes.filter((n) => !have.has(n.id))];
  const ids = new Set(nodes.map((n) => n.id));
  const linkIds = new Set(base.links.map((l) => l.id));
  const added = sub.links.filter((l) => !linkIds.has(l.id) && ids.has(idOf(l.source)) && ids.has(idOf(l.target)));
  if (nodes.length === base.nodes.length && !added.length) return base;
  return { ...base, nodes, links: [...base.links, ...added] };
}

function useWindowWidth() {
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return width;
}

export default function App() {
  const { t } = useTranslation();
  const theme = useTheme();
  const graphRef = useRef();
  const windowWidth = useWindowWidth();

  const [graph, setGraph] = useState(EMPTY);
  const [config, setConfig] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [highlightIds, setHighlightIds] = useState([]);
  const [hiddenTypes, setHiddenTypes] = useState(new Set());
  const [view, setView] = usePref('view', '3d');
  const [showLabels, setShowLabels] = usePref('labels', true);
  const [autoRotate, setAutoRotate] = usePref('autoRotate', true);
  const [leftOpen, setLeftOpen] = usePref('leftOpen', true);
  const [rightOpen, setRightOpen] = useState(true);
  const [rightTab, setRightTab] = useState('details');
  const [palette, setPalette] = useState(null); // null | { mode: 'search' | 'path' | 'merge', node? }
  const [modal, setModal] = useState(null); // 'settings' | 'import' | null
  const [editing, setEditing] = useState(null); // { mode: 'rename' | 'type', node }
  const [focusMode, setFocusMode] = useState(null); // { id, hops }
  const [path, setPath] = useState(null); // { from, to, result }
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');
  const [me, setMe] = useState(null);
  // Ruoli: viewer consulta, operator importa e corregge il grafo, admin gestisce impostazioni e dati.
  const canOperate = me?.role === 'operator' || me?.role === 'admin';
  const canAdmin = me?.role === 'admin';

  // Entità caricate su richiesta oltre al grafo iniziale: restano visibili dopo un aggiornamento.
  const pinned = useRef(new Set());
  const latestGraph = useRef(graph);
  latestGraph.current = graph;

  const refreshGraph = useCallback(async () => {
    try {
      let g = await api.getGraph();
      if (!g.meta.truncated) pinned.current.clear();
      else if (pinned.current.size) g = mergeGraph(g, await api.subgraph([...pinned.current].slice(-MAX_PINNED)));
      setGraph(g);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  /** Garantisce che le entità (e con hops = 1 i loro vicini) siano nel grafo visualizzato. */
  const ensureLoaded = useCallback(async (ids, hops = 0) => {
    const g = latestGraph.current;
    if (!g.meta.truncated || !ids.length) return;
    const have = new Set(g.nodes.map((n) => n.id));
    if (hops === 0 && ids.every((id) => have.has(id))) return;
    const sub = await api.subgraph(ids, hops);
    for (const n of sub.nodes) pinned.current.add(n.id);
    setGraph((prev) => mergeGraph(prev, sub));
  }, []);

  useEffect(() => {
    refreshGraph();
    Promise.all([api.me(), api.getConfig()]).then(([user, cfg]) => {
      setMe(user);
      setConfig(cfg);
      if (user.role === 'admin' && !cfg.llm.model) setModal('settings');
    }).catch((e) => setError(t('errors.server', { message: e.message })));
    api.getActiveJob().then((j) => j?.status === 'running' && setJob(j)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshGraph]);

  useEffect(() => {
    const onKey = (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((p) => (p ? null : { mode: 'search' }));
      } else if (e.key === '/' && !typing) {
        e.preventDefault();
        setPalette({ mode: 'search' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const nodesById = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  const selected = selectedId ? nodesById.get(selectedId) : null;
  const hasGraph = graph.nodes.length > 0;

  // Dopo un aggiornamento del grafo, ripulisce riferimenti a entità che non esistono più.
  useEffect(() => {
    if (selectedId && !nodesById.has(selectedId)) setSelectedId(null);
    if (focusMode && !nodesById.has(focusMode.id)) setFocusMode(null);
    if (path && (!nodesById.has(path.from) || !nodesById.has(path.to))) setPath(null);
  }, [nodesById, selectedId, focusMode, path]);

  // Il vicinato viene calcolato da Neo4j; si ricarica quando cambiano focus, salti o grafo.
  const [visibleIds, setVisibleIds] = useState(null);
  useEffect(() => {
    if (!focusMode) {
      setVisibleIds(null);
      return undefined;
    }
    let cancelled = false;
    api.neighborhood(focusMode.id, focusMode.hops)
      .then(async ({ ids }) => {
        await ensureLoaded(ids);
        if (!cancelled) setVisibleIds(new Set(ids));
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
    // Ricalcolo quando cambia il grafo sul server (revisione), non a ogni caricamento parziale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusMode, graph.meta, ensureLoaded]);

  const focus = useCallback((id) => requestAnimationFrame(() => graphRef.current?.focus(id)), []);
  const fitSoon = () => setTimeout(() => graphRef.current?.fit(), 450);

  // Vince sempre l'ultima selezione, anche se un caricamento precedente finisce dopo.
  const selectSeq = useRef(0);
  const select = useCallback((id, { fly = true } = {}) => {
    const seq = ++selectSeq.current;
    if (!id) {
      setSelectedId(null);
      return;
    }
    // Con il grafo parziale, carica l'entità e i suoi vicini prima di mostrarla.
    ensureLoaded([id], 1).catch((e) => setError(e.message)).finally(() => {
      if (seq !== selectSeq.current) return;
      setSelectedId(id);
      setRightOpen(true);
      setRightTab('details');
      if (fly) focus(id);
    });
  }, [focus, ensureLoaded]);

  const highlight = useCallback((ids) => {
    ensureLoaded(ids).catch((e) => setError(e.message)).finally(() => setHighlightIds(ids));
  }, [ensureLoaded]);

  const clearGraph = async () => {
    if (!confirm(t('top.clearConfirm'))) return;
    await api.clearGraph();
    setSelectedId(null);
    setHighlightIds([]);
    setFocusMode(null);
    setPath(null);
    refreshGraph();
  };

  const run = async (fn) => {
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    }
  };

  const onAction = (kind, node) => {
    switch (kind) {
      case 'focus':
        setFocusMode({ id: node.id, hops: 1 });
        setHighlightIds([]);
        fitSoon();
        break;
      case 'path':
      case 'merge':
        setPalette({ mode: kind, node });
        break;
      case 'rename':
      case 'type':
        setEditing({ mode: kind, node });
        break;
      case 'delete':
        if (!confirm(t('entity.deleteConfirm', { name: node.name }))) return;
        run(async () => {
          await api.deleteEntity(node.id);
          setSelectedId(null);
          await refreshGraph();
        });
        break;
      default:
    }
  };

  const onPalettePick = (targetId, targetNode) => {
    const { mode, node } = palette;
    if (mode === 'search') return select(targetId);
    const target = targetNode || nodesById.get(targetId);
    if (mode === 'path') {
      run(async () => {
        const { result } = await api.shortestPath(node.id, targetId);
        await ensureLoaded(result ? result.nodes : [node.id, targetId]);
        setPath({ from: node.id, to: targetId, result });
        setHighlightIds(result ? result.nodes : [node.id, targetId]);
        setFocusMode(null);
        setRightOpen(true);
        setRightTab('details');
        fitSoon();
      });
    } else if (mode === 'merge') {
      if (!confirm(t('entity.mergeConfirm', { from: node.name, to: target.name }))) return;
      run(async () => {
        const merged = await api.mergeEntity(node.id, targetId);
        await refreshGraph();
        select(merged.id);
      });
    }
  };

  const onRemoveSource = (doc) => {
    if (!confirm(t('source.removeConfirm', { title: doc.title }))) return;
    run(async () => {
      await api.removeDocument(doc.id);
      await refreshGraph();
    });
  };

  // Spazio occupato dai pannelli fluttuanti: le viste centrano e inquadrano il grafo nell'area libera.
  const wide = windowWidth > 980;
  const insets = useMemo(() => ({
    left: wide ? (leftOpen ? 300 : 72) : 14,
    right: wide ? (rightOpen ? 420 : 72) : 14,
    top: 90,
    bottom: 76,
  }), [wide, leftOpen, rightOpen]);

  const graphProps = {
    ref: graphRef,
    graph,
    hiddenTypes,
    visibleIds,
    selectedId,
    highlightIds,
    showLabels,
    theme: theme.resolved,
    insets,
    // In 3D il click su un nodo fa volare la camera; in 2D resta fermo.
    onSelect: (id) => select(id, { fly: view === '3d' }),
  };

  const focusNode = focusMode && nodesById.get(focusMode.id);
  const paletteTitle = palette?.mode === 'path'
    ? t('entity.pathPick')
    : palette?.mode === 'merge' ? t('entity.mergePick', { name: palette.node.name }) : null;

  return (
    <div className={`app ${hasGraph ? 'has-graph' : ''} ${leftOpen ? 'left-open' : ''} ${rightOpen && hasGraph ? 'right-open' : ''}`}>
      <div className="bg-layer" aria-hidden="true" />

      {hasGraph ? (
        view === '3d' ? (
          <Suspense fallback={<div className="graph-loading"><LoaderCircle className="spin" size={28} /></div>}>
            <Graph3D key={theme.resolved} {...graphProps} autoRotate={autoRotate} />
          </Suspense>
        ) : (
          <Graph2D {...graphProps} />
        )
      ) : (
        <EmptyState
          llmReady={Boolean(config?.llm.model)}
          canEdit={canOperate}
          onConfigure={canAdmin ? () => setModal('settings') : null}
          onImport={() => setModal('import')}
        />
      )}

      <TopBar
        stats={{ nodes: graph.meta.totalNodes, links: graph.meta.totalLinks, docs: graph.meta.totalDocuments }}
        config={config}
        theme={theme}
        user={me}
        canImport={canOperate}
        canSettings={canAdmin}
        onSignOut={authEnabled() ? signOut : null}
        onOpenPalette={() => setPalette({ mode: 'search' })}
        onImport={() => setModal('import')}
        onSettings={() => setModal('settings')}
        onAsk={() => { setRightOpen(true); setRightTab('ask'); }}
        onClear={clearGraph}
        canClear={hasGraph && canAdmin}
      />

      {error && (
        <div className="error-toast glass" role="alert">
          <span className="grow">{error}</span>
          <button className="icon-btn sm" onClick={() => setError('')}><X size={14} /></button>
        </div>
      )}

      {hasGraph && (
        <>
          <FilterPanel
            graph={graph}
            hiddenTypes={hiddenTypes}
            setHiddenTypes={setHiddenTypes}
            open={leftOpen}
            setOpen={setLeftOpen}
            onSelect={select}
            selectedId={selectedId}
          />

          {rightOpen ? (
            <Inspector
              tab={rightTab}
              setTab={setRightTab}
              onClose={() => setRightOpen(false)}
              node={selected}
              graph={graph}
              nodesById={nodesById}
              onSelect={select}
              onFocus={focus}
              onHighlight={highlight}
              onAction={onAction}
              canEdit={canOperate}
              onRemoveSource={onRemoveSource}
              path={path}
              onClosePath={() => { setPath(null); setHighlightIds([]); }}
            />
          ) : (
            <button className="panel-rail glass right" onClick={() => setRightOpen(true)} title={t('tabs.details')}>
              <PanelRightOpen size={18} />
            </button>
          )}

          <ViewControls
            view={view}
            setView={setView}
            showLabels={showLabels}
            setShowLabels={setShowLabels}
            autoRotate={autoRotate}
            setAutoRotate={setAutoRotate}
            graphRef={graphRef}
          />

          <div className="top-center">
            {focusNode && (
              <div className="focus-pill glass">
                <Focus size={14} style={{ color: colorOf(focusNode.type) }} />
                <span className="muted">{t('focus.label')}</span>
                <b className="ellipsis">{focusNode.name}</b>
                <div className="segmented mini">
                  {[1, 2, 3].map((h) => (
                    <button key={h} className={focusMode.hops === h ? 'on' : ''}
                      onClick={() => { setFocusMode({ ...focusMode, hops: h }); fitSoon(); }}>
                      {h}
                    </button>
                  ))}
                </div>
                <button className="text-btn" onClick={() => { setFocusMode(null); fitSoon(); }}>{t('focus.exit')}</button>
              </div>
            )}
            {graph.meta.truncated && !focusNode && (
              <div className="focus-pill glass muted small">
                {t('view.partial', { shown: graph.nodes.length, total: graph.meta.totalNodes })}
              </div>
            )}
            {highlightIds.length > 0 && (
              <button className="highlight-pill glass" onClick={() => { setHighlightIds([]); setPath(null); }}>
                <X size={14} /> {t('view.clearHighlight', { count: highlightIds.length })}
              </button>
            )}
          </div>
        </>
      )}

      {job && <JobToast job={job} canCancel={canOperate} onUpdate={setJob} onProgress={refreshGraph} onClose={() => setJob(null)} />}

      {palette && (
        <CommandPalette
          nodes={graph.nodes}
          // Con il grafo parziale la ricerca avviene sul server, su tutte le entità.
          remoteSearch={graph.meta.truncated ? (q) => api.searchEntities(q, { exclude: palette.node?.id }) : null}
          title={paletteTitle}
          excludeId={palette.node?.id}
          onSelect={onPalettePick}
          onClose={() => setPalette(null)}
        />
      )}

      {editing && (
        <EntityEditModal
          mode={editing.mode}
          node={editing.node}
          onSave={async (patch) => {
            await api.editEntity(editing.node.id, patch);
            await refreshGraph();
          }}
          onClose={() => setEditing(null)}
        />
      )}

      {modal === 'settings' && config && canAdmin && (
        <SettingsModal
          config={config}
          onSaved={setConfig}
          onClose={() => setModal(null)}
          onJobStarted={(j) => { setJob(j); setModal(null); }}
          onDataChanged={refreshGraph}
          onClearGraph={clearGraph}
          hasGraph={hasGraph}
        />
      )}
      {modal === 'import' && canOperate && (
        <ImportModal
          config={config}
          onStarted={(j) => { setJob(j); setModal(null); }}
          onOpenSettings={canAdmin ? () => setModal('settings') : null}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
