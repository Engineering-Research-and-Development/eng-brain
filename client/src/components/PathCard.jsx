import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Route, X } from 'lucide-react';
import { colorOf, iconOf } from '../colors.js';
import { idOf } from '../graph/useGraphData.js';

/** Mostra il percorso più breve fra due entità come una catena verticale. */
export default function PathCard({ path, nodesById, onSelect, onClose }) {
  const { t } = useTranslation();
  const from = nodesById.get(path.from);
  const to = nodesById.get(path.to);

  return (
    <div className="path-card fade-in">
      <div className="path-head">
        <Route size={16} />
        <span className="grow">{t('path.title')}</span>
        {path.result && <span className="muted small">{t('path.steps', { count: path.result.links.length })}</span>}
        <button className="icon-btn sm" onClick={onClose} aria-label={t('path.close')}><X size={14} /></button>
      </div>
      {!path.result ? (
        <p className="muted small">{t('path.none', { from: from?.name, to: to?.name })}</p>
      ) : (
        <ol className="path-chain">
          {path.result.nodes.map((id, i) => {
            const n = nodesById.get(id);
            if (!n) return null;
            const Icon = iconOf(n.type);
            const link = path.result.links[i];
            // La relazione è orientata: indichiamo se va "giù" (da questo nodo al successivo) o "su".
            const forward = link && idOf(link.source) === id;
            return (
              <li key={id}>
                <button className="path-node" style={{ '--c': colorOf(n.type) }} onClick={() => onSelect(id)}>
                  <span className="mini-avatar" style={{ '--c': colorOf(n.type) }}><Icon size={12} /></span>
                  <span className="ellipsis">{n.name}</span>
                </button>
                {link && (
                  <div className="path-rel">
                    {forward ? <ArrowDown size={12} /> : <ArrowUp size={12} />}
                    {link.type.replace(/_/g, ' ')}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
