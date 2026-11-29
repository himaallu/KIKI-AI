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
// Voices to try in order. The fallback deliberately switches between voices built into the
// OS (localService) and Chrome's online Google voices: they go through different engines,
// so if one is stuck the other usually still works. `null` = the browser's default voice.
// Name of the voice that last actually played (undefined = none yet, '' = browser default).
let lastGood;

export function voiceCandidates(text) {
  const remembered = lastGood === '' ? null : voices.find((v) => v.name === lastGood);
  const first = lastGood !== undefined && remembered !== undefined ? remembered : pickVoice(text);
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en') && v !== first);
  const other = first
    ? best(english.filter((v) => v.localService !== first.localService)) || best(english)
    : best(english);
  return [first, other, null].filter((v, i, arr) => v !== undefined && arr.indexOf(v) === i);
}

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
const START_TIMEOUT_MS = 2500;
let watchdog = null;
let poll = null;
let endGuard = null;

function clearTimers() {
  clearInterval(timer);
  clearInterval(poll);
  clearTimeout(watchdog);
  clearTimeout(endGuard);
}

function finish() {
  clearTimers();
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

const describe = (v) => (v ? `${v.name} (${v.lang}, ${v.localService ? 'on-device' : 'online'})` : 'browser default');
const engineState = () => `speaking=${synth.speaking} pending=${synth.pending} paused=${synth.paused}`;

function speakItem(item, attempt, candidates) {
  const voice = candidates[attempt] ?? null;
  const utter = new SpeechSynthesisUtterance(item.text);
  if (voice) {
    utter.voice = voice;
    utter.lang = voice.lang;
  }
  utter.rate = 1;
  utter.pitch = 1;
  current = { ...item, utter, startedAt: 0, estMs: estimateMs(item.text) };
  keepAlive.add(utter);
  const mine = () => current?.utter === utter;

  // "Started" = Chrome fired onstart/onboundary, or its `speaking` flag is on
  // (Chrome on macOS doesn't always fire onstart even while audio plays).
  const markStarted = (how) => {
    if (!mine() || current.startedAt) return;
    current.startedAt = performance.now();
    current.startedBy = how;
    lastGood = voice ? voice.name : ''; // remember what works on this device
    clearTimeout(watchdog);
    clearInterval(poll);
    clearInterval(timer);
    timer = setInterval(() => {
      if (!current) return;
      progress = Math.max(progress, Math.min(0.97, (performance.now() - current.startedAt) / current.estMs));
      emit();
    }, 100);
    // If onend never arrives, don't block the next note forever.
    endGuard = setTimeout(() => {
      if (mine()) {
        log(`no end event for note ${item.id} (${engineState()}); moving on`);
        finish();
      }
    }, current.estMs * 2 + 5000);
    emit();
  };

  utter.onstart = () => markStarted('event');
  utter.onboundary = (e) => {
    markStarted('event');
    if (mine() && e.charIndex != null) {
      progress = Math.max(progress, Math.min(0.99, e.charIndex / item.text.length));
    }
  };
  utter.onend = () => {
    if (!mine()) return;
    log(`note ${item.id} finished (${describe(voice)}, start detected by ${current.startedBy || 'nothing'})`);
    finish();
  };
  utter.onerror = (e) => {
    if (!mine()) return;
    log(`speech error "${e.error}" with ${describe(voice)}`);
    if (e.error === 'not-allowed') return fail(item, 'blocked');
    if (e.error === 'interrupted' || e.error === 'canceled') return finish();
    retry(item, attempt, candidates, utter);
  };

  clearInterval(poll);
  // Chrome's speech queue is shared by the whole browser, so `speaking` can already be true
  // because of a stuck note from another tab or an earlier visit. Only trust the flag if it
  // was off just before we spoke.
  const busyBefore = synth.speaking || synth.pending;
  current.busyBefore = busyBefore;
  if (busyBefore) log(`engine still busy before note ${item.id} (${engineState()}); if Kiki stays silent, quit Chrome fully (Cmd+Q) and reopen it`);
  else poll = setInterval(() => synth.speaking && !synth.paused && markStarted('speaking-flag'), 100);
  clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    if (!mine() || current.startedAt) return;
    log(`note ${item.id} didn't start with ${describe(voice)} (${engineState()})`);
    retry(item, attempt, candidates, utter);
  }, START_TIMEOUT_MS);

  if (attempt === 0) log(`note ${item.id}: ${voices.length} voices available; trying ${candidates.map(describe).join(' → ')}`);
  emit();
  if (synth.paused) synth.resume();
  synth.speak(utter);
}

function retry(item, attempt, candidates, utter) {
  clearTimers();
  keepAlive.delete(utter);
  const engineStuck = current?.busyBefore;
  current = { ...current, utter: null }; // ignore late events from the abandoned utterance
  if (attempt + 1 >= candidates.length) return fail(item, engineStuck ? 'engine_stuck' : 'stuck');
  synth.cancel();
  setTimeout(() => speakItem(item, attempt + 1, candidates), 400);
}

let starting = false;
function playNext() {
  if (!synth || current || starting || !queue.length) return;
  if (!voices.length) loadVoices();
  // Always clear Chrome's shared queue first (a stuck note elsewhere would block ours),
  // then wait a moment: Chrome ignores speak() straight after cancel().
  starting = true;
  synth.cancel();
  setTimeout(() => {
    starting = false;
    if (current || !queue.length) return;
    const item = queue.shift();
    speakItem(item, 0, voiceCandidates(item.text));
  }, 250);
}

// Play one or more voice notes in order (replaces anything already playing).
export function play(items) {
  if (!synth) return;
  stop();
  queue = (Array.isArray(items) ? items : [items]).filter((i) => i?.text);
  playNext();
}

// Returns true if something had to be cancelled.
export function stop() {
  queue = [];
  clearTimers();
  let busy = false;
  if (synth && (synth.speaking || synth.pending || current)) {
    busy = true;
    synth.cancel();
  }
  if (current) {
    keepAlive.delete(current.utter);
    current = null;
    progress = 0;
    emit();
  }
  return busy;
}
