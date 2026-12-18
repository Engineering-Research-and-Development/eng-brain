import express from 'express';
import * as AuditEvent from '../../models/AuditEvent.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { handle } from '../../services/errors.js';

/** Registro delle modifiche (admin): ?limit= (max 1000). */
const router = express.Router();

router.get('/', requireRole('admin'), handle(async (req, res) => {
  res.json({ events: await AuditEvent.list(Number(req.query.limit) || 100) });
}));

export default router;
