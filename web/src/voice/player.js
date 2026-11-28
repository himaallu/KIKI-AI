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

function finish() {
  clearInterval(timer);
  if (current) keepAlive.delete(current.utter);
  current = null;
  progress = 0;
  emit();
  playNext();
}

function playNext() {
  if (!synth || current || !queue.length) return;
  const item = queue.shift();
  const utter = new SpeechSynthesisUtterance(item.text);
  const voice = pickVoice(item.text);
  if (voice) {
    utter.voice = voice;
    utter.lang = voice.lang;
  } else {
    utter.lang = 'en-IN';
  }
  utter.rate = 1;
  utter.pitch = 1.1;
  current = { ...item, utter, startedAt: 0, estMs: estimateMs(item.text) };
  keepAlive.add(utter);

  utter.onstart = () => {
    if (!current || current.utter !== utter) return;
    current.startedAt = performance.now();
    // Timed progress as a fallback; boundary events refine it where supported.
    timer = setInterval(() => {
      if (!current) return;
      progress = Math.max(progress, Math.min(0.97, (performance.now() - current.startedAt) / current.estMs));
      emit();
    }, 100);
    emit();
  };
  utter.onboundary = (e) => {
    if (current?.utter === utter && e.charIndex != null) {
      progress = Math.max(progress, Math.min(0.99, e.charIndex / item.text.length));
    }
  };
  utter.onend = () => current?.utter === utter && finish();
  utter.onerror = () => current?.utter === utter && finish();
  emit();
  synth.speak(utter);
}

// Play one or more voice notes in order (replaces anything already playing).
export function play(items) {
  if (!synth) return;
  stop();
  queue = (Array.isArray(items) ? items : [items]).filter((i) => i?.text);
  // Chrome sometimes ignores speak() straight after cancel(): give it a tick.
  setTimeout(playNext, 60);
}

export function stop() {
  queue = [];
  if (synth) synth.cancel();
  if (current) {
    clearInterval(timer);
    keepAlive.delete(current.utter);
    current = null;
    progress = 0;
    emit();
  }
}
