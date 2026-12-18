import { useTranslation } from 'react-i18next';
import { Info, Sparkles, X } from 'lucide-react';
import NodeDetails from './NodeDetails.jsx';
import AskPanel from './AskPanel.jsx';
import PathCard from './PathCard.jsx';

export default function Inspector({
  tab, setTab, onClose, node, graph, nodesById, onSelect, onFocus, onHighlight, onAction, onRemoveSource, path, onClosePath, canEdit,
}) {
  const { t } = useTranslation();
  return (
    <aside className="panel glass right-panel">
      <div className="panel-tabs">
        <div className="segmented">
          <button className={tab === 'details' ? 'on' : ''} onClick={() => setTab('details')}>
            <Info size={15} /> {t('tabs.details')}
          </button>
          <button className={tab === 'ask' ? 'on' : ''} onClick={() => setTab('ask')}>
            <Sparkles size={15} /> {t('tabs.ask')}
          </button>
        </div>
        <button className="icon-btn sm" onClick={onClose} aria-label={t('common.close')}><X size={16} /></button>
      </div>
      <div className="panel-body" hidden={tab !== 'details'}>
        {path && <PathCard path={path} nodesById={nodesById} onSelect={onSelect} onClose={onClosePath} />}
        <NodeDetails node={node} graph={graph} nodesById={nodesById} onSelect={onSelect} onFocus={onFocus} onAction={onAction} onRemoveSource={onRemoveSource} canEdit={canEdit} />
      </div>
      <div className="panel-body ask-body" hidden={tab !== 'ask'}>
        <AskPanel nodesById={nodesById} onHighlight={onHighlight} onSelect={onSelect} />
      </div>
    </aside>
  );
}
