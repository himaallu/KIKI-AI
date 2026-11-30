// POST /api/turn — one conversation turn.
// mode "chat": onboarding by voice, the language/goal chips, and the "Shall I call you now?" offer.
// mode "call": one turn of a live call (demo script for now; the LLM arrives in Phase 4).
import { Router } from 'express';
import { users, messages, calls } from '../db.js';
import * as brain from '../services/brain.js';
import { applyTurnWords } from '../services/words.js';
import { checkGuardrails, blockedLine, LINES as GUARD, HELPLINE } from '../services/guardrails.js';
import { callPrompts } from '../services/callPrompts.js';
import { config } from '../config.js';
import { PAIRS } from '../services/languages.js';
import {
  goalByKey,
  isYes, isNo, isCallRequest, say, NOT_HEARD,
} from '../services/onboarding.js';
import { extractProfile, smallTalk, acknowledgement, question, practice, practicePhrase, feelsUnsure, levels } from '../services/learner.js';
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

function requestedLanguage(text) {
  if (/हिंदी में समझा|हिन्दी में समझा|(?:explain|speak|reply|say it) in hindi|hindi (?:mein|me) samjha/i.test(text)) return 'Hindi';
  if (/अंग्रेज़?ी में समझा|(?:explain|speak|reply|say it) in english|english (?:mein|me) samjha/i.test(text)) return 'English';
  return null;
}

function nextOnboardingReplies(user, out, spoken = '', ai = null, priorInvite = null) {
  const language = user.explanation_language || 'English';
  const hindi = language === 'Hindi';
  const coach = { ...user, mother_tongue: language };
  const meta = { speechLanguage: language, freeReply: Boolean(ai?.reply) };
  const ready = onboardingStep(user) === 'ready';
  if (ready && !user.onboarded) {
    users.update(user.id, { onboarded: 1, nudge_day: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), dial: [20,45,70][levels.indexOf(user.proficiency)] || 20 });
  }
  let reply = ai?.reply;
  // The app owns invitations. Even if the model includes one in its prose,
  // remove it before rendering the single actionable invitation.
  if (reply && (priorInvite || ai?.offeredPhrase)) {
    reply = (reply.match(/[^.!?।]+(?:[.!?।]+|$)/gu) || []).filter(part =>
      !/^\s*(?:(?:shall we|would you like to|can (?:we|i)|should we|want to|ready to)\s+(?:try|practi[sc]e)|(?:क्या )?.*(?:आज़माएँ|अभ्यास करें|प्रैक्टिस करें)\?)/iu.test(part)
    ).join('').trim();
  }
  if (!priorInvite && user.target_lang && (ai?.offeredPhrase || ready)) {
    meta.practiceInvite = true;
    meta.phrase = practicePhrase(user, ai?.offeredPhrase);
    const invitation = hindi ? 'एक छोटा वाक्य आज़माएँ?' : 'Would you like to try one phrase?';
    reply ||= ready ? (hindi ? `रोज़ ${user.daily_minutes} मिनट रखते हैं।` : `Let's plan for ${user.daily_minutes} minutes.`) : '';
    reply = [reply, invitation].filter(Boolean).join(' ');
  }
  if (!reply && ready) reply = hindi ? `ठीक है, रोज़ ${user.daily_minutes} मिनट रखते हैं।` : `Got it. We'll plan for ${user.daily_minutes} minutes a day.`;
  const concern = feelsUnsure(spoken);
  reply ||= concern ? (hindi ? 'बोलते समय सबसे मुश्किल क्या लगता है?' : 'What feels hardest when you try to speak?') : question(coach);
  out.push(kikiSays(user.id, reply, { ...meta, listening: concern }));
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
    if (onboardingStep(user) !== 'ready' || !offer || offer.user_id !== user.id || offer.meta.offer !== 'call' || offer.meta.answered) {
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
    nextOnboardingReplies(user, out, '', null, messages.listChat(user.id).findLast(m => m.meta.practiceInvite));
    return res.json({ user: publicUser(users.get(user.id)), messages: out });
  }

  // ---- A voice note (already transcribed by the browser) ----
  const spoken = String(text || '').trim().slice(0, 1000);
  out.push(messages.add({
    userId: user.id, role: 'user', text: spoken || '…',
    meta: { voice: req.body.input !== 'typed', durationMs: Number(durationMs) || null },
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
  const invite = messages.listChat(user.id).findLast(m => m.meta.practiceInvite);
  const language = requestedLanguage(spoken);
  if (language) {
    user = users.update(user.id, { explanation_language: language });
    const ai = brain.demoMode() ? null : await brain.chatReply({ user, voice: req.body.input !== 'typed' });
    const fallback = language === 'Hindi' ? 'ठीक है, मैं हिंदी में समझाऊँगी।' : "Sure, I'll explain in English.";
    out.push(kikiSays(user.id, ai?.reply || fallback, { speechLanguage: language, speechText: ai?.speechText }));
    return res.json({user: publicUser(user), messages: out});
  }
  if (invite && !invite.meta.answered && /^(?:yes(?:[, ]+please)?|sure|okay|ok|haan|हाँ|हां|बाद में|अभी नहीं|later|maybe later|not now|no(?:[, ]+thanks)?)[.!। ]*$/i.test(spoken)) {
    const decline = /later|not now|^no|बाद|नहीं/i.test(spoken);
    const hindi = user.explanation_language === 'Hindi';
    messages.setMeta(invite.id, {answered: decline ? 'postponed' : 'accepted'});
    const phrase = invite.meta.phrase || ({English:'Hello',Hindi:'नमस्ते',Kannada:'ನಮಸ್ಕಾರ'}[user.target_lang]);
    out.push(kikiSays(user.id, decline ? (hindi ? 'जब मन हो, फिर शुरू करेंगे।' : 'Of course. We can pick this up whenever you like.') : (hindi ? `कहकर देखिए: “${phrase}”` : `Try saying “${phrase}”`), {speechLanguage: user.explanation_language || 'English'}));
    return res.json({user:publicUser(user), messages:out});
  }
  const kind = smallTalk(spoken);
  if (kind) {
    const coach = { ...user, mother_tongue: user.explanation_language || 'English' };
    const line = acknowledgement(coach, kind);
    out.push(kikiSays(user.id, step === 'ready' || kind === 'mic' ? line : line + ' ' + question(coach)));
    return res.json({ user: publicUser(user), messages: out });
  }
  if (step === 'minutes' && !feelsUnsure(spoken) && !/[?？]/u.test(spoken)) {
    const { fields } = extractProfile(user, spoken, sttLang);
    if (fields.daily_minutes && /^(?:(?:oh no|i|can|only|give|spare|practice|practise|about|around|maybe|every|single|day|per|a|just|minutes?|mins?|to|five|ten|fifteen|twenty|thirty|रोज़?|दस|पाँच|मिनट)|[\s0-9०-९.,!।–-])+$/iu.test(spoken)) {
      user = users.update(user.id, fields);
      nextOnboardingReplies(user, out, spoken, null, invite);
      return res.json({user:publicUser(users.get(user.id)),messages:out});
    }
  }
  if (step !== 'ready') {
    const prior = messages.listChat(user.id).at(-2);
    const ai = await brain.extractOnboarding(spoken, step, user, invite, req.body.input !== 'typed');
    const { fields, pair: foundPair } = extractProfile(user, spoken, sttLang, ai);
    if (prior?.meta.listening && !ai) {
      if (step === 'profession' && !/i work|student|teacher|engineer/i.test(spoken)) delete fields.profession;
      if (step === 'goal' && !/i want|my goal|so i can/i.test(spoken)) delete fields.goal;
    }
    if (foundPair && PAIRS[foundPair]) user = setPair(user, foundPair);
    user = users.update(user.id, fields);
    const reflection = prior?.meta.listening && !ai && !Object.keys(fields).length && !feelsUnsure(spoken)
      ? { reply: user.explanation_language === 'Hindi'
        ? 'हम एक बार में एक ही वाक्य लेंगे। ' + question({ ...user, mother_tongue: 'Hindi' })
        : "We'll take it one sentence at a time. " + question({ ...user, mother_tongue: 'English' }) }
      : ai;
    nextOnboardingReplies(user, out, spoken, reflection, invite);
    return res.json({ user: publicUser(users.get(user.id)), messages: out });
  }

  // Learners can revise a time budget or share a difficulty after setup too.
  const revised = extractProfile({ ...user, daily_minutes: null }, spoken, sttLang).fields;
  if (revised.daily_minutes && /every day|every single day|a day|per day|daily|रोज़?|हर दिन/i.test(spoken)) {
    user = users.update(user.id, { daily_minutes: revised.daily_minutes });
    nextOnboardingReplies(user, out, spoken, null, invite);
    return res.json({ user: publicUser(users.get(user.id)), messages: out });
  }
  if (feelsUnsure(spoken)) user = users.update(user.id, {speaking_concern: spoken.slice(0,240)});
  if (feelsUnsure(spoken) && brain.demoMode()) {
    const hindi = user.explanation_language === 'Hindi';
    out.push(kikiSays(user.id, hindi ? 'कोई जल्दी नहीं है। बोलते समय सबसे मुश्किल क्या लगता है?' : 'We can take it slowly. What feels hardest when you try to speak?', { listening: true }));
    return res.json({ user: publicUser(user), messages: out });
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
    const ai = await brain.chatReply({ user, voice: req.body.input !== 'typed' });
    if (ai?.self_harm_risk) {
      out.push(kikiSays(user.id, GUARD.crisis, { special: 'crisis', helpline: HELPLINE, by: 'llm' }));
      return res.json({ user: publicUser(users.get(user.id)), messages: out, action: 'show_helpline', helpline: HELPLINE });
    }
    if (ai) {
      const w = applyTurnWords(user.id, user.target_lang, ai.target_words_user_used_correctly, ai.target_words_kiki_introduced);
      out.push(kikiSays(user.id, ai.reply, { speechText: ai.speechText, recasts: ai.recasts, unlocked: w.unlocked }));
    } else {
      const previous = messages.listChat(user.id).filter(m => m.meta.practiceTurn).length;
      out.push(kikiSays(user.id, practice({...user,mother_tongue:user.explanation_language || 'English'}, 1 + previous), { practiceTurn: true }));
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

  const requested = requestedLanguage(transcript);
  if (requested || feelsUnsure(transcript)) user = users.update(user.id, { ...(requested && {explanation_language: requested}), ...(feelsUnsure(transcript) && {speaking_concern: transcript.slice(0,240)}) });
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
      speechText: out.speechText,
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
    speechParts: kiki.speechParts,
    action: out.call_should_end ? 'end_call' : null, // goodbye said (or the demo script's closing line)
    suggestion: brain.demoMode() ? out.suggest : null,
    ...(requested && {prompts: callPrompts(user)}),
    llmError: out.llmError || null,
    unlocked: w.unlocked, // "New word unlocked: office" toast
    dial: nextDial,
    struggling: out.user_struggling && nextDial < dial,
  });
}

export default router;
