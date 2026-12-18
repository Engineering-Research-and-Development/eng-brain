import express from 'express';
import graph from './graph.js';
import entities from './entities.js';
import documents from './documents.js';
import ask from './ask.js';
import ingest from './ingest.js';
import jobs from './jobs.js';
import settings from './settings.js';
import embeddings from './embeddings.js';
import data from './data.js';
import audit from './audit.js';

/**
 * Route protette (req.user: { id, username, displayName, role, source }).
 * Ruoli: viewer legge · operator importa e corregge · admin configura e gestisce i dati.
 */
export default function secureRoutes() {
  const router = express.Router();

  router.get('/me', (req, res) => res.json(req.user));

  router.use('/graph', graph);
  router.use('/entities', entities);
  router.use('/documents', documents);
  router.use('/ask', ask);
  router.use('/ingest', ingest);
  router.use('/jobs', jobs);
  router.use('/settings', settings);
  router.use('/embeddings', embeddings);
  router.use('/data', data);
  router.use('/audit', audit);

  return router;
}
