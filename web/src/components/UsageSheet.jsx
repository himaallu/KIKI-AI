// "Gemini usage": how many requests Kiki has sent to the AI today and in total.
// Google doesn't report remaining quota, so "left today" = LLM_DAILY_LIMIT − Kiki's count.
import { useEffect, useState } from 'react';
import { api } from '../api.js';

const PROVIDER_NAME = { gemini: 'Gemini', openai: 'OpenAI', anthropic: 'Claude' };
const fmt = (n) => Number(n || 0).toLocaleString();

export default function UsageSheet({ open, onClose }) {
  const [u, setU] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(false);
    api.usage().then(setU).catch(() => setError(true));
  }, [open]);

  if (!open) return null;
  const name = PROVIDER_NAME[u?.provider] || 'AI';
  const pct = u?.dailyLimit ? Math.min(100, Math.round((u.today.requests / u.dailyLimit) * 100)) : null;
  const resets = u?.resetsAt ? new Date(u.resetsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end bg-black/40" onClick={onClose} data-noautoplay="">
      <div className="rounded-t-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`${name} usage`}>
        <div className="flex items-center justify-between border-b border-black/5 px-4 py-3">
          <div className="text-base font-semibold text-wa-ink">{name} usage</div>
          <button type="button" onClick={onClose} className="rounded-full bg-wa-teal px-4 py-1.5 text-sm font-semibold text-white">
            Done
          </button>
        </div>

        <div className="px-4 py-4 text-sm text-wa-ink">
          {error && <p className="text-red-700">Couldn’t load usage. Is the server running?</p>}
          {u && !u.enabled && (
            <p className="text-wa-muted">
              No AI key is set, so Kiki runs the scripted demo and makes no AI requests. Add <code>GEMINI_API_KEY</code> to <code>.env</code> to
              use Gemini.
            </p>
          )}
          {u?.enabled && (
            <>
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-3xl font-semibold tabular-nums">{fmt(u.today.requests)}</div>
                  <div className="text-xs text-wa-muted">requests today</div>
                </div>
                <div className="text-right">
                  {u.remainingToday != null ? (
                    <>
                      <div className={`text-3xl font-semibold tabular-nums ${u.remainingToday <= 20 ? 'text-red-600' : 'text-wa-teal'}`}>
                        {fmt(u.remainingToday)}
                      </div>
                      <div className="text-xs text-wa-muted">left of {fmt(u.dailyLimit)}</div>
                    </>
                  ) : (
                    <div className="max-w-[180px] text-xs text-wa-muted">Set LLM_DAILY_LIMIT in .env to see how many are left</div>
                  )}
                </div>
              </div>
              {pct != null && (
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/10">
                  <div className={`h-full rounded-full ${pct >= 90 ? 'bg-red-500' : 'bg-wa-teal'}`} style={{ width: `${pct}%` }} />
                </div>
              )}

              {u.lastRateLimitedAt && (
                <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-800">
                  {name} said the quota was used up at {new Date(u.lastRateLimitedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
                </p>
              )}

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <dt className="text-wa-muted">Model</dt>
                <dd className="truncate text-right font-medium">{u.model}</dd>
                <dt className="text-wa-muted">Tokens today</dt>
                <dd className="text-right tabular-nums">
                  {fmt(u.today.inputTokens)} in · {fmt(u.today.outputTokens)} out
                </dd>
                <dt className="text-wa-muted">Failed today</dt>
                <dd className="text-right tabular-nums">
                  {fmt(u.today.failures)}
                  {u.today.rateLimited ? ` (${fmt(u.today.rateLimited)} quota)` : ''}
                </dd>
                <dt className="text-wa-muted">All-time requests</dt>
                <dd className="text-right tabular-nums">{fmt(u.allTime.requests)}</dd>
                {u.tts && (
                  <>
                    <dt className="text-wa-muted">Kiki’s voice today</dt>
                    <dd className="text-right tabular-nums">
                      {fmt(u.tts.today.requests)} ({u.tts.provider}
                      {u.tts.perMinuteBudget ? `, max ${u.tts.perMinuteBudget}/min` : ''})
                      {u.tts.paused && <span className="block text-red-700">Daily voice limit reached: browser voice until the reset</span>}
                    </dd>
                  </>
                )}
                <dt className="text-wa-muted">Daily count resets</dt>
                <dd className="text-right">{resets} (midnight Pacific)</dd>
              </dl>

              {u.recentDays?.length > 1 && (
                <div className="mt-4">
                  <div className="mb-1 text-xs text-wa-muted">Last days</div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {u.recentDays.map((d) => (
                      <span key={d.day} className="rounded bg-black/5 px-2 py-1 tabular-nums">
                        {d.day.slice(5)}: {fmt(d.requests)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <p className="mt-4 text-[11px] leading-snug text-wa-muted">
                Counts only Kiki’s requests from this app (onboarding help, call greetings and replies). Requests made with the same key
                elsewhere (e.g. Colab) aren’t included. Your real limits are in AI Studio → Rate limits.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
