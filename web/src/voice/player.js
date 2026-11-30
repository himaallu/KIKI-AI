// Plays Kiki's voice notes with the browser's speechSynthesis (Sarvam audio comes in Phase 4).
// One shared queue; subscribers get { playingId, progress } updates for the bubble UI.

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
export const ttsSupported = Boolean(synth);

let voices = [];
const voiceListeners = new Set();
function loadVoices() {
  if (!synth) return;
  voices = synth.getVoices();
}
if (synth) {
  loadVoices();
  synth.addEventListener?.('voiceschanged', () => {
    loadVoices();
    voiceListeners.forEach((fn) => fn());
  });
}

// Subscribe to the voice list loading/changing (Chrome loads voices asynchronously).
export function onVoicesChanged(fn) {
  voiceListeners.add(fn);
  return () => voiceListeners.delete(fn);
}

// ---- Voice ranking ----
// Kiki is a young woman's voice. Names are what Chrome/Edge/Safari report on macOS,
// Windows, Android and ChromeOS.
const FEMALE =
  /female|veena|isha|lekha|neerja|heera|swara|kalpana|priya|aditi|raveena|ananya|samantha|karen|moira|tessa|fiona|victoria|allison|ava|susan|zoe|serena|kate|nicky|sonia|libby|jenny|aria|zira|hazel|catherine|natasha|google us english|google हिन्दी|google uk english female/i;
const MALE =
  /\bmale\b|rishi|ravi|hemant|prabhat|madhur|daniel|alex|fred|tom\b|aaron|arthur|oliver|gordon|\blee\b|guy|ryan|david|mark|george|james|thomas|google uk english male/i;
// macOS novelty and robotic "Eloquence" voices.
const NOVELTY =
  /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|kathy|grandma|grandpa|eddy|flo\b|reed|rocko|sandy|shelley/i;
const QUALITY = /natural|neural|enhanced|premium|online/i;

function langOf(v) {
  return v.lang.replace('_', '-').toLowerCase();
}

function scriptLang(text) {
  if (/[ऀ-ॿ]/.test(text)) return 'hi';
  if (/[஀-௿]/.test(text)) return 'ta';
  if (/[ಀ-೿]/.test(text)) return 'kn';
  return 'latin';
}

// Higher is better. Kiki's lines are romanised Hinglish, which a female Indian-English voice
// reads best; natural-sounding female English voices come next.
export function scoreVoice(v, script = 'latin') {
  const lang = langOf(v);
  let score = 0;
  if (NOVELTY.test(v.name)) score -= 300;
  if (MALE.test(v.name)) score -= 100;
  else if (FEMALE.test(v.name)) score += 50;
  if (QUALITY.test(v.name)) score += 25;
  if (/^google/i.test(v.name)) score += 20; // Chrome's online voices sound far more natural than old compact ones
  if (script === 'latin') {
    if (lang === 'en-in') score += 40;
    else if (lang.startsWith('en')) score += 15;
    else score -= 200;
  } else {
    score += lang.startsWith(script) ? 60 : lang === 'en-in' ? 10 : -200;
  }
  return score;
}

function ranked(script = 'latin', list = voices) {
  return [...list].sort((a, b) => scoreVoice(b, script) - scoreVoice(a, script));
}

export function pickVoice(text) {
  if (!voices.length) loadVoices();
  return ranked(scriptLang(text))[0] || null;
}

// ---- User's chosen voice (from the "Kiki's voice" picker) ----
const PREF_KEY = 'kiki_voice';
let preferredName = (() => {
  try {
    return localStorage.getItem(PREF_KEY) || null;
  } catch {
    return null;
  }
})();

export function getPreferredVoice() {
  return preferredName;
}

export function setPreferredVoice(name) {
  preferredName = name || null;
  lastGood = undefined;
  try {
    if (preferredName) localStorage.setItem(PREF_KEY, preferredName);
    else localStorage.removeItem(PREF_KEY);
  } catch {
    /* ignore */
  }
}

const langNames = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['en'], { type: 'language' }) : null;
function langLabel(code) {
  try {
    return langNames?.of(code.replace('_', '-')) || code;
  } catch {
    return code;
  }
}

// Voices worth offering in the picker: English + Indian languages, best first, no novelty voices.
export function listVoiceOptions(limit = 14) {
  if (!voices.length) loadVoices();
  return ranked('latin', voices.filter((v) => /^(en|hi|ta|kn)/.test(langOf(v)) && !NOVELTY.test(v.name)))
    .slice(0, limit)
    .map((v) => ({
      name: v.name,
      label: v.name.replace(/^(Microsoft|Google)\s+/, '').replace(/\s*-\s*.*$/, ''),
      detail: `${langLabel(v.lang)} · ${v.localService ? 'on this device' : 'online'}`,
      female: FEMALE.test(v.name) && !MALE.test(v.name),
    }));
}

export function autoVoiceName() {
  return pickVoice('Hi')?.name || null;
}

// Voices to try in order. The fallback deliberately switches between voices built into the
// OS (localService) and Chrome's online Google voices: they go through different engines,
// so if one is stuck the other usually still works. `null` = the browser's default voice.
// Name of the voice that last actually played (undefined = none yet, '' = browser default).
let lastGood;

export function voiceCandidates(text, forceName) {
  const script = scriptLang(text);
  const wanted = forceName || preferredName;
  const chosen = wanted && voices.find((v) => v.name === wanted);
  const remembered = lastGood === '' ? null : voices.find((v) => v.name === lastGood);
  const first = chosen || (lastGood !== undefined && remembered !== undefined ? remembered : pickVoice(text));
  const others = ranked(script).filter((v) => v !== first && scoreVoice(v, script) > -50);
  const other = first ? others.find((v) => v.localService !== first.localService) || others[0] : others[0];
  return [first, other, null].filter((v, i, arr) => v !== undefined && arr.indexOf(v) === i);
}

// ---- queue + subscription ----
let queue = [];
let current = null; // { id, text, utter, startedAt, estMs }
let progress = 0;
let timer = null;
const listeners = new Set();
const keepAlive = new Set(); // Chrome can garbage-collect utterances and drop onend

function recordTurnTiming(item) {
  const t = item.timing;
  if (!t || t.playing) return;
  t.playing = performance.now();
  const detail = {
    endDetectionMs: (t.detected || t.released) - t.released,
    transcriptionMs: t.transcribed - (t.detected || t.released),
    replyMs: t.reply - t.transcribed,
    audioStartupMs: t.playing - t.reply,
  };
  performance.measure('kiki-turn-to-playback', {start: t.released, end: t.playing, detail});
}

function playbackState() {
  return { playingId: current?.id ?? null, progress, source: current?.audio ? 'provider' : current ? 'browser' : null };
}

function emit() {
  const state = playbackState();
  listeners.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  fn(playbackState());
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

// Promises waiting for the queue to drain (see speak()).
let drainWaiters = [];
function settleIfIdle() {
  if (current || starting || queue.length) return;
  const waiters = drainWaiters;
  drainWaiters = [];
  waiters.forEach((resolve) => resolve());
}

function finish() {
  clearTimers();
  if (current) keepAlive.delete(current.utter);
  current = null;
  progress = 0;
  emit();
  playNext();
  settleIfIdle();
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
    recordTurnTiming(item);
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
  const retryState = current;
  setTimeout(() => {
    if (current === retryState) speakItem(item, attempt + 1, candidates);
  }, 400);
}

let starting = false;
let startTimer;
function playProviderAudio(item) {
  const audio = new Audio();
  current = { ...item, audio };
  const active = () => current?.audio === audio;
  function failed() {
    if (!active()) return;
    clearTimeout(watchdog);
    releaseAudio(audio);
    if (item.providerOnly) return fail(item, 'provider');
    if (synth) speakItem(item, 0, voiceCandidates(item.text));
    else fail(item, 'unavailable');
  }
  audio.onerror = failed;
  audio.onended = () => {
    if (active()) {
      releaseAudio(audio);
      finish();
    }
  };
  audio.ontimeupdate = () => {
    if (!active()) return;
    progress = Math.min(0.99, audio.currentTime / (Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration : estimateMs(item.text) / 1000));
    emit();
  };
  watchdog = setTimeout(failed, 22000);
  audio.onplaying = () => { if (active()) { clearTimeout(watchdog); recordTurnTiming(item); } };
  audio.src = item.audioUrl;
  emit();
  audio.play().catch(failed);
}

function releaseAudio(audio) {
  audio.onended = audio.onerror = audio.ontimeupdate = audio.onplaying = null;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}

function playNext() {
  if (current || starting || !queue.length) return;
  if (queue[0].audioUrl) return playProviderAudio(queue.shift());
  if (!synth) return fail(queue.shift(), 'unavailable');
  if (!voices.length) loadVoices();
  // Always clear Chrome's shared queue first (a stuck note elsewhere would block ours),
  // then wait a moment: Chrome ignores speak() straight after cancel().
  starting = true;
  synth.cancel();
  startTimer = setTimeout(() => {
    starting = false;
    if (current || !queue.length) return settleIfIdle();
    const item = queue.shift();
    speakItem(item, 0, voiceCandidates(item.text, item.voiceName));
  }, 250);
}

// Play one or more voice notes in order (replaces anything already playing).
export function play(items) {
  stop();
  queue = (Array.isArray(items) ? items : [items]).filter((i) => i?.text);
  playNext();
}

// Returns true if something had to be cancelled.
export function stop() {
  clearTimeout(startTimer);
  starting = false;
  queue = [];
  clearTimers();
  let busy = false;
  if (synth && (synth.speaking || synth.pending || current)) {
    busy = true;
    synth.cancel();
  }
  if (current) {
    if (current.audio) releaseAudio(current.audio);
    keepAlive.delete(current.utter);
    current = null;
    progress = 0;
    emit();
  }
  if (!starting) settleIfIdle();
  return busy;
}

// Play notes and resolve when they've finished (or failed, or were stopped).
// Used by the call screen to know when to open the mic.
export function speak(items) {
  return new Promise((resolve) => {
    play(items);
    drainWaiters.push(resolve);
    settleIfIdle();
  });
}

// Play a short sample with one specific voice (used by the voice picker).
export function preview(name, text = "Hi! I'm Kiki. Chalo, aaj thodi baat karte hain?") {
  play({ id: 'preview', text, voiceName: name });
}
