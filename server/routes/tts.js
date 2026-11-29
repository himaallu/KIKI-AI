import fs from 'node:fs';
import { Router } from 'express';
import { synthesize, cached, ttsEnabled } from '../services/tts.js';

const router = Router();

// POST /api/tts { text, cacheOnly? } → audio/wav of Kiki saying it.
// 404 tts_off when no TTS provider is set (the browser voice is used); 503 when the provider is
// busy or out of quota for now (the browser voice is used for that line).
// cacheOnly: only answer if it's already cached (used for quick "Achha…" fillers), and warm the cache otherwise.
router.post('/', async (req, res) => {
  const text = String(req.body?.text || '').slice(0, 600);
  if (!ttsEnabled()) return res.status(404).json({ error: 'tts_off' });
  if (!text.trim()) return res.status(400).json({ error: 'empty' });
  if (req.body?.cacheOnly) {
    const file = cached(text);
    if (!file) {
      synthesize(text).catch(() => {});
      return res.status(404).json({ error: 'not_cached' });
    }
    return res.type('audio/wav').set('Cache-Control', 'private, max-age=86400').send(fs.readFileSync(file));
  }
  try {
    const file = await synthesize(text);
    res.type('audio/wav').set('Cache-Control', 'private, max-age=86400').send(fs.readFileSync(file));
  } catch (e) {
    res.status(503).json({ error: e.rateLimited || e.status === 429 ? 'tts_busy' : 'tts_failed', retryAfterMs: e.retryAfterMs || null });
  }
});

export default router;
