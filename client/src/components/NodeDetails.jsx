import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft, ArrowRight, ChevronDown, Crosshair, Ellipsis, ExternalLink, Focus, LoaderCircle, Merge, MousePointerClick,
  Pencil, Route, Shapes, Trash2,
} from 'lucide-react';
import { api } from '../api.js';
import { colorOf, iconOf } from '../colors.js';
import { idOf } from '../graph/useGraphData.js';
import Popover from './ui/Popover.jsx';

const MAX_SOURCES = 500;

export default function NodeDetails({ node, graph, nodesById, onSelect, onFocus, onAction, onRemoveSource, canEdit = true }) {
  const { t, i18n } = useTranslation();
  const [openDoc, setOpenDoc] = useState(null);
  const [docs, setDocs] = useState([]);
  const [texts, setTexts] = useState({}); // id → testo del thread, caricato all'apertura
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

  // Le fonti (solo metadati) arrivano dal server quando si apre un'entità.
  const sourcesKey = node ? node.sources.join('\u0000') : '';
  useEffect(() => {
    setDocs([]);
    setOpenDoc(null);
    if (!node?.sources.length) return undefined;
    let cancelled = false;
    api.lookupDocuments(node.sources.slice(0, MAX_SOURCES))
      .then(({ documents }) => !cancelled && setDocs(
        [...documents].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
      ))
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node?.id, sourcesKey]);

  const toggleDoc = (id) => {
    const next = openDoc === id ? null : id;
    setOpenDoc(next);
    if (next && texts[next] === undefined) {
      api.getDocument(next)
        .then((d) => setTexts((m) => ({ ...m, [next]: d.text || '' })))
        .catch((err) => setTexts((m) => ({ ...m, [next]: `⚠ ${err.message}` })));
    }
  };

  const relations = useMemo(() => {
    if (!node) return [];
    return graph.links
      .filter((l) => idOf(l.source) === node.id || idOf(l.target) === node.id)
      .map((l) => {
        const outgoing = idOf(l.source) === node.id;
        return { ...l, outgoing, other: nodesById.get(outgoing ? idOf(l.target) : idOf(l.source)) };
      })
      .filter((r) => r.other)
      .sort((a, b) => b.weight - a.weight);
  }, [node, graph, nodesById]);

  if (!node) {
    return (
      <div className="placeholder">
        <div className="placeholder-icon"><MousePointerClick size={26} /></div>
        <h3>{t('details.emptyTitle')}</h3>
        <p>{t('details.emptyText', { shortcut: isMac ? '⌘K' : 'Ctrl+K' })}</p>
      </div>
    );
  }

  const Icon = iconOf(node.type);
  const color = colorOf(node.type);
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(i18n.resolvedLanguage, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  return (
    <div className="details fade-in" key={node.id}>
      <div className="entity-hero" style={{ '--c': color }}>
        <div className="entity-avatar"><Icon size={24} /></div>
        <div className="grow">
          <span className="type-badge">{t(`types.${node.type}`, node.type)}</span>
          {node.edited && <span className="edited-badge">{t('entity.edited')}</span>}
          <h2>{node.name}</h2>
          <div className="muted small">{t('details.connections', { count: relations.length })}</div>
        </div>
      </div>

      <div className="entity-actions">
        <button className="icon-btn" onClick={() => onFocus(node.id)} title={t('details.focus')} aria-label={t('details.focus')}>
          <Crosshair size={16} />
        </button>
        <button className="action-btn" onClick={() => onAction('focus', node)} title={t('entity.focusHint')}>
          <Focus size={15} /> <span>{t('entity.focus')}</span>
        </button>
        <button className="action-btn" onClick={() => onAction('path', node)} title={t('entity.pathHint')}>
          <Route size={15} /> <span>{t('entity.path')}</span>
        </button>
        {canEdit && (
          <Popover label={t('entity.actions')} trigger={<Ellipsis size={17} />}>
            <button className="menu-item" onClick={() => onAction('rename', node)}><Pencil size={15} /> <span className="grow">{t('entity.rename')}</span></button>
            <button className="menu-item" onClick={() => onAction('type', node)}><Shapes size={15} /> <span className="grow">{t('entity.changeType')}</span></button>
            <button className="menu-item" onClick={() => onAction('merge', node)}><Merge size={15} /> <span className="grow">{t('entity.merge')}</span></button>
            <div className="menu-sep" />
            <button className="menu-item danger" onClick={() => onAction('delete', node)}><Trash2 size={15} /> <span className="grow">{t('entity.delete')}</span></button>
          </Popover>
        )}
      </div>

      {node.aliases.length > 0 && (
        <div className="aliases">
          <span className="muted small">{t('details.alsoKnown')}</span>
          {node.aliases.map((a) => <span key={a} className="alias">{a}</span>)}
        </div>
      )}

      {node.descriptions.length > 0 && (
        <ul className="facts">
          {node.descriptions.map((d) => <li key={d}>{d}</li>)}
        </ul>
      )}

      <section>
        <h4 className="section-label">{t('details.relations')} <span>{relations.length}</span></h4>
        <ul className="relation-list">
          {relations.map((r) => {
            const OtherIcon = iconOf(r.other.type);
            return (
              <li key={r.id}>
                <button onClick={() => onSelect(r.other.id)}>
                  <span className="rel">
                    {r.outgoing ? <ArrowRight size={13} /> : <ArrowLeft size={13} />}
                    {r.type.replace(/_/g, ' ')}
                  </span>
                  <span className="rel-target">
                    <span className="mini-avatar" style={{ '--c': colorOf(r.other.type) }}><OtherIcon size={12} /></span>
                    <span className="ellipsis">{r.other.name}</span>
                  </span>
                  {r.weight > 1 && <span className="count">×{r.weight}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h4 className="section-label">{t('details.sources')} <span>{node.sources.length}</span></h4>
        <ul className="source-list">
          {docs.map((d) => (
            <li key={d.id} className={openDoc === d.id ? 'open' : ''}>
              <button className="source-head" onClick={() => toggleDoc(d.id)}>
                <div className="grow">
                  <div className="source-title">{d.title}</div>
                  <div className="source-meta">
                    {[d.team, d.channel].filter(Boolean).join(' › ')}{d.date && ` · ${fmtDate(d.date)}`}
                  </div>
                </div>
                <ChevronDown size={16} className="chev" />
              </button>
              {openDoc === d.id && (
                <div className="source-body">
                  {texts[d.id] === undefined ? <LoaderCircle size={16} className="spin" /> : <pre>{texts[d.id]}</pre>}
                  <div className="source-actions">
                    {d.url && <a href={d.url} target="_blank" rel="noreferrer">{t('details.openInTeams')} <ExternalLink size={12} /></a>}
                    {canEdit && <button className="text-btn danger" onClick={() => onRemoveSource(d)}><Trash2 size={12} /> {t('source.remove')}</button>}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
