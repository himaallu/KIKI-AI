import { Router } from 'express';
import { featureStatus } from '../config.js';
import { dbHealthy } from '../db.js';
import { dailyLimitReached } from '../services/usage.js';

const router = Router();

// GET /api/status → which features are on. Never exposes key values.
router.get('/', (_req, res) => {
  const limitReached = dailyLimitReached();
  res.json({ ...featureStatus(), demoMode: featureStatus().demoMode || limitReached, llmLimitReached: limitReached, db: dbHealthy() ? 'ok' : 'error' });
});

export default router;
