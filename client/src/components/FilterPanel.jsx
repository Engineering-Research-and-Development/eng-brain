import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, SlidersHorizontal } from 'lucide-react';
import { colorOf, iconOf } from '../colors.js';

export default function FilterPanel({ graph, hiddenTypes, setHiddenTypes, open, setOpen, onSelect, selectedId }) {
  const { t } = useTranslation();

  const typeCounts = useMemo(() => {
    const counts = {};
    for (const n of graph.nodes) counts[n.type] = (counts[n.type] || 0) + 1;
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [graph]);

  const top = useMemo(() => [...graph.nodes]
    .filter((n) => !hiddenTypes.has(n.type))
    .sort((a, b) => b.degree - a.degree)
    .slice(0, 12), [graph, hiddenTypes]);
  const maxDegree = top[0]?.degree || 1;

  const toggle = (type) => setHiddenTypes((prev) => {
    const next = new Set(prev);
    next.has(type) ? next.delete(type) : next.add(type);
    return next;
  });

  if (!open) {
    return (
      <button className="panel-rail glass left" onClick={() => setOpen(true)} title={t('filters.title')}>
        <SlidersHorizontal size={18} />
      </button>
    );
  }

  return (
    <aside className="panel glass left-panel">
      <div className="panel-head">
        <span className="panel-title">{t('filters.title')}</span>
        <div className="row-tight">
          <button className="text-btn" onClick={() => setHiddenTypes(new Set())}>{t('filters.all')}</button>
          <button className="text-btn" onClick={() => setHiddenTypes(new Set(typeCounts.map(([type]) => type)))}>{t('filters.none')}</button>
          <button className="icon-btn sm" onClick={() => setOpen(false)}><ChevronLeft size={16} /></button>
        </div>
      </div>

      <div className="type-chips">
        {typeCounts.map(([type, count]) => {
          const Icon = iconOf(type);
          const off = hiddenTypes.has(type);
          return (
            <button
              key={type}
              className={`type-chip ${off ? 'off' : ''}`}
              style={{ '--c': colorOf(type) }}
              onClick={() => toggle(type)}
              aria-pressed={!off}
            >
              <Icon size={14} />
              <span className="grow">{t(`types.${type}`, type)}</span>
              <span className="count">{count}</span>
            </button>
          );
        })}
        {!typeCounts.length && <div className="muted small">{t('filters.empty')}</div>}
      </div>

      <div className="panel-title spaced">{t('filters.top')}</div>
      <ul className="rank-list">
        {top.map((n) => (
          <li key={n.id}>
            <button className={n.id === selectedId ? 'selected' : ''} onClick={() => onSelect(n.id)}>
              <span className="dot" style={{ background: colorOf(n.type) }} />
              <span className="grow ellipsis">{n.name}</span>
              <span className="bar"><span style={{ width: `${(n.degree / maxDegree) * 100}%`, background: colorOf(n.type) }} /></span>
              <span className="count">{n.degree}</span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
