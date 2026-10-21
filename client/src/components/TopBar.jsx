import { useTranslation } from 'react-i18next';
import { Check, Languages, Monitor, Moon, Search, Sparkles, Sun, Trash2, Upload } from 'lucide-react';
import Logo from './Logo.jsx';
import Popover from './ui/Popover.jsx';
import { LANGUAGES } from '../i18n/index.js';

const THEMES = [
  { mode: 'light', icon: Sun },
  { mode: 'dark', icon: Moon },
  { mode: 'system', icon: Monitor },
];

export default function TopBar({ stats, config, theme, onOpenPalette, onImport, onSettings, onAsk, onClear, canClear }) {
  const { t, i18n } = useTranslation();
  const ThemeIcon = THEMES.find((x) => x.mode === theme.mode)?.icon || Monitor;
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const llmReady = Boolean(config?.llm.model);

  return (
    <header className="topbar glass">
      <div className="brand">
        <Logo />
        <div className="brand-text">
          <span className="brand-name">EngBrain</span>
          <span className="brand-tag">{t('app.tagline')}</span>
        </div>
      </div>

      <button className="search-trigger" onClick={onOpenPalette}>
        <Search size={16} />
        <span>{t('top.search')}</span>
        <kbd>{isMac ? '⌘' : 'Ctrl'} K</kbd>
      </button>

      <div className="stat-pills">
        <span className="stat"><b>{stats.nodes}</b>{t('stats.entities')}</span>
        <span className="stat"><b>{stats.links}</b>{t('stats.relations')}</span>
        <span className="stat"><b>{stats.docs}</b>{t('stats.sources')}</span>
      </div>

      <div className="top-actions">
        <button className={`llm-chip ${llmReady ? 'ready' : 'missing'}`} onClick={onSettings} title={t('top.settings')}>
          <span className="pulse-dot" />
          <span className="ellipsis">{llmReady ? config.llm.model : t('top.llmNotConfigured')}</span>
        </button>

        <button className="icon-btn" onClick={onAsk} title={t('tabs.ask')} aria-label={t('tabs.ask')}>
          <Sparkles size={18} />
        </button>

        <Popover label={t('top.language')} trigger={<Languages size={18} />}>
          <div className="menu-title">{t('top.language')}</div>
          {LANGUAGES.map((l) => (
            <button key={l.code} className="menu-item" onClick={() => i18n.changeLanguage(l.code)}>
              <span className="lang-code">{l.code.toUpperCase()}</span>
              <span className="grow">{l.label}</span>
              {i18n.resolvedLanguage === l.code && <Check size={15} />}
            </button>
          ))}
        </Popover>

        <Popover label={t('top.theme')} trigger={<ThemeIcon size={18} />}>
          <div className="menu-title">{t('top.theme')}</div>
          {THEMES.map(({ mode, icon: Icon }) => (
            <button key={mode} className="menu-item" onClick={() => theme.setMode(mode)}>
              <Icon size={15} />
              <span className="grow">{t(`theme.${mode}`)}</span>
              {theme.mode === mode && <Check size={15} />}
            </button>
          ))}
        </Popover>

        {canClear && (
          <button className="icon-btn danger" onClick={onClear} title={t('top.clearGraph')} aria-label={t('top.clearGraph')}>
            <Trash2 size={17} />
          </button>
        )}

        <button className="btn primary" onClick={onImport}>
          <Upload size={16} /> <span className="hide-sm">{t('top.import')}</span>
        </button>
      </div>
    </header>
  );
}
