import test from 'node:test';
import assert from 'node:assert/strict';

test('provider playback waits for audio end, cancels cleanly and falls back on failure', async () => {
  let audio;
  let browserUtterance;
  globalThis.Audio = class {
    constructor() { audio = this; }
    play() { return Promise.resolve(); }
    pause() {}
    load() {}
    removeAttribute() {}
  };
  globalThis.SpeechSynthesisUtterance = class {};
  globalThis.window = { speechSynthesis: {
    getVoices: () => [], cancel() {}, speak(utterance) { browserUtterance = utterance; },
  } };
  const player = await import('../src/voice/player.js');
  const item = { id: 1, text: 'Hello', audioUrl: '/api/speech?message=1' };
  let done = false;
  const played = player.speak(item).then(() => { done = true; });
  await Promise.resolve();
  assert.equal(done, false);
  audio.onended();
  await played;
  assert.equal(done, true);
  const stopped = player.speak(item);
  const staleError = audio.onerror;
  player.stop();
  await stopped;
  staleError();
  assert.equal(browserUtterance, undefined);
  const fallback = player.speak(item);
  audio.onerror();
  assert.ok(browserUtterance);
  browserUtterance.onend();
  await fallback;
});
