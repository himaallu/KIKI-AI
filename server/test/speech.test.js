import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';

test('speech route streams, reuses fixed recordings and respects message ownership', async (t) => {
  process.env.DATA_DIR = await mkdtemp(path.join(tmpdir(), 'kiki-speech-test-'));
  process.env.ELEVENLABS_API_KEY = '';
  process.env.SARVAM_API_KEY = 'test-only';
  const { default: router } = await import('../routes/speech.js');
  const { config } = await import('../config.js');
  const { db, users, messages } = await import('../db.js');
  const { say } = await import('../services/onboarding.js');
  const app = express();
  app.use('/api/speech', router);
  app.use('/api/transcribe', (await import('../routes/transcribe.js')).default);
  const server = await new Promise((resolve, reject) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    instance.once('error', reject);
  });
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
    await rm(process.env.DATA_DIR, { recursive: true, force: true });
  });
  users.create('learner1');
  users.create('learner2');
  const message = messages.add({ userId: 'learner1', role: 'kiki', text: say.askGoal('hi-en') });
  const get = globalThis.fetch;
  const url = 'http://127.0.0.1:' + server.address().port + '/api/speech?';
  const query = 'userId=learner1&message=' + message.id;

  let providerCalls = 0;
  let finish;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    providerCalls++;
    const body = JSON.parse(options.body);
    assert.match(body.text, /क्यों/);
    assert.equal(body.language_code, 'hi-IN');
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(Uint8Array.of(1));
        finish = () => { controller.enqueue(Uint8Array.of(2)); controller.close(); };
      },
    }), { headers: { 'content-type': 'audio/mpeg' } });
  });

  assert.equal((await get(url + 'userId=learner2&message=' + message.id)).status, 404);
  assert.equal((await get(url + 'userId=learner1&prompt=unknown')).status, 404);
  assert.equal(providerCalls, 0);
  const response = await get(url + query, {headers: {Range: 'bytes=0-'}});
  assert.equal(response.status, 200);
  const reader = response.body.getReader();
  assert.deepEqual(Array.from((await reader.read()).value), [1]);
  const replay = get(url + query);
  finish();
  assert.deepEqual(Array.from((await reader.read()).value), [2]);
  assert.deepEqual(Array.from(new Uint8Array(await (await replay).arrayBuffer())), [1, 2]);
  assert.deepEqual(Array.from(new Uint8Array(await (await get(url + query)).arrayBuffer())), [1, 2]);
  const probe = await get(url + query, { headers: { Range: 'bytes=0-0' } });
  assert.equal(probe.status, 206);
  assert.equal(probe.headers.get('content-range'), 'bytes 0-0/2');
  assert.deepEqual(Array.from(new Uint8Array(await probe.arrayBuffer())), [1]);
  assert.equal(providerCalls, 1);

  globalThis.fetch.mock.mockImplementation(async () => new Response('quota', { status: 429 }));
  assert.equal((await get(url + 'userId=learner1&prompt=timeUp')).status, 502);
  config.elevenlabs.apiKey = 'test-elevenlabs';
  config.elevenlabs.voiceId = 'voice-test';
  config.elevenlabs.model = null;
  globalThis.fetch.mock.mockImplementation(async (url, options) => {
    assert.equal(url, 'https://api.elevenlabs.io/v1/text-to-speech/voice-test/stream?output_format=mp3_44100_128');
    assert.equal(options.headers['xi-api-key'], 'test-elevenlabs');
    assert.equal(options.headers['api-subscription-key'], undefined);
    const body = JSON.parse(options.body);
    assert.equal(body.model_id, 'eleven_v4');
    assert.equal(body.language_code, 'hi');
    assert.match(body.text, /क्यों/);
    return new Response(Uint8Array.of(3), { headers: { 'content-type': 'audio/mpeg' } });
  });
  const alternate = await get(url + query);
  assert.deepEqual(Array.from(new Uint8Array(await alternate.arrayBuffer())), [3]);
  const transcribe = () => get('http://127.0.0.1:' + server.address().port + '/api/transcribe/learner1', {
    method: 'POST', headers: { 'content-type': 'audio/webm' }, body: Uint8Array.of(1, 2),
  });
  globalThis.fetch.mock.mockImplementation(async (url, options) => {
    assert.equal(url, 'https://api.elevenlabs.io/v1/speech-to-text');
    assert.equal(options.body.get('model_id'), 'scribe_v2');
    assert.equal(options.body.get('file').size, 2);
    return Response.json({ text: 'For work' });
  });
  assert.deepEqual(await (await transcribe()).json(), { text: 'For work' });
  globalThis.fetch.mock.mockImplementation(async () => Response.json({ detail: { status: 'missing_permissions' } }, { status: 401 }));
  assert.equal((await transcribe()).status, 403);
  config.elevenlabs.apiKey = '';
  config.sarvam.enabled = false;
  assert.equal((await get(url + query)).status, 503);
});
