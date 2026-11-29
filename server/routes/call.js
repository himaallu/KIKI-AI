// POST /api/call/start, POST /api/call/end
import { Router } from 'express';
import { users, messages, calls } from '../db.js';
import { config } from '../config.js';
import { demoLine } from '../services/demoScript.js';
import { publicUser } from '../services/userView.js';

const router = Router();

function ownCall(user, callId) {
  const call = calls.get(Number(callId));
  return call && call.user_id === user.id ? call : null;
}

// Start a call: Kiki speaks first.
router.post('/start', (req, res) => {
  const user = users.get(req.body?.userId);
  if (!user) return res.status(404).json({ error: 'user_not_found' });
  const pu = publicUser(user);
  if (!pu.pair) return res.status(409).json({ error: 'not_onboarded' });

  calls.closeOpen(user.id);
  const call = calls.create(user.id);
  // Phase 4 replaces this with an LLM greeting when a key is set.
  const first = demoLine(pu.pair, 0);
  const msg = messages.add({ userId: user.id, callId: call.id, role: 'kiki', text: first.reply, kind: 'call', meta: { recasts: [] } });

  res.json({
    callId: call.id,
    startedAt: call.started_at,
    user: pu,
    dial: user.dial,
    kiki: { id: msg.id, text: msg.text, recasts: [] },
    // Scripted call (no LLM yet): the screen shows what to say next.
    demoMode: true,
    suggestion: first.suggest,
    maxCallSeconds: config.behaviour.maxCallSeconds,
    silenceEndMs: config.behaviour.silenceEndMs,
  });
});

// End a call: close it and post a "Voice call" entry in the chat.
// (Phase 5 adds the recap card and the dial increase here.)
router.post('/end', (req, res) => {
  const user = users.get(req.body?.userId);
  if (!user) return res.status(404).json({ error: 'user_not_found' });
  const call = ownCall(user, req.body?.callId);
  if (!call) return res.status(404).json({ error: 'call_not_found' });

  const alreadyEnded = Boolean(call.ended_at);
  const ended = calls.end(call.id);
  const durationSec = Math.max(0, Math.round((Date.parse(ended.ended_at) - Date.parse(ended.started_at)) / 1000));
  const log = alreadyEnded
    ? null
    : messages.add({
        userId: user.id,
        callId: call.id,
        role: 'kiki',
        text: 'Voice call',
        kind: 'system',
        meta: { callLog: { durationSec, turns: calls.kikiTurns(call.id) } },
      });

  res.json({ durationSec, messages: log ? [log] : [], user: publicUser(users.get(user.id)) });
});

export default router;
