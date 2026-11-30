import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

test('Claude streams a complete reply once before final profile fields', async t => {
  process.env.DATA_DIR = await mkdtemp(path.join(tmpdir(), 'kiki-stream-'));
  process.env.LLM_PROVIDER = 'anthropic';
  process.env.ANTHROPIC_API_KEY = 'synthetic-key';
  const {generateJSON} = await import('../services/llm.js');
  const {db} = await import('../db.js');
  t.after(async () => { db.close(); await rm(process.env.DATA_DIR,{recursive:true,force:true}); });

  const text = 'कहिए “hello”, then say "thanks".';
  const encoded = JSON.stringify({reply:text, profession:'teacher'});
  const boundary = encoded.indexOf(',"profession"');
  let emitRest;
  const replies = [];
  t.mock.method(globalThis,'fetch',async (_url, options) => {
    const request = JSON.parse(options.body);
    assert.equal(request.tools[0].eager_input_streaming,true);
    const stream = new ReadableStream({
      start(controller) {
        const emit = event => {
          const bytes = new TextEncoder().encode('data: '+JSON.stringify(event)+'\r\n\r\n');
          for(let i=0;i<bytes.length;i+=7) controller.enqueue(bytes.slice(i,i+7));
        };
        const delta = partial_json => emit({type:'content_block_delta',delta:{type:'input_json_delta',partial_json}});
        emitRest = () => {
          delta(encoded.slice(boundary));
          emit({type:'message_stop'});
          controller.close();
        };
        delta(encoded.slice(0,15));
        delta(encoded.slice(15,boundary));
      },
    });
    return new Response(stream);
  });
  const out = await generateJSON({system:'test',messages:[{role:'user',text:'test'}],schema:{type:'object'},purpose:'test',onReply: value => { replies.push(value); emitRest(); }});
  assert.deepEqual(replies,[text]);
  assert.deepEqual(out.json,{reply:text,profession:'teacher'});
});
