import { briefReply } from './spokenText.js';
import { prepareSpokenReply } from './speech.js';
import { practice } from './learner.js';
// Kiki's replies on a call: the LLM when a key is set, otherwise the demo script.
import { config } from '../config.js';
import { messages, memory, words } from '../db.js';
import { generateJSON } from './llm.js';
import { dailyLimitReached } from './usage.js';
import { demoLine } from './demoScript.js';
import { PAIRS } from './languages.js';
import { buildKikiPrompt, greetingInstruction, KIKI_SCHEMA, ONBOARDING_PROMPT, ONBOARDING_SCHEMA } from '../prompts/kiki.js';

const FALLBACK = {
  Hindi: {
    error: 'Sorry, network thoda slow hai. Phir se bolna?',
    quota: 'Aaj ke liye mera time khatam ho gaya! Kal phir baat karte hain. Bye!',
  },
  Tamil: {
    error: 'Sorry, network konjam slow. Thirumba sollunga?',
    quota: 'Indha naal-ku time mudinjiduchu! Kal phir baat karenge. Bye!',
  },
  English: {
    error: 'Sorry, I lost you for a second. Phir se bolo?',
    quota: 'I have to go for today! Kal phir baat karte hain. Bye!',
  },
};

const strings = (list, max = 8) =>
  (Array.isArray(list) ? list : [])
    .map((w) => String(w || '').trim())
    .filter((w) => w && w.length < 60)
    .slice(0, max);

// Make the model's JSON safe to use whatever it returned.
function normalise(json, raw) {
  let reply = typeof json?.reply === 'string' ? json.reply.trim() : '';
  if (!reply && raw && !raw.trim().startsWith('{')) reply = raw.trim(); // plan: fall back to the raw text
  return {
    reply: reply.slice(0, 500),
    speechText: typeof json?.speechText === 'string' ? json.speechText.trim().slice(0, 650) : undefined,
    recasts: (Array.isArray(json?.recasts) ? json.recasts : [])
      .filter((r) => r && typeof r.natural_version === 'string' && r.natural_version.trim())
      .map((r) => ({ user_said: String(r.user_said || '').slice(0, 300), natural_version: r.natural_version.trim().slice(0, 300) }))
      .slice(0, 3),
    target_words_user_used_correctly: strings(json?.target_words_user_used_correctly).map((w) => w.toLowerCase()),
    target_words_kiki_introduced: strings(json?.target_words_kiki_introduced).map((w) => w.toLowerCase()),
    new_memory_facts: strings(json?.new_memory_facts, 3),
    user_struggling: Boolean(json?.user_struggling),
    call_should_end: Boolean(json?.call_should_end),
    self_harm_risk: Boolean(json?.self_harm_risk),
  };
}

async function coachReply(json, user) {
  const hindi = user.explanation_language === 'Hindi';
  let text = typeof json?.reply === 'string' ? json.reply.trim() : '';
  if (hindi && text && !/[ऀ-ॿ]/u.test(text)) {
    if (/[ऀ-ॿ]/u.test(json.speechText || '')) text = json.speechText;
    else {
      const {json: fixed} = await generateJSON({
        system: 'Rewrite this coaching reply in conversational Hindi using Devanagari. Keep the English practice phrase in English. One short sentence. Return only the reply field.',
        messages:[{role:'user',text}],schema:{type:'object', properties:{reply:{type:'string'}},required:['reply']},
        purpose:'Hindi pronunciation',maxTokens:350,
      });
      if (typeof fixed?.reply === 'string' && /[ऀ-ॿ]/u.test(fixed.reply)) text = fixed.reply;
      else text = 'आप किस बात पर अटक रहे हैं?';
    }
  }
  return briefReply(text);
}

function fallback(user, kind) {
  const lines = FALLBACK[user.mother_tongue] || FALLBACK.Hindi;
  return {
    reply: lines[kind],
    recasts: [],
    target_words_user_used_correctly: [],
    target_words_kiki_introduced: [],
    new_memory_facts: [],
    user_struggling: false,
    call_should_end: kind === 'quota',
    self_harm_risk: false,
    llmError: kind,
  };
}

async function askLlm({ user, callId, dial, purpose, extraUserLine }) {
  const facts = memory.list(user.id);
  const system = buildKikiPrompt({ user, dial, memoryFacts: facts, knownWords: words.known(user.id) });
  const history = messages.listRecentTalk(user.id, 12).map((m) => ({ role: m.role === 'user' ? 'user' : 'kiki', text: m.text }));
  if (extraUserLine) history.push({ role: 'user', text: extraUserLine(facts) });
  try {
    const { json, raw } = await generateJSON({ system, messages: history, schema: KIKI_SCHEMA, onReply: prepareSpokenReply(user), purpose, maxTokens: 700 });
    const out = normalise(json, raw);
    if (json?.reply) out.speechText = out.reply = await coachReply(json, user);
    if (!out.reply) return fallback(user, 'error');
    memory.add(user.id, out.new_memory_facts);
    return out;
  } catch (e) {
    return fallback(user, e.rateLimited ? 'quota' : 'error');
  }
}

// Demo script when there's no key, or when today's LLM_DAILY_LIMIT has been reached.
export const demoMode = () => !config.llm.enabled || dailyLimitReached();

// ---- Per-call dial (plan §7.3): lowered by 10 for the rest of the call when the person is
// struggling. Kept in memory only; the saved dial is untouched.
const callDials = new Map(); // callId → dial for this call
export function callDial(callId, base) {
  return callDials.has(callId) ? callDials.get(callId) : base;
}
export function lowerCallDial(callId, base) {
  const current = callDial(callId, base);
  const lowered = Math.max(10, base - 10);
  if (lowered < current) callDials.set(callId, lowered);
  return callDial(callId, base);
}
export function forgetCall(callId) {
  callDials.delete(callId);
}

// Kiki's first line when the call connects.
// Reply to a WhatsApp-style voice note in the chat (after onboarding, with a key).
export async function chatReply({ user, voice = false }) {
  if (demoMode()) return null;
  const facts = memory.list(user.id);
  const system =
    buildKikiPrompt({ user, dial: user.dial, memoryFacts: facts, knownWords: words.known(user.id) }) +
    '\n\nYou are replying to a voice note in a WhatsApp chat (not a call). Keep it to 1-2 short sentences. call_should_end is always false.';
  // Recent voice notes AND recent call turns, so Kiki remembers what you just talked about on the call.
  const history = messages.listRecentTalk(user.id, 14).map((m) => ({ role: m.role === 'user' ? 'user' : 'kiki', text: m.text }));
  try {
    const { json, raw } = await generateJSON({ system, messages: history, schema: KIKI_SCHEMA, onReply: voice ? prepareSpokenReply(user) : undefined, purpose: 'voice note reply', maxTokens: 700 });
    const out = normalise(json, raw);
    if (json?.reply) out.speechText = out.reply = await coachReply(json, user);
    if (!out.reply) return null;
    memory.add(user.id, out.new_memory_facts);
    return out;
  } catch (e) {
    return e.rateLimited ? fallback(user, 'quota') : null;
  }
}

export async function greeting({ user, pair, callId, dial }) {
  if (demoMode()) {
    // A returning caller hears a memory first ("So, did your boss calm down?"), then the script.
    const opener = memory.list(user.id).length ? demoOpener(user, pair) : null;
    const first = demoLine(pair, 0);
    if (user.profession && user.proficiency) return { ...first, reply: practice({ ...user, mother_tongue: user.explanation_language || "English" }), suggest: null };
    return { ...first, reply: opener ? `${opener} ${first.reply}` : first.reply, demo: true };
  }
  const out = await askLlm({ user, callId, dial, purpose: 'greeting', extraUserLine: (facts) => greetingInstruction(user, facts) });
  // If the LLM is unavailable at the start, open with the scripted greeting instead of an apology.
  if (out.llmError === 'error') return { ...demoLine(pair, 0), llmError: 'error' };
  return out;
}

// Kiki's answer to what the person just said (already saved as the latest call message).
export async function reply({ user, pair, callId, dial, kikiTurnsSoFar }) {
  if (demoMode()) {
    const line = demoLine(pair, kikiTurnsSoFar);
    if (user.profession && user.proficiency) {
      const end = kikiTurnsSoFar >= Math.min(Math.max(3, user.daily_minutes), 8);
      const hi = user.explanation_language === 'Hindi';
      const prompts = hi ? ['अच्छा, अब सामने वाले से एक सवाल पूछिए।', 'उस बात को एक और तरीके से कैसे कहेंगे?', 'इस बातचीत में अगला वाक्य क्या होगा?', 'अपने अनुभव से एक उदाहरण दीजिए।'] :
        ['What would you ask the other person?', 'How else could you say that?', 'What would you say next?', 'Could you give an example from your day?'];
      return { ...line, reply: end ? (hi ? 'आज इतना ही। जब मन हो, फिर बात करेंगे।' : 'Let’s leave it there for today. See you next time!') : prompts[Math.max(0, kikiTurnsSoFar - 1) % prompts.length],
        suggest: null, recasts: [], new_memory_facts: [], target_words_user_used_correctly: [], target_words_kiki_introduced: [], call_should_end: end };
    }
    memory.add(user.id, line.new_memory_facts); // so "Simulate next day" can remember things in demo mode too
    return { ...line, call_should_end: line.isLast, demo: true };
  }
  return askLlm({ user, callId, dial, purpose: 'call reply' });
}

export const pairLabel = (pair) => PAIRS[pair]?.label;

// Onboarding help: only called when keyword detection couldn't find the pair or the goal.
// Returns { pair|null, goal|null, name|null } or null if the LLM is off/unavailable.
export async function extractOnboarding(text, step, user, priorInvite, voice) {
  if (demoMode()) return null;
  try {
    const { json } = await generateJSON({
      system: ONBOARDING_PROMPT + "\nCurrent profile: " + JSON.stringify({ explanationLanguage: user.explanation_language || 'English', priorPractice: priorInvite?.meta.answered || (priorInvite ? 'offered' : null), speakingConcern: user.speaking_concern, language: user.target_lang, profession: user.profession, purpose: user.goal, level: user.proficiency, minutes: user.daily_minutes, nextField: step }),
      messages: messages.listChat(user.id).slice(-8).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.text })),
      schema: ONBOARDING_SCHEMA,
      onReply: voice ? prepareSpokenReply(user) : undefined,
      purpose: 'onboarding',
      maxTokens: 350,
      temperature: 0,
    });
    if (!json) return null;
    const pair = PAIRS[json.pair] ? json.pair : null;
    let goal = typeof json.goal === 'string' && json.goal.trim() ? json.goal.trim().slice(0, 60) : null;
    // "Learn English" isn't a reason: ask "why?" instead of confirming nonsense like "Learn English ke liye English?".
    if (goal && /^(?:(?:to )?(?:learn|speak|practi[sc]e|improve|study) )?(?:english|hindi|tamil|kannada)$/i.test(goal)) goal = null;
    const name = typeof json.name === 'string' && /^[\p{L}' -]{2,30}$/u.test(json.name.trim()) ? json.name.trim() : null;
    return { pair, goal, name, offeredPhrase: typeof json.offeredPhrase === 'string' ? json.offeredPhrase.trim().slice(0,150) : '', reply: await coachReply(json, user), profession: typeof json.profession === 'string' ? json.profession.trim().slice(0,100) : null,
      proficiency: json.proficiency, daily_minutes: json.daily_minutes };
  } catch {
    return null;
  }
}

// ---- "Simulate next day": Kiki messages first, opening with something she remembers ----
const CALL_ASK = {
  Hindi: 'Call karein? Bas 5 minute.',
  Tamil: 'Call pannalaama? Bas 5 minute.',
  English: 'Call karein? Shall we talk? Bas 5 minute.',
};

// Scripted openers for facts the demo scripts create (plus a friendly default).
const DEMO_OPENERS = [
  [/boss/i, { Hindi: 'So, did your boss calm down?', English: 'So, did your boss calm down?', Tamil: 'Boss calm aagitaara?' }],
  [/interview/i, { Hindi: 'So, interview kaisa gaya?', English: 'So, interview kaisa gaya? How did it go?', Tamil: 'Interview eppadi pochu?' }],
  [/meeting/i, { Hindi: 'Meeting kaisi rahi?', English: 'Meeting kaisi rahi? How was it?', Tamil: 'Meeting kaisi rahi?' }],
  [/dinner/i, { Hindi: 'Dinner kaisa tha?', English: 'Family dinner kaisa tha? How was it?', Tamil: 'Dinner eppadi irundhuchu?' }],
];

function demoOpener(user, pair) {
  const facts = memory.list(user.id).reverse(); // newest first
  const mother = PAIRS[pair]?.mother || 'Hindi';
  for (const fact of facts) {
    for (const [re, lines] of DEMO_OPENERS) if (re.test(fact)) return lines[mother] || lines.Hindi;
  }
  return { Hindi: 'Kal bahut maza aaya!', English: 'Kal bahut maza aaya! I enjoyed our chat.', Tamil: 'Nethu romba jolly-aa irundhuchu!' }[mother];
}

const OPENER_SCHEMA = { type: 'object', properties: { opener: { type: 'string' } }, required: ['opener'] };

export async function nextDayMessage(user, pair) {
  const mother = PAIRS[pair]?.mother || 'Hindi';
  const ask = CALL_ASK[mother] || CALL_ASK.Hindi;
  const facts = memory.list(user.id);
  let opener = null;
  if (!demoMode() && facts.length) {
    try {
      const { json } = await generateJSON({
        system: `You are Kiki, ${user.name || 'a learner'}'s warm, playful friend who helps them practise ${user.target_lang} (mother tongue ${user.mother_tongue}).
It's the next day. Write ONE short, friendly line (under 12 words) that follows up on something you remember, e.g. "So, did your boss calm down?".
Mix about ${user.dial}% ${user.target_lang} with ${user.mother_tongue}, in Latin letters only. Don't ask to call; that's added after your line.
Things you remember (newest last): ${facts.map((f) => `"${f}"`).join('; ')}
Respond ONLY with JSON: {"opener": "..."}`,
        messages: [{ role: 'user', text: '(Write the follow-up line.)' }],
        schema: OPENER_SCHEMA,
        purpose: 'next-day opener',
        maxTokens: 80,
      });
      if (typeof json?.opener === 'string' && json.opener.trim()) opener = json.opener.trim().slice(0, 140);
    } catch {
      /* fall back to the scripted opener */
    }
  }
  if (!opener) opener = facts.length ? demoOpener(user, pair) : null;
  return opener ? `${opener} ${ask}` : ask;
}
