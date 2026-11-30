import assert from 'node:assert/strict';
import test from 'node:test';

test('hold recorder signals actual capture and keeps the final interim words on release', async () => {
  let engine;
  globalThis.window = { SpeechRecognition: class {
    constructor() { engine = this; }
    start() {}
    stop() { this.onend(); }
  } };
  const { createHoldRecognizer, STT_ERRORS } = await import('../src/voice/browserStt.js');
  let listening = false;
  const mic = createHoldRecognizer({ onListening: () => { listening = true; } });
  mic.start();
  assert.equal(listening, false);
  engine.onaudiostart();
  assert.equal(listening, true);
  engine.onresult({ results: [
    { isFinal: true, 0: { transcript: 'For' } },
    { isFinal: false, 0: { transcript: 'work' } },
  ] });
  assert.equal((await mic.stop()).text, 'For work');
  assert.notEqual(STT_ERRORS['service-not-allowed'], STT_ERRORS['not-allowed']);
});
