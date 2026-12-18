import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import i18n from './i18n/index.js';
import App from './App.jsx';
import { initAuth } from './auth.js';
import './styles.css';

const root = createRoot(document.getElementById('root'));

// Prima il login (se il server lo richiede), poi l'app.
initAuth()
  .then((ready) => ready && root.render(<App />))
  .catch((err) => root.render(
    <div className="boot-error" role="alert">
      <h1>EngBrain</h1>
      <p>{i18n.t('auth.error', { message: err.message })}</p>
      <button className="btn primary" onClick={() => window.location.reload()}>{i18n.t('auth.retry')}</button>
    </div>,
  ));
