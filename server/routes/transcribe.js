import express from 'express';
import { users } from '../db.js';
import { config } from '../config.js';

const router = express.Router();
const formats = { 'audio/webm': 'webm', 'audio/mp4': 'mp4', 'audio/ogg': 'ogg' };
router.post('/:userId/session', async (req, res) => {
  if (!config.elevenlabs.apiKey || !users.get(req.params.userId)) return res.sendStatus(404);
  try {
    const upstream = await fetch('https://api.elevenlabs.io/v1/single-use-token/realtime_scribe', {
      method:'POST', headers:{'xi-api-key': config.elevenlabs.apiKey}, signal:AbortSignal.timeout(3000),
    });
    if (!upstream.ok) return res.sendStatus(503);
    const {token} = await upstream.json();
    res.set('Cache-Control','no-store').json({token});
  } catch { res.sendStatus(503); }
});

router.post('/:userId', (req, res, next) => {
  if (!config.elevenlabs.apiKey) return res.sendStatus(503);
  if (!users.get(req.params.userId)) return res.sendStatus(404);
  if (!req.is(Object.keys(formats))) return res.sendStatus(415);
  next();
}, express.raw({ type: Object.keys(formats), limit: '5mb' }), async (req, res) => {
  if (!req.body?.length) return res.sendStatus(400);
  const type = req.get('Content-Type').split(';')[0].trim().toLowerCase();
  const form = new FormData();
  form.set('model_id', 'scribe_v2');
  form.set('tag_audio_events', 'false');
  form.set('file', new Blob([req.body], { type }), 'note.' + formats[type]);
  try {
    const response = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
      method: 'POST', headers: { 'xi-api-key': config.elevenlabs.apiKey },
      body: form, signal: AbortSignal.timeout(30000),
    });
    const data = await response.json();
    if (response.ok && typeof data.text === 'string') return res.json({ text: data.text.trim() });
    const permission = data.detail?.status === 'missing_permissions';
    return res.status(permission ? 403 : 502).json({ error: permission ? 'stt_permission' : 'stt_unavailable' });
  } catch {
    return res.status(502).json({ error: 'stt_unavailable' });
  }
});
export default router;
