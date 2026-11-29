// Kiki's replies on a call: the LLM when a key is set, otherwise the demo script.
import { config } from '../config.js';
import { messages, memory, words } from '../db.js';
import { generateJSON } from './llm.js';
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
    recasts: (Array.isArray(json?.recasts) ? json.recasts : [])
      .filter((r) => r && typeof r.natural_version === 'string' && r.natural_version.trim())
      .map((r) => ({ user_said: String(r.user_said || '').slice(0, 300), natural_version: r.natural_version.trim().slice(0, 300) }))
      .slice(0, 3),
    target_words_user_used_correctly: strings(json?.target_words_user_used_correctly).map((w) => w.toLowerCase()),
    target_words_kiki_introduced: strings(json?.target_words_kiki_introduced).map((w) => w.toLowerCase()),
    new_memory_facts: strings(json?.new_memory_facts, 3),
    user_struggling: Boolean(json?.user_struggling),
    call_should_end: Boolean(json?.call_should_end),
  };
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
    llmError: kind,
  };
}

async function askLlm({ user, callId, dial, purpose, extraUserLine }) {
  const facts = memory.list(user.id);
  const system = buildKikiPrompt({ user, dial, memoryFacts: facts, knownWords: words.known(user.id) });
  const history = messages.listCall(callId, 12).map((m) => ({ role: m.role === 'user' ? 'user' : 'kiki', text: m.text }));
  if (extraUserLine) history.push({ role: 'user', text: extraUserLine(facts) });
  try {
    const { json, raw } = await generateJSON({ system, messages: history, schema: KIKI_SCHEMA, purpose, maxTokens: 400 });
    const out = normalise(json, raw);
    if (!out.reply) return fallback(user, 'error');
    memory.add(user.id, out.new_memory_facts);
    return out;
  } catch (e) {
    return fallback(user, e.rateLimited ? 'quota' : 'error');
  }
}

export const demoMode = () => !config.llm.enabled;

// Kiki's first line when the call connects.
export async function greeting({ user, pair, callId, dial }) {
  if (demoMode()) return { ...demoLine(pair, 0), demo: true };
  const out = await askLlm({ user, callId, dial, purpose: 'greeting', extraUserLine: (facts) => greetingInstruction(user, facts) });
  // If the LLM is unavailable at the start, open with the scripted greeting instead of an apology.
  if (out.llmError === 'error') return { ...demoLine(pair, 0), llmError: 'error' };
  return out;
}

// Kiki's answer to what the person just said (already saved as the latest call message).
export async function reply({ user, pair, callId, dial, kikiTurnsSoFar }) {
  if (demoMode()) {
    const line = demoLine(pair, kikiTurnsSoFar);
    return { ...line, call_should_end: line.isLast, demo: true };
  }
  return askLlm({ user, callId, dial, purpose: 'call reply' });
}

export const pairLabel = (pair) => PAIRS[pair]?.label;

// Onboarding help: only called when keyword detection couldn't find the pair or the goal.
// Returns { pair|null, goal|null, name|null } or null if the LLM is off/unavailable.
export async function extractOnboarding(text) {
  if (demoMode()) return null;
  try {
    const { json } = await generateJSON({
      system: ONBOARDING_PROMPT,
      messages: [{ role: 'user', text: String(text).slice(0, 600) }],
      schema: ONBOARDING_SCHEMA,
      purpose: 'onboarding',
      maxTokens: 120,
      temperature: 0,
    });
    if (!json) return null;
    const pair = PAIRS[json.pair] ? json.pair : null;
    const goal = typeof json.goal === 'string' && json.goal.trim() ? json.goal.trim().slice(0, 60) : null;
    const name = typeof json.name === 'string' && /^[\p{L}' -]{2,30}$/u.test(json.name.trim()) ? json.name.trim() : null;
    return { pair, goal, name };
  } catch {
    return null;
  }
}
