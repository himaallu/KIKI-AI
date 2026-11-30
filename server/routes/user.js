import crypto from 'node:crypto';
import { Router } from 'express';
import { users, messages } from '../db.js';
import { GREETING } from '../services/onboarding.js';
import { publicUser } from '../services/userView.js';
import { dailyInvite, question, stepFor, smallTalk } from '../services/learner.js';
import { hindiVoices } from '../services/voices.js';
import { db } from '../db.js';
import { PAIRS } from '../services/languages.js';
import { DIAL_START } from '../services/dial.js';

const router = Router();
const validId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(id);

function createWithGreeting(id) {
  const user = users.create(id);
  messages.add({ userId: id, role: 'kiki', text: GREETING, meta: { voice: true } });
  return user;
}

function payload(id) {
  return { user: publicUser(users.get(id)), messages: messages.listChat(id) };
}

// POST /api/user { id? } → get-or-create. The browser keeps the id in localStorage.
router.post('/', (req, res) => {
  let { id } = req.body || {};
  if (id != null && !validId(id)) return res.status(400).json({ error: 'bad_user_id' });
  id = id || crypto.randomUUID();
  if (!users.get(id)) createWithGreeting(id);
  onVisit(id);
  res.json(payload(id));
});

// The learner gets at most one practice invitation on a return day (India time).
const onVisit = db.transaction(id => {
  let u = users.get(id);
  if (u.goal && smallTalk(u.goal)) u = users.update(id, { goal: null });
  if (stepFor(u) !== 'ready') {
    const latest = messages.listChat(id).at(-1);
    if (u.target_lang && (latest?.meta?.offer || (u.onboarded && !u.profession && !latest?.meta?.profilePrompt && latest?.text !== question({ ...u, mother_tongue: u.explanation_language || 'English' }) && !latest?.text?.includes('आवाज़')))) {
      messages.add({ userId: id, role: 'kiki', text: question({ ...u, mother_tongue: u.explanation_language || 'English' }), meta: { voice: true, profilePrompt: true } });
    }
    return;
  }
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  if (u.nudge_day === day) return;
  users.update(id, { nudge_day: day });
  if (u.nudge_day) messages.add({ userId: id, role: 'kiki', text: dailyInvite(u), meta: { voice: true } });
});

// GET /api/user/:id → { user, messages }
router.get('/:id', (req, res) => {
  if (!validId(req.params.id) || !users.get(req.params.id)) return res.status(404).json({ error: 'not_found' });
  res.json(payload(req.params.id));
});

// POST /api/user/reset { id } → wipe this user's data and start onboarding again.
router.post('/reset', (req, res) => {
  const { id } = req.body || {};
  if (!validId(id)) return res.status(400).json({ error: 'bad_user_id' });
  users.deleteAll(id);
  createWithGreeting(id);
  res.json(payload(id));
});

// POST /api/user/settings { id, pair?, callTime? } (Settings screen). Changing the language
// being learned restarts the dial at 20%; "My words" then shows that language's words.
router.post('/settings', (req, res) => {
  const { id, pair, callTime } = req.body || {};
  const user = validId(id) ? users.get(id) : null;
  if (!user) return res.status(404).json({ error: 'user_not_found' });
  const fields = {};
  if (req.body.explanationLanguage !== undefined) {
    if (!['English', 'Hindi'].includes(req.body.explanationLanguage)) return res.status(400).json({error:'bad_language'});
    fields.explanation_language = req.body.explanationLanguage;
  }
  if (req.body.voice !== undefined) {
    if (req.body.voice !== 'provider' && !Object.hasOwn(hindiVoices, req.body.voice)) return res.status(400).json({ error: 'bad_voice' });
    fields.voice = req.body.voice;
  }
  if (req.body.dailyMinutes !== undefined) {
    const m = req.body.dailyMinutes;
    if (!Number.isInteger(m) || m < 1 || m > 240) return res.status(400).json({ error: 'bad_minutes' });
    fields.daily_minutes = m;
  }
  if (pair !== undefined) {
    if (!PAIRS[pair]) return res.status(400).json({ error: 'bad_pair' });
    fields.mother_tongue = PAIRS[pair].mother;
    fields.target_lang = PAIRS[pair].target;
    if (PAIRS[pair].target !== user.target_lang) fields.dial = DIAL_START;
    if (user.goal) fields.onboarded = 1;
  }
  if (callTime !== undefined) {
    if (callTime !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(callTime)) return res.status(400).json({ error: 'bad_time' });
    fields.call_time = callTime || null;
  }
  users.update(id, fields);
  res.json({ user: publicUser(users.get(id)) });
});

// POST /api/user/next-day { id } (dev button "Simulate next day"): a day separator, then
// Kiki messages first, opening with something she remembers, and asks "Call karein?".
router.post('/next-day', async (req, res, next) => {
  try {
    const { id } = req.body || {};
    const user = validId(id) ? users.get(id) : null;
    if (!user) return res.status(404).json({ error: 'user_not_found' });
    const pu = publicUser(user);
    if (pu.step !== 'ready') return res.status(409).json({ error: 'not_onboarded' });
    const out = [];
    out.push(messages.add({ userId: id, role: 'kiki', text: 'Next day', kind: 'system', meta: { daySeparator: 'Next day' } }));
    const old = messages.pendingOffer(id);
    if (old) messages.setMeta(old.id, { answered: 'superseded' });
    const text = dailyInvite(user);
    out.push(messages.add({ userId: id, role: 'kiki', text, meta: { voice: true } }));
    res.json({ user: pu, messages: out });
  } catch (e) {
    next(e);
  }
});

export default router;
