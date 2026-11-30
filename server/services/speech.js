import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { speechParts } from './spokenText.js';
import { chosenVoice, hindiVoices, localVoice } from './voices.js';
import { config, speechProvider } from '../config.js';
import { PAIRS, langCode } from './languages.js';
import { GREETING, say } from './onboarding.js';
import { callPrompts } from './callPrompts.js';

const fixed = new Map();
function register(display, text, locale) {
  fixed.set(display, { text, locale, fixed: true });
}
register(GREETING, GREETING, 'en-IN');
for (const [pair, langs] of Object.entries(PAIRS)) {
  const display = say.askGoal(pair);
  const spoken = {
    Hindi: `${langs.target}, वाह! और क्यों सीखनी है? Job, travel, या दोस्तों के लिए?`,
    Tamil: `${langs.target}, super! ஏன் ${langs.target} கத்துக்கணும்? வேலை, travel, இல்ல friends-க்கு?`,
    English: 'Hindi, how lovely! क्यों? Why do you want to learn it? Work, travel, or family?',
  };
  register(display, spoken[langs.mother], langCode(langs.mother));

}

for (const explanation_language of ['Hindi','English']) {
  const prompts = callPrompts({explanation_language});
  for (const text of [prompts.timeUp, prompts.takeYourTime, prompts.easyQuestion, ...prompts.fillers]) register(text, text, langCode(explanation_language));
}

export function speechInput(display, spoken, mother) {
  return fixed.get(display) || { text: spoken || display, locale: langCode(mother) || 'en-IN' };
}

const pending = new Map();
const recent = new Map();
let cachedBytes = 0;
const cacheLimit = 16 * 1024 * 1024;

function speechRequest(input) {
  if (localVoice() && Object.hasOwn(hindiVoices, input.voice)) {
    return {
      url: localVoice() + '/v1/audio/speech',
      headers: {},
      body: { model: 'kokoro', stream: true, voice: input.voice, input: input.text, response_format: 'mp3', lang_code: /[ऀ-ॿ]/u.test(input.text) ? 'h' : 'a' },
    };
  }
  if (speechProvider() === 'elevenlabs') {
    const { apiKey, model, voiceId } = config.elevenlabs;
    const hindi = /[\u0900-\u097f]/u.test(input.text) && (input.locale === 'hi-IN' || input.locale === 'en-IN');
    const modelId = model || (hindi ? 'eleven_v4' : 'eleven_v3');
    return {
      url: `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=mp3_44100_128`,
      headers: { 'xi-api-key': apiKey },
      body: { text: input.text, model_id: modelId, ...(hindi && input.locale === 'hi-IN' && modelId === 'eleven_v4' ? { language_code: 'hi' } : {}) },
    };
  }
  return {
    url: 'https://api.sarvam.ai/text-to-speech/stream',
    headers: { 'api-subscription-key': config.sarvam.apiKey },
    body: {
      text: input.text, language_code: input.locale, model: 'bulbul:v3',
      speaker: config.sarvam.ttsSpeaker || 'priya', output_audio_codec: 'mp3',
    },
  };
}

export async function synthesize(input, onChunk) {
  const { url, headers, body } = speechRequest(input);
  const key = createHash('sha256').update(JSON.stringify([url, body])).digest('hex');
  const directory = path.join(config.dataDir, 'fixed-speech');
  const filename = path.join(directory, key + '.mp3');
  if (input.fixed) {
    try { return await readFile(filename); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  if (recent.has(key)) return recent.get(key);
  const existing = pending.get(key);
  if (existing) {
    if (onChunk) {
      for (const chunk of existing.chunks) onChunk(chunk);
      existing.listeners.add(onChunk);
    }
    return existing.result;
  }
  const chunks = [];
  const listeners = new Set(onChunk ? [onChunk] : []);
  async function generate() {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(input.voice && input.voice !== 'provider' ? 45000 : 20000),
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) {
      await response.body?.cancel();
      throw new Error('Speech synthesis unavailable');
    }
    let size = 0;
    for await (const chunk of response.body) {
      if (!chunk.length) continue;
      size += chunk.length;
      if (size > 4 * 1024 * 1024) throw new Error('Audio exceeds size limit');
      chunks.push(chunk);
      for (const notify of listeners) notify(chunk);
    }
    if (!size) throw new Error('Empty speech response');
    const audio = Buffer.concat(chunks);
    if (input.fixed) {
      await mkdir(directory, { recursive: true });
      const tmp = filename + '.' + randomUUID();
      await writeFile(tmp, audio);
      await rename(tmp, filename);
    } else {
      recent.set(key, audio);
      cachedBytes += size;
      while (cachedBytes > cacheLimit) {
        const oldest = recent.keys().next().value;
        cachedBytes -= recent.get(oldest).length;
        recent.delete(oldest);
      }
    }
    return audio;
  }
  const result = generate();
  pending.set(key, {result, chunks, listeners});
  try { return await result; }
  finally { pending.delete(key); }
}

export async function prepareFixedSpeech() {
  if (speechProvider() === 'browser') throw new Error('Configure a speech provider to prepare fixed speech');
  for (const input of fixed.values()) await synthesize(input);
}

export function prepareSpokenReply(user) {
  const voice = chosenVoice(user);
  if (!Object.hasOwn(hindiVoices, voice)) return undefined;
  return text => {
    if (typeof text !== 'string' || !text.trim() || text.length > 500) return;
    const first = speechParts(text)[0];
    if (first) synthesize({ ...speechInput(first, null, user.explanation_language || 'English'), voice }).catch(() => {});
  };
}
