// Plays Kiki's voice notes with the browser's speechSynthesis (Sarvam audio comes in Phase 4).
// One shared queue; subscribers get { playingId, progress } updates for the bubble UI.

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
export const ttsSupported = Boolean(synth);

let voices = [];
function loadVoices() {
  if (!synth) return;
  voices = synth.getVoices();
}
if (synth) {
  loadVoices();
  synth.addEventListener?.('voiceschanged', loadVoices);
}

const FEMALE = /female|veena|lekha|isha|neerja|heera|priya|kalpana|swara|aditi|raveena|samantha|zira|google/i;
const MALE = /\bmale\b|rishi|ravi|hemant|prabhat|madhur|daniel|alex|fred/i;

function scriptLang(text) {
  if (/[ऀ-ॿ]/.test(text)) return 'hi';
  if (/[஀-௿]/.test(text)) return 'ta';
  if (/[ಀ-೿]/.test(text)) return 'kn';
  return 'latin';
}

function best(list) {
  return list.find((v) => FEMALE.test(v.name) && !MALE.test(v.name)) || list.find((v) => !MALE.test(v.name)) || list[0];
}

function byLang(prefix) {
  return voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(prefix));
}

// Kiki's lines are romanised Hinglish/Tanglish, which an Indian-English voice reads best.
export function pickVoice(text) {
  if (!voices.length) loadVoices();
  const s = scriptLang(text);
  const native = { hi: 'hi', ta: 'ta', kn: 'kn' }[s];
  if (native && byLang(native).length) return best(byLang(native));
  return best(byLang('en-in')) || best(byLang('en-gb')) || best(byLang('en')) || voices[0] || null;
}

// ---- queue + subscription ----
let queue = [];
let current = null; // { id, text, utter, startedAt, estMs }
let progress = 0;
let timer = null;
const listeners = new Set();
const keepAlive = new Set(); // Chrome can garbage-collect utterances and drop onend

function emit() {
  const state = { playingId: current?.id ?? null, progress };
  listeners.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  fn({ playingId: current?.id ?? null, progress });
  return () => listeners.delete(fn);
}

export function estimateMs(text) {
  const words = String(text).trim().split(/\s+/).length;
  return Math.max(1500, words * 420);
}

// Failures (e.g. the browser refused to speak) go to separate listeners so the UI can say so.
const errorListeners = new Set();
export function onPlaybackError(fn) {
  errorListeners.add(fn);
  return () => errorListeners.delete(fn);
}

const log = (...args) => console.info('[kiki-voice]', ...args);
const START_TIMEOUT_MS = 3000;
let watchdog = null;

function finish() {
  clearInterval(timer);
  clearTimeout(watchdog);
  if (current) keepAlive.delete(current.utter);
  current = null;
  progress = 0;
  emit();
  playNext();
}

function fail(item, reason) {
  log(`could not play voice note ${item.id}: ${reason}`);
  queue = []; // don't plough on through the rest silently
  finish();
  errorListeners.forEach((fn) => fn({ id: item.id, reason }));
}

// Chrome (notably on macOS, after the mic has been used) can leave speechSynthesis
// "paused" or stuck, so new speech queues up silently. Wake it up before speaking.
function wake() {
  try {
    if (synth.paused) synth.resume();
    synth.resume();
  } catch {
    /* ignore */
  }
}

// attempt 0: best voice for the text · 1: browser default voice for en-IN · 2: browser default voice
function speakItem(item, attempt) {
  const utter = new SpeechSynthesisUtterance(item.text);
  const voice = attempt === 0 ? pickVoice(item.text) : null;
  if (voice) {
    utter.voice = voice;
    utter.lang = voice.lang;
  } else if (attempt === 1) {
    utter.lang = 'en-IN';
  }
  utter.rate = 1;
  utter.pitch = 1;
  current = { ...item, utter, startedAt: 0, estMs: estimateMs(item.text) };
  keepAlive.add(utter);
  const mine = () => current?.utter === utter;

  utter.onstart = () => {
    if (!mine()) return;
    clearTimeout(watchdog);
    current.startedAt = performance.now();
    // Timed progress as a fallback; boundary events refine it where supported.
    clearInterval(timer);
    timer = setInterval(() => {
      if (!current) return;
      progress = Math.max(progress, Math.min(0.97, (performance.now() - current.startedAt) / current.estMs));
      emit();
    }, 100);
    emit();
  };
  utter.onboundary = (e) => {
    if (mine() && e.charIndex != null) {
      progress = Math.max(progress, Math.min(0.99, e.charIndex / item.text.length));
    }
  };
  utter.onend = () => mine() && finish();
  utter.onerror = (e) => {
    if (!mine()) return;
    log(`speech error "${e.error}" (voice: ${voice?.name || 'default'}, attempt ${attempt + 1})`);
    if (e.error === 'not-allowed') return fail(item, 'blocked');
    if (e.error === 'interrupted' || e.error === 'canceled') return finish();
    retry(item, attempt, utter);
  };

  // If speech hasn't started after a few seconds, the engine is stuck: reset and retry.
  clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    if (!mine() || current.startedAt) return;
    log(`voice note didn't start (voice: ${voice?.name || 'default'}, attempt ${attempt + 1})`);
    retry(item, attempt, utter);
  }, START_TIMEOUT_MS);

  emit();
  wake();
  synth.speak(utter);
  wake();
}

function retry(item, attempt, utter) {
  clearTimeout(watchdog);
  keepAlive.delete(utter);
  current = { ...current, utter: null }; // ignore late events from the abandoned utterance
  if (attempt >= 2) return fail(item, 'stuck');
  synth.cancel();
  setTimeout(() => {
    wake();
    speakItem(item, attempt + 1);
  }, 250);
}

function playNext() {
  if (!synth || current || !queue.length) return;
  speakItem(queue.shift(), 0);
}

// Play one or more voice notes in order (replaces anything already playing).
export function play(items) {
  if (!synth) return;
  const wasBusy = stop();
  queue = (Array.isArray(items) ? items : [items]).filter((i) => i?.text);
  // Chrome sometimes ignores speak() straight after cancel(): give it a moment.
  if (wasBusy) setTimeout(playNext, 250);
  else playNext();
}

// Returns true if something had to be cancelled.
export function stop() {
  queue = [];
  clearTimeout(watchdog);
  let busy = false;
  if (synth && (synth.speaking || synth.pending || current)) {
    busy = true;
    synth.cancel();
  }
  if (current) {
    clearInterval(timer);
    keepAlive.delete(current.utter);
    current = null;
    progress = 0;
    emit();
  }
  return busy;
}
