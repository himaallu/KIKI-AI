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
  v = String(v).replace(/\s+#.*$/, '').trim();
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

const DEFAULT_MODELS = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.0-flash',
  anthropic: 'claude-haiku-5-5',
};

// Use LLM_PROVIDER if given; otherwise fall back to whichever provider has a key.
const requestedProvider = read('LLM_PROVIDER').toLowerCase();
const provider = LLM_KEYS[requestedProvider] !== undefined
  ? requestedProvider
  : Object.keys(LLM_KEYS).find((p) => LLM_KEYS[p]) || '';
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
    model: read('LLM_MODEL') || (provider ? DEFAULT_MODELS[provider] : null),
    apiKey: llmEnabled ? LLM_KEYS[provider] : null,
    temperature: num('LLM_TEMPERATURE', 0.4),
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

// Public, key-free summary used by GET /api/status.
export function featureStatus() {
  return {
    llm: config.llm.enabled ? config.llm.provider : 'not_set',
    llmModel: config.llm.enabled ? config.llm.model : null,
    stt: config.sarvam.enabled ? 'sarvam' : 'browser',
    tts: config.sarvam.enabled ? 'sarvam' : 'browser',
    demoMode: !config.llm.enabled,
    behaviour: { ...config.behaviour },
  };
}
