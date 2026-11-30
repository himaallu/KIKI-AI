// LLM provider adapter: Gemini, OpenAI or Anthropic, chosen by LLM_PROVIDER.
// generateJSON() asks for a JSON object, parses it (one retry on bad JSON, as in the plan),
// and counts every request in llm_usage.
import { config } from '../config.js';
import { recordRequest, dailyLimitReached } from './usage.js';

const TIMEOUT_MS = 15000;

export class LlmError extends Error {
  constructor(message, { status, rateLimited = false } = {}) {
    super(message);
    this.status = status;
    this.rateLimited = rateLimited;
  }
}

// Read the forced tool call as it arrives. Only a complete, decoded reply string
// is eligible for local synthesis. Delivery still waits for the validated turn.
async function readToolStream(response, onReply) {
  let buffer = '', input = '', inputTokens = 0, outputTokens = 0, announced = false, stopped = false;
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    let newline;
    while ((newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line.startsWith('data:')) continue;
      const event = JSON.parse(line.slice(5));
      if (event.type === 'error') throw new LlmError('Claude stream failed');
      if (event.type === 'message_stop') stopped = true;
      inputTokens = event.message?.usage?.input_tokens ?? inputTokens;
      outputTokens = event.usage?.output_tokens ?? outputTokens;
      if (event.delta?.type !== 'input_json_delta') continue;
      input += event.delta.partial_json;
      if (!announced) {
        const match = input.match(/"reply"\s*:\s*("(?:[^"\\]|\\.)*")/u);
        if (match) {
          announced = true;
          onReply(JSON.parse(match[1]));
        }
      }
    }
  }
  if (!stopped) throw new LlmError('Incomplete Claude stream');
  return { text: input, inputTokens, outputTokens };
}

async function post(url, headers, body, onReply) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (res.ok && onReply) return await readToolStream(res, onReply);
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* non-JSON error page */
    }
    if (!res.ok) {
      const msg = data?.error?.message || text.slice(0, 300) || `HTTP ${res.status}`;
      throw new LlmError(msg, { status: res.status, rateLimited: res.status === 429 });
    }
    return data;
  } catch (e) {
    if (e instanceof LlmError) throw e;
    throw new LlmError(e.name === 'AbortError' ? 'timeout' : e.message);
  } finally {
    clearTimeout(timer);
  }
}

// Merge consecutive messages from the same speaker (some APIs require alternating turns).
function alternate(messages) {
  const out = [];
  for (const m of messages) {
    if (!m.text) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.text += '\n' + m.text;
    else out.push({ ...m });
  }
  if (!out.length || out[0].role !== 'user') out.unshift({ role: 'user', text: '(The call connected.)' });
  return out;
}

// ---- Providers. Each returns { text, inputTokens, outputTokens }. ----
const providers = {
  async gemini({ system, messages, schema, temperature, maxTokens }) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.llm.model)}:generateContent`;
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: alternate(messages).map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] })),
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
        responseMimeType: 'application/json',
        ...(schema ? { responseJsonSchema: schema } : {}),
        thinkingConfig: { thinkingLevel: 'MINIMAL' }, // lowest latency for a live call
      },
    };
    let data;
    try {
      data = await post(url, { 'x-goog-api-key': config.llm.apiKey }, body);
    } catch (e) {
      // Older/other models may not accept thinkingLevel: retry once without it.
      if (e.status === 400 && /thinking/i.test(e.message)) {
        delete body.generationConfig.thinkingConfig;
        countRequest({ ok: false });
        data = await post(url, { 'x-goog-api-key': config.llm.apiKey }, body);
      } else throw e;
    }
    const cand = data?.candidates?.[0];
    const text = (cand?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
    if (!text && cand?.finishReason) throw new LlmError(`no text (finishReason ${cand.finishReason})`);
    const u = data?.usageMetadata || {};
    return { text, inputTokens: u.promptTokenCount || 0, outputTokens: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0) };
  },

  async openai({ system, messages, temperature, maxTokens }) {
    const data = await post(
      'https://api.openai.com/v1/chat/completions',
      { Authorization: `Bearer ${config.llm.apiKey}` },
      {
        model: config.llm.model,
        temperature,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, ...alternate(messages).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }))],
      },
    );
    return {
      text: data?.choices?.[0]?.message?.content || '',
      inputTokens: data?.usage?.prompt_tokens || 0,
      outputTokens: data?.usage?.completion_tokens || 0,
    };
  },

  async anthropic({ system, messages, schema, temperature, maxTokens, onReply }) {
    const data = await post(
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': config.llm.apiKey, 'anthropic-version': '2023-06-01' },
      {
        model: config.llm.model,
        max_tokens: maxTokens,
        ...(onReply && {stream: true}),
        ...(config.llm.model.startsWith('claude-haiku-5-5') ? { thinking: { type: 'disabled' } } : { temperature }),
        system,
        ...(schema && {
          tools: [{ name: 'send_reply', ...(onReply && {eager_input_streaming: true}), description: 'Return the structured Kiki response.', input_schema: schema }],
          tool_choice: { type: 'tool', name: 'send_reply' },
        }),
        messages: alternate(messages).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })),
      },
      onReply,
    );
    if (onReply) return data;
    const reply = data?.content?.find(block => block.type === 'tool_use' && block.name === 'send_reply');
    return {
      text: reply ? JSON.stringify(reply.input) : (data?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(''),
      inputTokens: data?.usage?.input_tokens || 0,
      outputTokens: data?.usage?.output_tokens || 0,
    };
  },
};

function countRequest({ ok, rateLimited = false, inputTokens = 0, outputTokens = 0 }) {
  return recordRequest({ provider: config.llm.provider, model: config.llm.model, ok, rateLimited, inputTokens, outputTokens });
}

// Pull a JSON object out of a reply (tolerates ```json fences or text around it).
export function parseJsonLoose(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a !== -1 && b > a) {
      try {
        return JSON.parse(t.slice(a, b + 1));
      } catch {
        /* fall through */
      }
    }
  }
  return null;
}

/**
 * Ask the configured LLM for a JSON object.
 * @param {object} o
 * @param {string} o.system   system prompt
 * @param {{role:'user'|'kiki', text:string}[]} o.messages  conversation, oldest first
 * @param {object} [o.schema] JSON schema (used natively by Gemini)
 * @param {string} o.purpose  label for logs ("call reply", "greeting", "onboarding")
 * @returns {Promise<{ json: object|null, raw: string }>}
 */
export async function generateJSON({ system, messages, schema, purpose, onReply, maxTokens = 400, temperature = config.llm.temperature }) {
  if (!config.llm.enabled) throw new LlmError('LLM key not set');
  if (dailyLimitReached()) throw new LlmError('LLM_DAILY_LIMIT reached', { rateLimited: true });
  const call = providers[config.llm.provider];
  let raw = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    const t0 = Date.now();
    let out;
    try {
      out = await call({ system, messages, schema, temperature, maxTokens, onReply });
    } catch (e) {
      const today = countRequest({ ok: false, rateLimited: e.rateLimited });
      console.warn(`[llm] ${config.llm.provider} ${purpose} failed (${e.status || ''} ${e.message}) · ${today} requests today`);
      throw e;
    }
    const today = countRequest({ ok: true, inputTokens: out.inputTokens, outputTokens: out.outputTokens });
    const limit = config.llm.dailyLimit ? `/${config.llm.dailyLimit}` : '';
    console.log(`[llm] ${config.llm.provider} ${config.llm.model} · ${purpose} · ${Date.now() - t0} ms · ${out.inputTokens} in / ${out.outputTokens} out · ${today}${limit} requests today`);
    raw = out.text;
    const json = parseJsonLoose(raw);
    if (json && typeof json === 'object') return { json, raw };
    console.warn(`[llm] ${purpose}: reply wasn't valid JSON${attempt === 1 ? ', retrying once' : ''}`);
  }
  return { json: null, raw };
}
