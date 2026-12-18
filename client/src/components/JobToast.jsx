import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban, CircleAlert, CircleCheck, CircleX, LoaderCircle, X } from 'lucide-react';
import { api } from '../api.js';

const ICONS = { running: LoaderCircle, completed: CircleCheck, cancelled: Ban, error: CircleX, interrupted: CircleAlert };

export default function JobToast({ job, onUpdate, onProgress, onClose, canCancel = true }) {
  const { t } = useTranslation();
  const [showLog, setShowLog] = useState(false);
  const lastDone = useRef(job.done);
  const logRef = useRef();

  useEffect(() => {
    if (job.status !== 'running') return;
    const timer = setInterval(async () => {
      try {
        const next = await api.getJob(job.id);
        onUpdate(next);
        // Aggiorna il grafo man mano che i documenti vengono elaborati.
        if (next.done !== lastDone.current || next.status !== 'running') {
          lastDone.current = next.done;
          onProgress();
        }
      } catch {
        /* server momentaneamente non raggiungibile: riprova al prossimo giro */
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [job.id, job.status, onUpdate, onProgress]);

  useEffect(() => {
    if (showLog && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [job.log, showLog]);

  const pct = job.total ? Math.round((job.done / job.total) * 100) : 0;
  const Icon = ICONS[job.status];
  const STAGES = { loading: 'job.loading', extracting: 'job.extracting', indexing: 'job.indexing' };
  const phase = job.status === 'running' ? t(STAGES[job.stage] || 'job.loading') : t(`job.${job.status}`);

  return (
    <div className={`toast glass ${job.status}`}>
      <div className="toast-head">
        <Icon size={18} className={`toast-icon ${job.status === 'running' ? 'spin' : ''}`} />
        <div className="grow">
          <div className="toast-title">{job.label}</div>
          <div className="muted small">{phase}</div>
        </div>
        {job.status === 'running'
          ? canCancel && <button className="text-btn" onClick={() => api.cancelJob(job.id).catch(() => {})}>{t('job.cancel')}</button>
          : <button className="icon-btn sm" onClick={onClose} aria-label={t('common.close')}><X size={15} /></button>}
      </div>
      <div className={`progress ${job.status === 'running' ? 'live' : ''}`}><div style={{ width: `${job.status === 'completed' || job.stage === 'indexing' ? 100 : pct}%` }} /></div>
      <div className="toast-foot">
        <span className="grow">
          {t('job.progress', { done: job.done, total: job.total })}
          {job.failed > 0 && <span className="bad"> · {t('job.failed', { count: job.failed })}</span>}
          {job.updated > 0 && ` · ${t('job.updated', { count: job.updated })}`}
          {job.skipped > 0 && ` · ${t('job.skipped', { count: job.skipped })}`}
        </span>
        <button className="text-btn" onClick={() => setShowLog((s) => !s)}>{showLog ? t('job.hideLog') : t('job.showLog')}</button>
      </div>
      {showLog && <pre ref={logRef} className="log">{job.log.join('\n')}</pre>}
    </div>
  );
}
