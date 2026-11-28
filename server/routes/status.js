import { Router } from 'express';
import { featureStatus } from '../config.js';
import { dbHealthy } from '../db.js';

const router = Router();

// GET /api/status → which features are on. Never exposes key values.
router.get('/', (_req, res) => {
  res.json({ ...featureStatus(), db: dbHealthy() ? 'ok' : 'error' });
});

export default router;
