import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import config, { SERVER_DIR } from './config/index.js';
import { assertAuthConfig } from './auth/index.js';
import { closeDb, connect, migrate } from './db/index.js';
import { recoverJobs } from './services/ingest.js';
import apiRouter from './routes/index.js';

/**
 * EngBrain API: knowledge graph aziendale su Neo4j, login Microsoft Entra ID.
 * Le route stanno sotto /api/v1 (basic: pubbliche · auth: protette); in produzione lo stesso
 * server distribuisce anche il frontend compilato (client/dist).
 *
 * @param {{ authConfig?: object, jwks?: object }} options  per i test: auth e chiavi locali
 */
export function createApp({ authConfig = config.auth, jwks } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  app.set('trust proxy', config.trustProxy);
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
    next();
  });
  if (config.stage !== 'test') {
    app.use('/api', (req, res, next) => {
      const t0 = Date.now();
      res.on('finish', () => console.log(`${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${Date.now() - t0}ms`));
      next();
    });
  }
  app.use(express.json({ limit: config.expressLimit }));

  app.use('/api', apiRouter({ authConfig, jwks }));
  app.use('/api', (req, res, next) => {
    const error = new Error(`Nessuna route per ${req.method} ${req.originalUrl}`);
    error.status = 404;
    next(error);
  });

  // Frontend compilato (npm run build && npm start)
  const dist = path.join(SERVER_DIR, '..', 'client', 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || (err.type === 'entity.parse.failed' ? 400 : 500);
    if (status >= 500) console.error(`${req.method} ${req.originalUrl}:`, err);
    res.status(status).json({
      error: {
        message: status >= 500 && config.stage === 'production' ? 'Errore interno' : err.message,
        ...(err.details !== undefined && { details: err.details }),
      },
    });
  });

  return app;
}

/** Verifica la configurazione, attende Neo4j, applica le migrazioni e avvia il server. */
export async function start() {
  assertAuthConfig(config.auth, config.host);
  await connect();
  await migrate();
  await recoverJobs();
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(config.port, config.host, () => resolve(s));
  });
  const where = `http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${server.address().port}`;
  console.log(`EngBrain API su ${where} · Neo4j ${config.neo4j.uri} · login: ${config.auth.mode}`);

  const shutdown = (signal) => {
    console.log(`${signal}: chiusura in corso…`);
    server.close(() => closeDb().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  start().catch(async (error) => {
    console.error(`Avvio non riuscito: ${error.message}`);
    if (/Neo4j|ServiceUnavailable|NEO4J|connect/i.test(`${error.code} ${error.message}`)) {
      console.error('Avvia il database con "npm run db:up" e controlla NEO4J_URI / NEO4J_PASSWORD in .env');
    }
    await closeDb();
    process.exit(1);
  });
}
