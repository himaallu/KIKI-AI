import { Router } from 'express';
import { featureStatus } from '../config.js';
import { dbHealthy } from '../db.js';
import { dailyLimitReached } from '../services/usage.js';
import { ttsInfo } from '../services/tts.js';

const router = Router();

// GET /api/status → which features are on. Never exposes key values.
router.get('/', (_req, res) => {
  const limitReached = dailyLimitReached();
  const f = featureStatus();
  // A TTS provider whose daily quota ran out is paused until the reset: report the browser voice.
  const ttsPaused = ttsInfo().paused;
  res.json({
    ...f,
    tts: ttsPaused ? 'browser' : f.tts,
    ttsPaused,
    demoMode: f.demoMode || limitReached,
    llmLimitReached: limitReached,
    db: dbHealthy() ? 'ok' : 'error',
  });
});

export default router;
