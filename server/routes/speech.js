import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { chosenVoice, hindiVoices, localVoice } from '../services/voices.js';
import { speechProvider } from '../config.js';
import { users, messages } from '../db.js';
import { publicUser } from '../services/userView.js';
import { callPrompts } from '../services/callPrompts.js';
import { speechInput, synthesize } from '../services/speech.js';

const router = Router();
router.get('/', async (req, res) => {

  const { userId, message, prompt } = req.query;
  const user = typeof userId === 'string' && users.get(userId);
  if (!user) return res.sendStatus(404);

  let voice = chosenVoice(user);
  let remaining = [];
  let text, spoken, language = user.explanation_language || user.mother_tongue;
  if (typeof message === 'string' && /^\d+$/.test(message)) {
    const row = messages.get(Number(message));
    if (!row || row.user_id !== userId || row.role !== 'kiki' || row.kind === 'system') return res.sendStatus(404);
    text = row.text;
    spoken = row.meta.speechText;
    if (req.query.part !== undefined) {
      const parts = row.speechParts || [spoken || text];
      const index = Number(req.query.part);
      if (!/^\d+$/.test(req.query.part) || !Number.isSafeInteger(index) || index >= parts.length) return res.sendStatus(404);
      text = parts[index];
      spoken = text;
      if (index === 0 && voice !== 'provider') remaining = parts.slice(1);
    }
    language = row.meta.speechLanguage || language;
  } else {
    const lines = callPrompts(publicUser(user));
    if (prompt === 'sample') {
      voice = req.query.voice;
      if (typeof voice !== 'string' || (voice !== 'provider' && (!localVoice() || !Object.hasOwn(hindiVoices, voice)))) return res.sendStatus(400);
    }
    const allowed = { sample: 'नमस्ते! आराम से बताइए, आज आपका दिन कैसा रहा?', timeUp: lines.timeUp, takeYourTime: lines.takeYourTime, easyQuestion: lines.easyQuestion,
      filler0: lines.fillers[0], filler1: lines.fillers[1] };
    if (typeof prompt !== 'string' || !Object.hasOwn(allowed, prompt)) return res.sendStatus(404);
    text = allowed[prompt];
  }
  if (voice === 'provider' && speechProvider() === 'browser') return res.sendStatus(503);
  if (voice === 'provider' && !user.voice && process.env.KIKI_HINDI_DEMO_AUDIO === '1' && req.query.preview !== 'provider' && publicUser(user).pair === 'hi-en') {
    const filename = createHash('sha256').update(text).digest('hex') + '.m4a';
    const file = fileURLToPath(new URL('../demo-audio/' + filename, import.meta.url));
    if (existsSync(file)) return res.sendFile(file, { headers: { 'Cache-Control': 'private, no-cache' } });
  }
  try {
    res.type('audio/mpeg').set('Cache-Control', 'private, no-store');
    const wantsRange = req.headers.range && req.headers.range !== 'bytes=0-';
    const startedAt = performance.now();
    const markFirstAudio = () => res.set('Server-Timing', `synthesis;dur=${Math.round(performance.now()-startedAt)}`);
    const audio = await synthesize({ ...speechInput(text, spoken, language), voice }, (chunk) => {
      if (!wantsRange && !res.destroyed) {
        if (!res.headersSent) markFirstAudio();
        res.write(chunk);
      }
    });
    if (res.destroyed) return;
    if (remaining.length) {
      (async () => {
        for (const part of remaining) await synthesize({...speechInput(part, part, language), voice});
      })().catch(() => {});
    }
    if (res.headersSent) return res.end();
    markFirstAudio();
    res.set('Accept-Ranges', 'bytes');
    const ranges = req.range(audio.length);
    if (ranges === -1) return res.status(416).set('Content-Range', 'bytes */' + audio.length).end();
    if (Array.isArray(ranges) && ranges.type === 'bytes' && ranges.length === 1) {
      const { start, end } = ranges[0];
      return res.status(206).set('Content-Range', `bytes ${start}-${end}/${audio.length}`).send(audio.subarray(start, end + 1));
    }
    res.send(audio);
  } catch {
    if (res.headersSent) res.destroy();
    else if (!res.destroyed) res.status(502).type('text/plain').end('Speech unavailable');
  }
});
export default router;
