// POST /api/turn — one conversation turn.
// mode "chat": onboarding by voice, the language/goal chips, and the "Shall I call you now?" offer.
// mode "call": one turn of a live call (demo script for now; the LLM arrives in Phase 4).
import { Router } from 'express';
import { users, messages, calls } from '../db.js';
import * as brain from '../services/brain.js';
import { applyTurnWords } from '../services/words.js';
import { PAIRS } from '../services/languages.js';
import {
  detectPair, detectGoal, detectName, goalByKey, goalByLabel,
  isYes, isNo, isCallRequest, say, NOT_HEARD, NOT_UNDERSTOOD,
} from '../services/onboarding.js';
import { onboardingStep, publicUser } from '../services/userView.js';

const router = Router();
// Express 4 doesn't catch errors from async handlers: pass them to the error middleware.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function kikiSays(userId, text, meta = {}) {
  return messages.add({ userId, role: 'kiki', text, meta: { voice: true, ...meta } });
}

function offerCall(userId, pair) {
  // Older unanswered offers lose their buttons; only the newest one is live.
  const old = messages.pendingOffer(userId);
  if (old) messages.setMeta(old.id, { answered: 'superseded' });
  return kikiSays(userId, say.offer(pair), { offer: 'call', answered: null });
}

function setPair(user, pair) {
  return users.update(user.id, { mother_tongue: PAIRS[pair].mother, target_lang: PAIRS[pair].target });
}

// After language or goal changes: ask for what's missing, or confirm and offer the call.
function nextOnboardingReplies(user, out, goalPhrase = null) {
  const pair = publicUser(user).pair;
  const step = onboardingStep(user);
  if (step === 'language') {
    out.push(kikiSays(user.id, NOT_UNDERSTOOD, { chips: 'language' }));
  } else if (step === 'goal') {
    out.push(kikiSays(user.id, say.askGoal(pair)));
  } else {
    users.update(user.id, { onboarded: 1 });
    const goal = goalByLabel(user.goal) || (goalPhrase ? { phrase: { hi: goalPhrase, ta: goalPhrase, en: goalPhrase.toLowerCase() } } : null);
    out.push(kikiSays(user.id, say.confirm(pair, goal)));
    out.push(offerCall(user.id, pair));
  }
}

function answerOffer(user, offer, answer, out) {
  messages.setMeta(offer.id, { answered: answer });
  const pair = publicUser(user).pair;
  if (answer === 'yes') return 'start_call';
  out.push(kikiSays(user.id, say.notNow(pair)));
  return null;
}

router.post('/', wrap(async (req, res) => {
  const { userId, mode = 'chat', text, sttLang, durationMs, pair, goal, action, messageId } = req.body || {};
  let user = typeof userId === 'string' ? users.get(userId) : null;
  if (!user) return res.status(404).json({ error: 'user_not_found' });
  if (mode === 'call') return callTurn(req, res, user);
  if (mode !== 'chat') return res.status(400).json({ error: 'bad_mode' });

  const out = [];
  let resultAction = null;

  // ---- Tapped Yes / Not now on a call offer ----
  if (action === 'call_yes' || action === 'call_not_now') {
    const offer = messages.get(Number(messageId));
    if (!offer || offer.user_id !== user.id || offer.meta.offer !== 'call' || offer.meta.answered) {
      return res.status(409).json({ error: 'offer_not_open' });
    }
    const answer = action === 'call_yes' ? 'yes' : 'not_now';
    out.push(messages.add({ userId: user.id, role: 'user', text: answer === 'yes' ? 'Yes' : 'Not now', meta: { voice: false } }));
    resultAction = answerOffer(user, offer, answer, out);
    return res.json({ user: publicUser(users.get(user.id)), messages: out, action: resultAction });
  }

  // ---- Tapped a language-pair chip or (no-voice fallback) a goal chip ----
  if (pair || goal) {
    if (pair && !PAIRS[pair]) return res.status(400).json({ error: 'bad_pair' });
    const g = goal ? goalByKey(goal) : null;
    if (goal && !g) return res.status(400).json({ error: 'bad_goal' });
    out.push(messages.add({ userId: user.id, role: 'user', text: pair ? PAIRS[pair].label : g.label, meta: { voice: false } }));
    if (pair) user = setPair(user, pair);
    if (g) user = users.update(user.id, { goal: g.label });
    nextOnboardingReplies(user, out);
    return res.json({ user: publicUser(users.get(user.id)), messages: out });
  }

  // ---- A voice note (already transcribed by the browser) ----
  const spoken = String(text || '').trim().slice(0, 1000);
  out.push(messages.add({
    userId: user.id, role: 'user', text: spoken || '…',
    meta: { voice: true, durationMs: Number(durationMs) || null },
  }));

  if (spoken.length < 2) {
    out.push(kikiSays(user.id, NOT_HEARD));
    return res.json({ user: publicUser(user), messages: out });
  }

  const step = onboardingStep(user);
  if (step !== 'ready') {
    const name = !user.name && detectName(spoken);
    if (name) user = users.update(user.id, { name });

    if (step === 'language') {
      const p = detectPair(spoken, sttLang);
      if (p) user = setPair(user, p);
    }
    const g = detectGoal(spoken);
    if (g && !user.goal) user = users.update(user.id, { goal: g.label });

    // Keywords couldn't tell? Ask the LLM (only when a key is set; saves quota otherwise).
    let goalPhrase = null;
    const missingPair = onboardingStep(user) === 'language';
    if (missingPair || !user.goal) {
      const ai = await brain.extractOnboarding(spoken);
      if (ai) {
        if (missingPair && ai.pair) user = setPair(user, ai.pair);
        if (!user.goal && ai.goal) {
          user = users.update(user.id, { goal: ai.goal });
          goalPhrase = ai.goal;
        }
        if (!user.name && ai.name) user = users.update(user.id, { name: ai.name });
      }
    }
    if (step === 'goal' && !user.goal) {
      // We asked "why?" and got an answer we can't categorise: keep their own words.
      user = users.update(user.id, { goal: spoken.slice(0, 120) });
    }
    nextOnboardingReplies(user, out, goalPhrase);
    return res.json({ user: publicUser(users.get(user.id)), messages: out });
  }

  // ---- Onboarded: answer an open offer by voice ("haan" / "abhi nahi"), or offer a call ----
  const p = publicUser(user).pair;
  const offer = messages.pendingOffer(user.id);
  if (offer && (isYes(spoken) || isNo(spoken))) {
    resultAction = answerOffer(user, offer, isYes(spoken) ? 'yes' : 'not_now', out);
  } else {
    if (!isCallRequest(spoken)) out.push(kikiSays(user.id, say.letsCall(p)));
    out.push(offerCall(user.id, p));
  }
  res.json({ user: publicUser(users.get(user.id)), messages: out, action: resultAction });
}));

// ---- One turn of a call ----
async function callTurn(req, res, user) {
  const { callId, text } = req.body || {};
  const call = calls.get(Number(callId));
  if (!call || call.user_id !== user.id) return res.status(404).json({ error: 'call_not_found' });
  if (call.ended_at) return res.status(409).json({ error: 'call_ended' });
  const pair = publicUser(user).pair;

  const transcript = String(text || '').trim().slice(0, 1000);
  if (!transcript) return res.status(400).json({ error: 'empty_turn' }); // noise handling: Phase 6

  messages.add({ userId: user.id, callId: call.id, role: 'user', text: transcript, kind: 'call' });

  // LLM reply (or the next demo-script line when no key is set).
  const out = await brain.reply({ user, pair, callId: call.id, dial: user.dial, kikiTurnsSoFar: calls.kikiTurns(call.id) });
  // Word map: introduced → "understands"; used correctly 3 times → "can say".
  const w = applyTurnWords(user.id, user.target_lang, out.target_words_user_used_correctly, out.target_words_kiki_introduced);
  const kiki = messages.add({
    userId: user.id, callId: call.id, role: 'kiki', text: out.reply, kind: 'call',
    meta: {
      recasts: out.recasts,
      used: w.used,
      introduced: w.introduced,
      unlocked: w.unlocked,
      struggling: out.user_struggling,
    },
  });

  res.json({
    text: out.reply,
    transcript,
    recasts: out.recasts,
    kikiMessageId: kiki.id,
    action: out.call_should_end ? 'end_call' : null, // goodbye said (or the demo script's closing line)
    suggestion: brain.demoMode() ? out.suggest : null,
    llmError: out.llmError || null,
    unlocked: w.unlocked, // "New word unlocked: office" toast
    dial: user.dial,
  });
}

export default router;
