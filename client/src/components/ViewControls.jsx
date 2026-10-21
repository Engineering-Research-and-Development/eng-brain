import { useTranslation } from 'react-i18next';
import { Maximize, Orbit, RotateCw, Type, ZoomIn, ZoomOut, Square } from 'lucide-react';

export default function ViewControls({ view, setView, showLabels, setShowLabels, autoRotate, setAutoRotate, graphRef }) {
  const { t } = useTranslation();
  return (
    <div className="view-controls">
      <div className="segmented glass view-switch">
        <button className={view === '2d' ? 'on' : ''} onClick={() => setView('2d')}><Square size={14} /> {t('view.2d')}</button>
        <button className={view === '3d' ? 'on' : ''} onClick={() => setView('3d')}><Orbit size={14} /> {t('view.3d')}</button>
      </div>
      <div className="tool-group glass">
        <button className="icon-btn" onClick={() => graphRef.current?.zoomIn()} title={t('view.zoomIn')}><ZoomIn size={17} /></button>
        <button className="icon-btn" onClick={() => graphRef.current?.zoomOut()} title={t('view.zoomOut')}><ZoomOut size={17} /></button>
        <button className="icon-btn" onClick={() => graphRef.current?.fit()} title={t('view.fit')}><Maximize size={16} /></button>
        <span className="divider" />
        <button className={`icon-btn ${showLabels ? 'active' : ''}`} onClick={() => setShowLabels(!showLabels)} title={t('view.labels')}><Type size={16} /></button>
        {view === '3d' && (
          <button className={`icon-btn ${autoRotate ? 'active' : ''}`} onClick={() => setAutoRotate(!autoRotate)} title={t('view.autoRotate')}>
            <RotateCw size={16} className={autoRotate ? 'spin-slow' : ''} />
          </button>
        )}
      </div>
    </div>
  );
}
