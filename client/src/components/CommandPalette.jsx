import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, CornerDownLeft, Search } from 'lucide-react';
import { colorOf, iconOf } from '../colors.js';

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function CommandPalette({ nodes, onSelect, onClose, title, excludeId, remoteSearch = null }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [remote, setRemote] = useState(null); // risultati del server per `query`, se il grafo è parziale
  const listRef = useRef();

  // Con il grafo caricato solo in parte, la ricerca vera avviene sul server (debounce 150 ms).
  useEffect(() => {
    setRemote(null);
    const q = query.trim();
    if (!remoteSearch || !q) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      remoteSearch(q).then(({ nodes: found }) => !cancelled && setRemote(found)).catch(() => {});
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, Boolean(remoteSearch)]);

  const local = useMemo(() => {
    const q = norm(query.trim());
    const pool = excludeId ? nodes.filter((n) => n.id !== excludeId) : nodes;
    const list = q
      ? pool.filter((n) => norm([n.name, ...n.aliases, ...n.descriptions].join(' ')).includes(q))
      : pool;
    return [...list].sort((a, b) => {
      if (q) {
        const an = norm(a.name).startsWith(q) ? 1 : 0;
        const bn = norm(b.name).startsWith(q) ? 1 : 0;
        if (an !== bn) return bn - an;
      }
      return b.degree - a.degree;
    }).slice(0, 50);
  }, [nodes, query, excludeId]);
  const results = remote || local;

  useEffect(() => {
    setIndex(0);
  }, [query]);
  useEffect(() => {
    listRef.current?.children[index]?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const pick = (n) => {
    if (!n) return;
    onSelect(n.id, n);
    onClose();
  };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
    if (e.key === 'Enter') { e.preventDefault(); pick(results[index]); }
    if (e.key === 'Escape') onClose();
  };

  return (
    <div className="modal-backdrop palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette glass" role="dialog" aria-modal="true">
        {title && <div className="palette-title">{title}</div>}
        <div className="palette-input">
          <Search size={18} />
          <input autoFocus placeholder={t('palette.placeholder')} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey} />
          <kbd>Esc</kbd>
        </div>
        <ul className="palette-list" ref={listRef}>
          {results.map((n, i) => {
            const Icon = iconOf(n.type);
            return (
              <li key={n.id}>
                <button className={i === index ? 'on' : ''} onMouseEnter={() => setIndex(i)} onClick={() => pick(n)}>
                  <span className="mini-avatar" style={{ '--c': colorOf(n.type) }}><Icon size={13} /></span>
                  <span className="grow">
                    <span className="palette-name">{n.name}</span>
                    {n.descriptions[0] && <span className="palette-desc ellipsis">{n.descriptions[0]}</span>}
                  </span>
                  <span className="type-pill" style={{ '--c': colorOf(n.type) }}>{t(`types.${n.type}`, n.type)}</span>
                </button>
              </li>
            );
          })}
          {!results.length && <li className="palette-empty">{t('palette.noResults')}</li>}
        </ul>
        <div className="palette-foot">
          <span><kbd><ArrowUp size={11} /></kbd><kbd><ArrowDown size={11} /></kbd> {t('palette.navigate')}</span>
          <span><kbd><CornerDownLeft size={11} /></kbd> {t('palette.select')}</span>
          <span><kbd>Esc</kbd> {t('palette.close')}</span>
        </div>
      </div>
    </div>
  );
}
