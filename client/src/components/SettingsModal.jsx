import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArchiveRestore, Bot, Boxes, Brain, CircleCheck, CircleX, Cpu, Database, Download, FileDown, Gauge, Globe, LoaderCircle,
  MessagesSquare, Plug, RotateCcw, Server, Settings, Share2, ShieldCheck, Trash2,
} from 'lucide-react';
import { api } from '../api.js';
import Modal from './ui/Modal.jsx';
import { LANGUAGES } from '../i18n/index.js';

const PRESETS = [
  { id: 'ollama', label: 'Ollama', icon: Bot, provider: 'ollama', baseUrl: 'http://localhost:11434' },
  { id: 'lmstudio', label: 'LM Studio', icon: Cpu, provider: 'openai', baseUrl: 'http://localhost:1234/v1' },
  { id: 'llamacpp', label: 'llama.cpp', icon: Boxes, provider: 'openai', baseUrl: 'http://localhost:8080/v1' },
  { id: 'vllm', label: 'vLLM', icon: Gauge, provider: 'openai', baseUrl: 'http://localhost:8000/v1' },
  { id: 'custom', icon: Server, provider: 'openai', baseUrl: 'https://llm.example.com/v1' },
];

export default function SettingsModal({ config, onSaved, onClose, onJobStarted, onDataChanged, onClearGraph, hasGraph }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState('model');
  const [llm, setLlm] = useState({ ...config.llm, apiKey: '' });
  const [extraction, setExtraction] = useState(config.extraction);
  const [teams, setTeams] = useState({ ...config.teams, clientSecret: '' });
  const [embeddings, setEmbeddings] = useState(config.embeddings || { enabled: false, model: 'nomic-embed-text' });
  const [indexInfo, setIndexInfo] = useState(null);
  const [dataStatus, setDataStatus] = useState(null);
  const restoreRef = useRef();

  useEffect(() => {
    api.embeddingsStatus().then(setIndexInfo).catch(() => {});
  }, []);
  const [models, setModels] = useState([]);
  const [status, setStatus] = useState(null); // { kind: 'ok'|'error'|'info', text }
  const [busy, setBusy] = useState(false);

  const setL = (patch) => setLlm((s) => ({ ...s, ...patch }));
  const setE = (patch) => setExtraction((s) => ({ ...s, ...patch }));
  const activePreset = PRESETS.find((p) => p.provider === llm.provider && p.baseUrl === llm.baseUrl)?.id
    || (llm.provider === 'openai' ? 'custom' : null);

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setStatus({ kind: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const loadModels = () => run(async () => {
    setStatus({ kind: 'info', text: t('settings.loadingModels') });
    const { models: list } = await api.listModels(llm);
    setModels(list);
    if (!llm.model && list.length) setL({ model: list[0] });
    setStatus({ kind: 'ok', text: t('settings.modelsLoaded', { count: list.length }) });
  });

  const test = () => run(async () => {
    setStatus({ kind: 'info', text: t('settings.testing') });
    const r = await api.testLlm(llm);
    setStatus({ kind: 'ok', text: t('settings.testOk', { s: (r.ms / 1000).toFixed(1), reply: r.reply }) });
  });

  const save = () => run(async () => {
    onSaved(await api.saveConfig({ llm, extraction, teams, embeddings }));
    onClose();
  });

  // Salva prima la configurazione, così l'indicizzazione usa modello ed endpoint correnti.
  const reindex = () => run(async () => {
    onSaved(await api.saveConfig({ llm, extraction, teams, embeddings }));
    onJobStarted(await api.reindex());
  });

  const restore = async (file) => {
    if (!file || !confirm(t('settings.restoreConfirm'))) return;
    try {
      const res = await api.restoreBackup(JSON.parse(await file.text()));
      setDataStatus({ kind: 'ok', text: t('settings.restored', { count: res.documents }) });
      onDataChanged();
    } catch (err) {
      setDataStatus({ kind: 'error', text: err.message });
    }
  };

  const StatusIcon = { ok: CircleCheck, error: CircleX, info: LoaderCircle }[status?.kind];
  const DataStatusIcon = { ok: CircleCheck, error: CircleX }[dataStatus?.kind];

  return (
    <Modal
      title={t('settings.title')}
      icon={Settings}
      onClose={onClose}
      wide
      footer={(
        <>
          <button className="btn ghost" onClick={onClose}>{t('settings.cancel')}</button>
          <button className="btn primary" onClick={save} disabled={busy}>{t('settings.save')}</button>
        </>
      )}
    >
      <div className="segmented full">
        <button className={tab === 'model' ? 'on' : ''} onClick={() => setTab('model')}><Bot size={15} /> {t('settings.tabModel')}</button>
        <button className={tab === 'extraction' ? 'on' : ''} onClick={() => setTab('extraction')}><Download size={15} /> {t('settings.tabExtraction')}</button>
        <button className={tab === 'teams' ? 'on' : ''} onClick={() => setTab('teams')}><MessagesSquare size={15} /> {t('settings.tabTeams')}</button>
        <button className={tab === 'data' ? 'on' : ''} onClick={() => setTab('data')}><Database size={15} /> {t('settings.tabData')}</button>
      </div>

      {tab === 'model' && (
        <div className="tab-pane">
          <div className="callout"><ShieldCheck size={16} /> {t('settings.privacy')}</div>

          <div className="preset-grid">
            {PRESETS.map((p) => (
              <button key={p.id} className={`preset ${activePreset === p.id ? 'on' : ''}`}
                onClick={() => { setL({ provider: p.provider, baseUrl: p.baseUrl, model: '' }); setModels([]); setStatus(null); }}>
                <p.icon size={20} />
                <span className="preset-name">{p.label || t('settings.custom')}</span>
                <span className="preset-url">{p.baseUrl.replace(/^https?:\/\//, '')}</span>
              </button>
            ))}
          </div>

          <div className="form-grid">
            <label className="field">
              <span>{t('settings.protocol')}</span>
              <select value={llm.provider} onChange={(e) => setL({ provider: e.target.value })}>
                <option value="ollama">{t('settings.protocolOllama')}</option>
                <option value="openai">{t('settings.protocolOpenai')}</option>
              </select>
            </label>
            <label className="field">
              <span>{t('settings.baseUrl')}</span>
              <input className="mono" value={llm.baseUrl} onChange={(e) => setL({ baseUrl: e.target.value })} />
            </label>
            <label className="field">
              <span>{t('settings.apiKey')} <em>{config.llm.hasApiKey ? `· ${t('settings.saved')}` : `· ${t('settings.optional')}`}</em></span>
              {/* I segreti si impostano solo lato server (variabile d'ambiente), mai dall'interfaccia. */}
              <input className="mono" disabled value="" title="LLM_API_KEY"
                placeholder={config.llm.hasApiKey ? '•••••••• (LLM_API_KEY)' : 'LLM_API_KEY (.env)'} />
            </label>
            <label className="field">
              <span>{t('settings.model')}</span>
              <div className="input-group">
                <input list="model-list" value={llm.model} onChange={(e) => setL({ model: e.target.value })} placeholder={t('settings.modelPlaceholder')} />
                <datalist id="model-list">{models.map((m) => <option key={m} value={m} />)}</datalist>
                <button className="btn ghost" onClick={loadModels} disabled={busy}>{t('settings.loadModels')}</button>
              </div>
            </label>
            <label className="field">
              <span>{t('settings.temperature')} <em>· {llm.temperature}</em></span>
              <input type="range" min="0" max="1.5" step="0.05" value={llm.temperature} onChange={(e) => setL({ temperature: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>{t('settings.timeout')}</span>
              <input type="number" min="10" value={llm.timeoutSec} onChange={(e) => setL({ timeoutSec: Number(e.target.value) })} />
            </label>
            <label className="switch-row full">
              <input type="checkbox" className="switch" checked={llm.jsonMode} onChange={(e) => setL({ jsonMode: e.target.checked })} />
              <span className="grow">
                <b>{t('settings.jsonMode')}</b>
                <small>{t('settings.jsonModeHint')}</small>
              </span>
            </label>
          </div>

          <div className="test-row">
            <button className="btn" onClick={test} disabled={busy || !llm.model}><Plug size={15} /> {t('settings.test')}</button>
            {status && (
              <span className={`status ${status.kind}`}>
                <StatusIcon size={15} className={status.kind === 'info' ? 'spin' : ''} /> {status.text}
              </span>
            )}
          </div>
        </div>
      )}

      {tab === 'extraction' && (
        <div className="tab-pane">
          <div className="form-grid">
            <label className="field">
              <span>{t('settings.maxChars')}</span>
              <input type="number" min="1000" step="500" value={extraction.maxCharsPerChunk} onChange={(e) => setE({ maxCharsPerChunk: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>{t('settings.concurrency')} <em>· {extraction.concurrency}</em></span>
              <input type="range" min="1" max="16" value={extraction.concurrency} onChange={(e) => setE({ concurrency: Number(e.target.value) })} />
              <small className="hint">{t('settings.concurrencyHint')}</small>
            </label>
            <label className="field">
              <span><Globe size={13} /> {t('settings.descLanguage')}</span>
              <select value={extraction.language || 'it'} onChange={(e) => setE({ language: e.target.value })}>
                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </label>
          </div>

          <h3 className="settings-h"><Brain size={16} /> {t('settings.semanticTitle')}</h3>
          <label className="switch-row">
            <input type="checkbox" className="switch" checked={embeddings.enabled} onChange={(e) => setEmbeddings((s) => ({ ...s, enabled: e.target.checked }))} />
            <span className="grow">
              <b>{t('settings.semanticToggle')}</b>
              <small>{t('settings.semanticHint')}</small>
            </span>
          </label>
          {embeddings.enabled && (
            <div className="form-grid spaced">
              <label className="field">
                <span>{t('settings.embedModel')}</span>
                <input list="model-list" value={embeddings.model} onChange={(e) => setEmbeddings((s) => ({ ...s, model: e.target.value }))} placeholder="nomic-embed-text" />
              </label>
              <div className="field">
                <span>&nbsp;</span>
                <button className="btn" onClick={reindex} disabled={busy || !embeddings.model || !hasGraph}><RotateCcw size={15} /> {t('settings.reindex')}</button>
              </div>
              {indexInfo && indexInfo.total > 0 && (
                <div className="index-meter full">
                  <div className="progress"><div style={{ width: `${(indexInfo.indexed / indexInfo.total) * 100}%` }} /></div>
                  <small className="hint">{t('settings.indexStatus', { indexed: indexInfo.indexed, total: indexInfo.total })}</small>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'data' && (
        <div className="tab-pane">
          <h3 className="settings-h first"><ArchiveRestore size={16} /> {t('settings.backupTitle')}</h3>
          <p className="muted small">{t('settings.backupText')}</p>
          <div className="data-actions">
            <button className="btn" onClick={() => api.downloadBackup().catch((err) => setDataStatus({ kind: 'error', text: err.message }))}>
              <Download size={15} /> {t('settings.exportBackup')}
            </button>
            <button className="btn" onClick={() => restoreRef.current.click()}><ArchiveRestore size={15} /> {t('settings.restore')}</button>
            <input ref={restoreRef} type="file" accept=".json" hidden onChange={(e) => { restore(e.target.files[0]); e.target.value = ''; }} />
          </div>
          {dataStatus && <div className={`status ${dataStatus.kind}`}><DataStatusIcon size={15} /> {dataStatus.text}</div>}

          <h3 className="settings-h"><Share2 size={16} /> GraphML</h3>
          <p className="muted small">{t('settings.graphmlHint')}</p>
          <button className="btn" onClick={() => api.downloadGraphml().catch((err) => setDataStatus({ kind: 'error', text: err.message }))}>
            <FileDown size={15} /> {t('settings.exportGraphml')}
          </button>

          <div className="danger-zone">
            <h3 className="settings-h"><Trash2 size={16} /> {t('settings.dangerTitle')}</h3>
            <p className="muted small">{t('settings.dangerText')}</p>
            <button className="btn danger" disabled={!hasGraph} onClick={async () => { await onClearGraph(); }}>
              <Trash2 size={15} /> {t('top.clearGraph')}
            </button>
          </div>
        </div>
      )}

      {tab === 'teams' && (
        <div className="tab-pane">
          <div className="callout"><MessagesSquare size={16} /> {t('settings.teamsNote')}</div>
          <div className="form-grid">
            <label className="field">
              <span>{t('settings.tenantId')}</span>
              <input className="mono" value={teams.tenantId} onChange={(e) => setTeams((s) => ({ ...s, tenantId: e.target.value }))} />
            </label>
            <label className="field">
              <span>{t('settings.clientId')}</span>
              <input className="mono" value={teams.clientId} onChange={(e) => setTeams((s) => ({ ...s, clientId: e.target.value }))} />
            </label>
            <label className="field full">
              <span>{t('settings.clientSecret')} {config.teams.hasClientSecret && <em>· {t('settings.saved')}</em>}</span>
              <input className="mono" disabled value="" title="TEAMS_CLIENT_SECRET"
                placeholder={config.teams.hasClientSecret ? '•••••••• (TEAMS_CLIENT_SECRET)' : 'TEAMS_CLIENT_SECRET (.env)'} />
            </label>
          </div>
        </div>
      )}
    </Modal>
  );
}
