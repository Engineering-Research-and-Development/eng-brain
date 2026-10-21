import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Shapes } from 'lucide-react';
import Modal from './ui/Modal.jsx';
import { colorOf, iconOf, TYPE_META } from '../colors.js';

/** Rinomina (mode 'rename') o cambio di tipo (mode 'type') di un'entità. */
export default function EntityEditModal({ mode, node, onSave, onClose }) {
  const { t } = useTranslation();
  const [name, setName] = useState(node.name);
  const [type, setType] = useState(node.type);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await onSave(mode === 'rename' ? { name } : { type });
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const unchanged = mode === 'rename' ? !name.trim() || name.trim() === node.name : type === node.type;

  return (
    <Modal
      title={mode === 'rename' ? t('entity.renameTitle') : t('entity.typeTitle', { name: node.name })}
      icon={mode === 'rename' ? Pencil : Shapes}
      onClose={onClose}
      footer={(
        <>
          <button className="btn ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button className="btn primary" onClick={save} disabled={busy || unchanged}>{t('entity.save')}</button>
        </>
      )}
    >
      {mode === 'rename' ? (
        <form onSubmit={(e) => { e.preventDefault(); if (!unchanged) save(); }}>
          <label className="field">
            <span>{t('entity.newName')}</span>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        </form>
      ) : (
        <div className="type-grid">
          {Object.keys(TYPE_META).map((tp) => {
            const Icon = iconOf(tp);
            return (
              <button key={tp} className={`type-option ${type === tp ? 'on' : ''}`} style={{ '--c': colorOf(tp) }} onClick={() => setType(tp)}>
                <Icon size={18} />
                <span>{t(`types.${tp}`)}</span>
              </button>
            );
          })}
        </div>
      )}
      {error && <div className="callout error">{error}</div>}
    </Modal>
  );
}
