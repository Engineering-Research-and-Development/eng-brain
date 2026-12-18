import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, FileUp, FlaskConical, MessagesSquare, TriangleAlert, Upload, X } from 'lucide-react';
import { api } from '../api.js';
import Modal from './ui/Modal.jsx';

export default function ImportModal({ config, onStarted, onOpenSettings, onClose }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState('sample');
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [teamsOpts, setTeamsOpts] = useState({ token: '', teamFilter: '', maxThreadsPerChannel: 100, sinceDays: 180 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef();

  const start = async (fn) => {
    setBusy(true);
    setError('');
    try {
      onStarted(await fn());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const addFiles = (list) => setFiles((prev) => [...prev, ...[...list].filter((f) => /\.(json|txt|md)$/i.test(f.name))]);

  const importFiles = () => start(async () => {
    const payload = await Promise.all(files.map(async (f) => ({ name: f.name, content: await f.text() })));
    return api.ingestFiles(payload);
  });

  const hasAppReg = config?.teams.tenantId && config?.teams.clientId && config?.teams.hasClientSecret;
  const tabs = [
    { id: 'sample', icon: FlaskConical, label: t('import.tabSample') },
    { id: 'files', icon: FileUp, label: t('import.tabFiles') },
    { id: 'teams', icon: MessagesSquare, label: t('import.tabTeams') },
  ];

  return (
    <Modal title={t('import.title')} icon={Upload} onClose={onClose}>
      {!config?.llm.model && (
        <div className="callout warn">
          <TriangleAlert size={16} /> <span className="grow">{t('import.noModel')}</span>
          {onOpenSettings && <button className="text-btn" onClick={onOpenSettings}>{t('import.configureNow')}</button>}
        </div>
      )}

      <div className="source-tabs">
        {tabs.map((x) => (
          <button key={x.id} className={`source-tab ${tab === x.id ? 'on' : ''}`} onClick={() => setTab(x.id)}>
            <x.icon size={20} />
            <span>{x.label}</span>
          </button>
        ))}
      </div>

      {tab === 'sample' && (
        <div className="tab-pane">
          <div className="sample-card">
            <div className="sample-graphic" aria-hidden="true">
              {[...Array(7)].map((_, i) => <span key={i} style={{ '--i': i }} />)}
            </div>
            <div>
              <h3>{t('import.sampleTitle')}</h3>
              <p className="muted">{t('import.sampleText')}</p>
            </div>
          </div>
          <button className="btn primary block" disabled={busy} onClick={() => start(api.ingestSample)}>
            <FlaskConical size={16} /> {t('import.sampleButton')}
          </button>
        </div>
      )}

      {tab === 'files' && (
        <div className="tab-pane">
          <div
            className={`dropzone ${dragging ? 'over' : ''}`}
            onClick={() => inputRef.current.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
          >
            <FileUp size={28} />
            <b>{t('import.drop')}</b>
            <small>{t('import.formats')}</small>
            <input ref={inputRef} type="file" multiple accept=".json,.txt,.md" hidden onChange={(e) => addFiles(e.target.files)} />
          </div>
          {files.length > 0 && (
            <ul className="file-list">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`}>
                  <FileText size={15} />
                  <span className="grow ellipsis">{f.name}</span>
                  <span className="muted small">{(f.size / 1024).toFixed(1)} KB</span>
                  <button className="icon-btn sm" onClick={() => setFiles((l) => l.filter((_, j) => j !== i))}><X size={14} /></button>
                </li>
              ))}
            </ul>
          )}
          <button className="btn primary block" disabled={busy || !files.length} onClick={importFiles}>
            <Upload size={16} /> {t('import.importFiles', { count: files.length })}
          </button>
        </div>
      )}

      {tab === 'teams' && (
        <div className="tab-pane">
          <p className="muted small">{hasAppReg ? t('import.teamsWithApp') : t('import.teamsWithoutApp')}</p>
          <div className="form-grid">
            <label className="field full">
              <span>{t('import.token')}</span>
              <textarea className="mono" rows={3} value={teamsOpts.token} onChange={(e) => setTeamsOpts((s) => ({ ...s, token: e.target.value.trim() }))} placeholder="eyJ0eXAiOi…" />
            </label>
            <label className="field full">
              <span>{t('import.teamFilter')}</span>
              <input value={teamsOpts.teamFilter} onChange={(e) => setTeamsOpts((s) => ({ ...s, teamFilter: e.target.value }))} />
            </label>
            <label className="field">
              <span>{t('import.maxThreads')}</span>
              <input type="number" min="1" value={teamsOpts.maxThreadsPerChannel} onChange={(e) => setTeamsOpts((s) => ({ ...s, maxThreadsPerChannel: Number(e.target.value) }))} />
            </label>
            <label className="field">
              <span>{t('import.sinceDays')}</span>
              <input type="number" min="0" value={teamsOpts.sinceDays} onChange={(e) => setTeamsOpts((s) => ({ ...s, sinceDays: Number(e.target.value) }))} />
            </label>
          </div>
          <button className="btn primary block" disabled={busy || (!teamsOpts.token && !hasAppReg)} onClick={() => start(() => api.ingestTeams(teamsOpts))}>
            <MessagesSquare size={16} /> {t('import.teamsButton')}
          </button>
        </div>
      )}

      {error && <div className="callout error"><TriangleAlert size={16} /> {error}</div>}
      <p className="muted small center">{t('import.dedup')}</p>
    </Modal>
  );
}
