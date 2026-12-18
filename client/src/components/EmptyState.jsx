import { useTranslation } from 'react-i18next';
import { Plug, Upload, Sparkles, ArrowRight } from 'lucide-react';

export default function EmptyState({ onConfigure, onImport, llmReady, canEdit = true }) {
  const { t } = useTranslation();
  const steps = [
    { icon: Plug, title: t('empty.step1'), text: t('empty.step1Text'), done: llmReady },
    { icon: Upload, title: t('empty.step2'), text: t('empty.step2Text') },
    { icon: Sparkles, title: t('empty.step3'), text: t('empty.step3Text') },
  ];
  return (
    <div className="hero">
      <div className="orbit" aria-hidden="true">
        <div className="ring r1"><span /></div>
        <div className="ring r2"><span /><span /></div>
        <div className="ring r3"><span /></div>
        <div className="core" />
      </div>
      <h1><span className="gradient-text">{t('empty.title')}</span></h1>
      <p className="hero-sub">{t('empty.subtitle')}</p>
      <div className="steps">
        {steps.map((s, i) => (
          <div key={i} className={`step glass ${s.done ? 'done' : ''}`}>
            <div className="step-num">{i + 1}</div>
            <s.icon size={20} className="step-icon" />
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </div>
        ))}
      </div>
      {canEdit && (
        <div className="hero-actions">
          {onConfigure && <button className="btn ghost lg" onClick={onConfigure}><Plug size={17} /> {t('empty.configure')}</button>}
          <button className="btn primary lg" onClick={onImport}>{t('empty.import')} <ArrowRight size={17} /></button>
        </div>
      )}
    </div>
  );
}
