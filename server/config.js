// Reads environment variables and works out which features are switched on.
// Every key is optional: a missing key means "use the free fallback", never a crash.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Local (non-Docker) runs: pick up ../.env if it exists. Docker passes env vars directly.
dotenv.config({ path: path.resolve(__dirname, '../.env') });

// Treat blanks and the untouched placeholders from .env.example as "not set".
function read(name) {
  let v = process.env[name];
  if (v == null) return '';
  // Drop inline comments, including a whole value that is just a comment ("LLM_MODEL=  # …"
  // reaches the app as "# …" through Docker Compose).
  v = String(v).replace(/(^|\s+)#.*$/, '').trim();
  if (!v || /^your_.*_here$/i.test(v)) return '';
  return v;
}

function num(name, fallback) {
  const n = Number(read(name));
  return Number.isFinite(n) && read(name) !== '' ? n : fallback;
}

const LLM_KEYS = {
  openai: read('OPENAI_API_KEY'),
  gemini: read('GEMINI_API_KEY'),
  anthropic: read('ANTHROPIC_API_KEY'),
};

// Fast, low-cost chat models. Checked against each provider's model list (Nov 2026):
// gemini-2.0-flash is shut down; gemini-3.5-flash-lite is Google's fast, stable lite model.
const DEFAULT_MODELS = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-3.5-flash-lite',
  anthropic: 'claude-haiku-5-5',
};

// A model name that clearly belongs to another provider (e.g. the template's gpt-4o-mini
// left in place with LLM_PROVIDER=gemini) is ignored in favour of the provider's default.
const MODEL_PREFIX = { openai: /^(gpt|o\d|chatgpt)/i, gemini: /^gemini/i, anthropic: /^claude/i };
function modelFor(provider) {
  const m = read('LLM_MODEL');
  if (!provider) return null;
  if (!m) return DEFAULT_MODELS[provider];
  const belongsElsewhere = Object.entries(MODEL_PREFIX).some(([p, re]) => p !== provider && re.test(m));
  if (belongsElsewhere) {
    console.warn(`LLM_MODEL=${m} is not a ${provider} model; using ${DEFAULT_MODELS[provider]} instead.`);
    return DEFAULT_MODELS[provider];
  }
  return m;
}

// Use LLM_PROVIDER if it has a key; otherwise fall back to whichever provider has a key
// (e.g. the template's LLM_PROVIDER=openai left in place with only GEMINI_API_KEY filled in).
const requestedProvider = read('LLM_PROVIDER').toLowerCase();
const firstWithKey = Object.keys(LLM_KEYS).find((p) => LLM_KEYS[p]) || '';
let provider = LLM_KEYS[requestedProvider] !== undefined ? requestedProvider : firstWithKey;
if (provider && !LLM_KEYS[provider] && firstWithKey) {
  console.warn(`LLM_PROVIDER=${provider} has no key; using ${firstWithKey}, which does.`);
  provider = firstWithKey;
}
const llmEnabled = Boolean(provider && LLM_KEYS[provider]);

const sarvamKey = read('SARVAM_API_KEY');

export const config = {
  port: num('PORT', 3000),
  dataDir: read('DATA_DIR') || path.resolve(__dirname, '../data'),
  webDist: path.resolve(__dirname, '../web/dist'),

  llm: {
    enabled: llmEnabled,
    provider: llmEnabled ? provider : null,
    requestedProvider: requestedProvider || null,
    model: modelFor(provider),
    apiKey: llmEnabled ? LLM_KEYS[provider] : null,
    temperature: num('LLM_TEMPERATURE', 0.4),
    // Your provider's requests-per-day limit (see AI Studio → Rate limits for Gemini).
    // Only used to show "requests left today"; blank = unknown.
    dailyLimit: num('LLM_DAILY_LIMIT', null),
  },

  elevenlabs: {
    apiKey: read('ELEVENLABS_API_KEY'),
    voiceId: read('ELEVENLABS_VOICE_ID') || 'JBFqnCBsd6RMkjVDRZzb',
    model: read('ELEVENLABS_MODEL') || null,
  },
  sarvam: {
    enabled: Boolean(sarvamKey),
    apiKey: sarvamKey || null,
    ttsSpeaker: read('SARVAM_TTS_SPEAKER') || null,
  },

  behaviour: {
    silenceEndMs: num('SILENCE_END_MS', 1500),
    sttMinConfidence: num('STT_MIN_CONFIDENCE', 0.6),
    maxCallSeconds: num('MAX_CALL_SECONDS', 600),
  },
};

export function speechProvider() {
  if (config.elevenlabs.apiKey) return 'elevenlabs';
  return config.sarvam.enabled ? 'sarvam' : 'browser';
}

// Public, key-free summary used by GET /api/status.
export function featureStatus() {
  return {
    llm: config.llm.enabled ? config.llm.provider : 'not_set',
    llmModel: config.llm.enabled ? config.llm.model : null,
    stt: 'browser',
    tts: speechProvider(),
    localHindiVoices: Boolean(process.env.KIKI_LOCAL_TTS_URL),
    hindiDemoAudio: process.env.KIKI_HINDI_DEMO_AUDIO === '1',
    sarvamKeySet: config.sarvam.enabled,
    demoMode: !config.llm.enabled,
    behaviour: { ...config.behaviour },
  };
}
