// POST /api/turn — one conversation turn.
// mode "chat": onboarding by voice, the language/goal chips, and the "Shall I call you now?" offer.
// mode "call": one turn of a live call (demo script for now; the LLM arrives in Phase 4).
import { Router } from 'express';
import { users, messages, calls } from '../db.js';
import * as brain from '../services/brain.js';
import { applyTurnWords } from '../services/words.js';
import { checkGuardrails, blockedLine, LINES as GUARD, HELPLINE } from '../services/guardrails.js';
import { config } from '../config.js';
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

  // Guardrails apply to voice notes too: crisis words at any time, blocked topics once onboarded.
  const guard = checkGuardrails(spoken);
  if (guard.type === 'crisis') {
    out.push(kikiSays(user.id, GUARD.crisis, { special: 'crisis', helpline: HELPLINE }));
    return res.json({ user: publicUser(user), messages: out, action: 'show_helpline', helpline: HELPLINE });
  }
  if (guard.type === 'blocked' && onboardingStep(user) === 'ready') {
    out.push(kikiSays(user.id, blockedLine(guard.topic, user.mother_tongue, 1), { special: 'blocked', topic: guard.topic }));
    return res.json({ user: publicUser(user), messages: out });
  }

  const step = onboardingStep(user);
  if (step !== 'ready') {
    const name = !user.name && detectName(spoken);
    if (name) user = users.update(user.id, { name });

    // With an AI key, the AI reads the answer first (it understands "sell to foreign customers"
    // isn't "moving abroad"); keyword detection fills any gaps and is all there is without a key.
    let goalPhrase = null;
    const ai = await brain.extractOnboarding(spoken);
    if (step === 'language') {
      const p = ai?.pair || detectPair(spoken, sttLang);
      if (p) user = setPair(user, p);
    }
    if (!user.goal) {
      if (ai?.goal) {
        user = users.update(user.id, { goal: ai.goal });
        goalPhrase = ai.goal;
      } else {
        const g = detectGoal(spoken);
        if (g) user = users.update(user.id, { goal: g.label });
      }
    }
    if (!user.name && ai?.name) user = users.update(user.id, { name: ai.name });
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
  } else if (isCallRequest(spoken)) {
    out.push(offerCall(user.id, p));
  } else {
    // With an AI key Kiki answers the voice note; without one she suggests a call.
    const ai = await brain.chatReply({ user });
    if (ai?.self_harm_risk) {
      out.push(kikiSays(user.id, GUARD.crisis, { special: 'crisis', helpline: HELPLINE, by: 'llm' }));
      return res.json({ user: publicUser(users.get(user.id)), messages: out, action: 'show_helpline', helpline: HELPLINE });
    }
    if (ai) {
      const w = applyTurnWords(user.id, user.target_lang, ai.target_words_user_used_correctly, ai.target_words_kiki_introduced);
      out.push(kikiSays(user.id, ai.reply, { recasts: ai.recasts, unlocked: w.unlocked }));
    } else {
      out.push(kikiSays(user.id, say.letsCall(p)));
      out.push(offerCall(user.id, p));
    }
  }
  res.json({ user: publicUser(users.get(user.id)), messages: out, action: resultAction });
}));

// ---- One turn of a call ----
// Fixed lines for noise / mishearing (plan §7.2 step 2).
const NOISE = {
  retry: 'Thoda shor hai, ek baar phir bolna?',
  switch: 'Lagta hai jagah noisy hai. Chalo, voice note bhej do, main sun lungi.',
};
// Kiki messages that don't move the demo script forward.
const SPECIAL = new Set(['noise', 'blocked', 'crisis', 'prompt']);

async function callTurn(req, res, user) {
  const { callId, text, sttConfidence, noise, prompted } = req.body || {};
  const call = calls.get(Number(callId));
  if (!call || call.user_id !== user.id) return res.status(404).json({ error: 'call_not_found' });
  if (call.ended_at) return res.status(409).json({ error: 'call_ended' });
  const pair = publicUser(user).pair;
  const dial = brain.callDial(call.id, user.dial);
  const transcript = String(text || '').trim().slice(0, 1000);
  const confidence = typeof sttConfidence === 'number' ? sttConfidence : null;
  const history = () => messages.listCall(call.id, 1000);
  const say = (reply, meta = {}) =>
    messages.add({ userId: user.id, callId: call.id, role: 'kiki', text: reply, kind: 'call', meta: { recasts: [], ...meta } });
  const respond = (kiki, extra = {}) =>
    res.json({ text: kiki.text, transcript, recasts: kiki.meta.recasts || [], kikiMessageId: kiki.id, action: null, unlocked: [], dial, suggestion: null, ...extra });

  // After a crisis message the call stays paused: no further discussion, only the helpline.
  if (history().some((m) => m.role === 'kiki' && m.meta?.special === 'crisis')) {
    const kiki = say(GUARD.crisis, { special: 'crisis' });
    return respond(kiki, { action: 'show_helpline', pause: true, helpline: HELPLINE });
  }

  // A silence prompt Kiki spoke on the call screen ("take your time", an easier question):
  // save it first so the conversation history is complete.
  if (typeof prompted === 'string' && prompted.trim()) say(prompted.trim().slice(0, 300), { special: 'prompt' });

  // ---- 1. Noise / mishearing check ----
  if (noise || transcript.length < 2 || (confidence !== null && confidence < config.behaviour.sttMinConfidence)) {
    calls.addNoiseFailure(call.id);
    const lastKiki = [...history()].reverse().find((m) => m.role === 'kiki');
    const second = lastKiki?.meta?.special === 'noise';
    const kiki = say(second ? NOISE.switch : NOISE.retry, { special: 'noise', heard: transcript || null, confidence });
    return respond(kiki, { action: second ? 'switch_to_voice_note' : null, noise: true });
  }

  messages.add({ userId: user.id, callId: call.id, role: 'user', text: transcript, kind: 'call', meta: { confidence } });

  // ---- 2. Guardrails, before the LLM ----
  const guard = checkGuardrails(transcript);
  if (guard.type === 'crisis') {
    const kiki = say(GUARD.crisis, { special: 'crisis' });
    return respond(kiki, { action: 'show_helpline', pause: true, helpline: HELPLINE });
  }
  if (guard.type === 'blocked') {
    const strikes = history().filter((m) => m.role === 'kiki' && m.meta?.special === 'blocked').length + 1;
    const kiki = say(blockedLine(guard.topic, user.mother_tongue, strikes), { special: 'blocked', topic: guard.topic });
    return respond(kiki, { action: strikes >= 3 ? 'end_call' : null, strikes });
  }

  // ---- 3. LLM reply (or the next demo-script line when no key is set) ----
  const scriptedSoFar = history().filter((m) => m.role === 'kiki' && !SPECIAL.has(m.meta?.special)).length;
  const out = await brain.reply({ user, pair, callId: call.id, dial, kikiTurnsSoFar: scriptedSoFar });
  // Second safety net: the AI noticed self-harm risk the keywords missed (garbled speech, indirect words).
  if (out.self_harm_risk) {
    const kiki = say(GUARD.crisis, { special: 'crisis', by: 'llm' });
    return respond(kiki, { action: 'show_helpline', pause: true, helpline: HELPLINE });
  }
  // Word map: introduced → "understands"; used correctly 3 times → "can say".
  const w = applyTurnWords(user.id, user.target_lang, out.target_words_user_used_correctly, out.target_words_kiki_introduced);
  // Struggling → Kiki uses less of the new language for the rest of this call.
  const nextDial = out.user_struggling ? brain.lowerCallDial(call.id, user.dial) : dial;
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
    dial: nextDial,
    struggling: out.user_struggling && nextDial < dial,
  });
}

export default router;
