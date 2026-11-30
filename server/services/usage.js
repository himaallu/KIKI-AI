// Counts every request Kiki sends to the LLM provider, per Pacific-time day (Google resets
// Gemini quotas at midnight Pacific). Google's API doesn't report how much quota is left,
// so "left today" is LLM_DAILY_LIMIT minus Kiki's own count.
import { db } from '../db.js';
import { config } from '../config.js';

const PT = 'America/Los_Angeles';

export function pacificDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: PT, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

// Next midnight in Pacific time, as an ISO timestamp (handles PST/PDT).
export function nextPacificMidnight(now = new Date()) {
  const [y, m, d] = pacificDay(now).split('-').map(Number);
  for (const utcHour of [7, 8]) {
    const candidate = new Date(Date.UTC(y, m - 1, d + 1, utcHour));
    const hour = new Intl.DateTimeFormat('en-US', { timeZone: PT, hour: 'numeric', hourCycle: 'h23' }).format(candidate);
    if (Number(hour) === 0) return candidate.toISOString();
  }
  return new Date(Date.UTC(y, m - 1, d + 1, 8)).toISOString();
}

const upsert = db.prepare(`
  INSERT INTO llm_usage (day, provider, model, requests, failures, rate_limited, input_tokens, output_tokens)
  VALUES (@day, @provider, @model, 1, @failure, @rateLimited, @inputTokens, @outputTokens)
  ON CONFLICT(day, provider, model) DO UPDATE SET
    requests = requests + 1,
    failures = failures + @failure,
    rate_limited = rate_limited + @rateLimited,
    input_tokens = input_tokens + @inputTokens,
    output_tokens = output_tokens + @outputTokens
`);

let lastRateLimitedAt = null;

export function recordRequest({ provider, model, ok, rateLimited = false, inputTokens = 0, outputTokens = 0 }) {
  if (rateLimited) lastRateLimitedAt = new Date().toISOString();
  upsert.run({
    day: pacificDay(),
    provider,
    model,
    failure: ok ? 0 : 1,
    rateLimited: rateLimited ? 1 : 0,
    inputTokens: inputTokens || 0,
    outputTokens: outputTokens || 0,
  });
  return todayCount(provider, model);
}

export function todayCount(provider, model) {
  return db.prepare('SELECT requests FROM llm_usage WHERE day = ? AND provider = ? AND model = ?').get(pacificDay(), provider, model)?.requests || 0;
}

export function usageSummary() {
  const { provider, model, enabled, dailyLimit } = config.llm;
  const empty = { requests: 0, failures: 0, rateLimited: 0, inputTokens: 0, outputTokens: 0 };
  const shape = (r) =>
    r ? { requests: r.requests, failures: r.failures, rateLimited: r.rate_limited, inputTokens: r.input_tokens, outputTokens: r.output_tokens } : empty;
  const today = enabled
    ? shape(db.prepare('SELECT * FROM llm_usage WHERE day = ? AND provider = ? AND model = ?').get(pacificDay(), provider, model))
    : empty;
  const allTime = enabled
    ? shape(
        db
          .prepare(
            'SELECT SUM(requests) requests, SUM(failures) failures, SUM(rate_limited) rate_limited, SUM(input_tokens) input_tokens, SUM(output_tokens) output_tokens FROM llm_usage WHERE provider = ?',
          )
          .get(provider),
      )
    : empty;
  const recentDays = enabled
    ? db
        .prepare('SELECT day, SUM(requests) requests FROM llm_usage WHERE provider = ? GROUP BY day ORDER BY day DESC LIMIT 7')
        .all(provider)
    : [];
  // Kiki's voice (TTS) requests, counted separately.
  const ttsProvider = config.tts.provider;
  const ttsModel = ttsProvider === 'sarvam' ? 'bulbul:v4-flash' : ttsProvider === 'gemini' ? config.tts.geminiModel : null;
  const ttsToday = ttsModel
    ? shape(db.prepare('SELECT * FROM llm_usage WHERE day = ? AND provider = ? AND model = ?').get(pacificDay(), ttsProvider, ttsModel))
    : empty;
  return {
    tts: ttsModel ? { provider: ttsProvider, model: ttsModel, today: ttsToday, perMinuteBudget: ttsProvider === 'gemini' ? config.tts.geminiRpm : null, paused: ttsToday.rateLimited > 0 } : null,
    enabled,
    provider: enabled ? provider : null,
    model: enabled ? model : null,
    dailyLimit,
    today,
    remainingToday: dailyLimit ? Math.max(0, dailyLimit - today.requests) : null,
    limitReached: dailyLimitReached(),
    allTime: { ...allTime, requests: allTime.requests || 0, inputTokens: allTime.inputTokens || 0, outputTokens: allTime.outputTokens || 0 },
    recentDays,
    resetsAt: nextPacificMidnight(),
    lastRateLimitedAt,
  };
}

// True when Kiki's own count today has reached LLM_DAILY_LIMIT: she then runs the demo script
// until the daily reset instead of using up the key (important on a public live link).
export function dailyLimitReached() {
  const { enabled, provider, model, dailyLimit } = config.llm;
  return Boolean(enabled && dailyLimit && todayCount(provider, model) >= dailyLimit);
}

// ---- Voice (TTS) usage: Sarvam bills by characters, so count them per day ----
db.exec(`CREATE TABLE IF NOT EXISTS tts_usage (
  day        TEXT,
  provider   TEXT,
  model      TEXT,
  requests   INTEGER DEFAULT 0,
  chars      INTEGER DEFAULT 0,
  failures   INTEGER DEFAULT 0,
  cache_hits INTEGER DEFAULT 0,
  PRIMARY KEY (day, provider, model)
)`);
const ttsUpsert = db.prepare(`
  INSERT INTO tts_usage (day, provider, model, requests, chars, failures, cache_hits)
  VALUES (@day, @provider, @model, @requests, @chars, @failures, @cacheHits)
  ON CONFLICT (day, provider, model) DO UPDATE SET
    requests = requests + @requests, chars = chars + @chars,
    failures = failures + @failures, cache_hits = cache_hits + @cacheHits
`);

export function recordTts({ provider, model, ok = true, chars = 0, cacheHit = false }) {
  ttsUpsert.run({
    day: pacificDay(),
    provider,
    model: model || '',
    requests: cacheHit ? 0 : 1,
    chars: cacheHit || !ok ? 0 : chars,
    failures: ok ? 0 : 1,
    cacheHits: cacheHit ? 1 : 0,
  });
}
