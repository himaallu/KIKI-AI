// Settings (plan §10.5): language pair, daily call time (stored only), Kiki's voice, reset demo.
import { useState } from 'react';
import { api } from '../api.js';

const PAIRS = [
  { value: 'hi-en', label: 'Hindi → English' },
  { value: 'ta-hi', label: 'Tamil → Hindi' },
  { value: 'hi-kn', label: 'Hindi → Kannada' },
  { value: 'en-hi', label: 'English → Hindi' },
];

function Row({ title, hint, children }) {
  return (
    <section className="bg-white px-4 py-3.5">
      <div className="text-[15px] font-medium text-wa-ink">{title}</div>
      {hint && <div className="mb-2 text-xs text-wa-muted">{hint}</div>}
      {children}
    </section>
  );
}

export default function SettingsScreen({ user, onClose, onUserChange, onOpenVoice, onReset }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [time, setTime] = useState(user.call_time || '');

  const save = async (body) => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.settings(user.id, body);
      onUserChange(res.user);
    } catch {
      setError('Couldn’t save. Is the server running?');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-[#F0F2F5]">
      <header className="flex items-center gap-3 bg-wa-header px-2 py-3 text-white shadow">
        <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-white/10" aria-label="Back to chat">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
            <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2Z" />
          </svg>
        </button>
        <div className="text-base font-semibold">Settings</div>
      </header>

      <div className="flex-1 space-y-2 overflow-y-auto py-2 pb-safe">
        <Row title="Explain things in">
          <select aria-label="Explanation language" disabled={saving} value={user.explanation_language || 'English'} onChange={e => save({explanationLanguage: e.target.value})}>
            <option>English</option><option>Hindi</option>
          </select>
        </Row>
        <Row title="Language" hint="Your mother tongue → the language you practise. Changing what you practise restarts the dial at 20%.">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Language pair">
            {PAIRS.map((p) => {
              const active = user.pair === p.value;
              return (
                <button
                  key={p.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={saving}
                  onClick={() => !active && save({ pair: p.value })}
                  className={
                    'rounded-full border px-3 py-1.5 text-sm font-medium transition ' +
                    (active ? 'border-wa-teal bg-wa-teal text-white' : 'border-wa-teal/30 bg-white text-wa-teal')
                  }
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </Row>

        <Row title="Daily practice" hint="Kiki uses this for your practice invitation when you return.">
          <select value={user.daily_minutes || ''} disabled={saving} onChange={e => save({ dailyMinutes: Number(e.target.value) })} aria-label="Daily practice minutes">
            <option value="" disabled>Choose minutes</option>{[...new Set([5, 10, 15, 20, 30, user.daily_minutes].filter(Boolean))].sort((a,b) => a-b).map(n => <option key={n} value={n}>{n} minutes</option>)}
          </select>
        </Row>
        <Row title="Daily call time" hint="When Kiki should call you each day. Saved for later: this prototype doesn’t send reminders yet.">
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              onBlur={() => time !== (user.call_time || '') && save({ callTime: time })}
              className="rounded-md border border-black/15 px-3 py-1.5 text-[15px]"
              aria-label="Daily call time"
            />
            {user.call_time && <span className="text-xs text-wa-muted">Saved: {user.call_time}</span>}
          </div>
        </Row>

        <Row title="Kiki’s voice" hint="Preview Kiki’s voice and choose a browser voice.">
          <button type="button" onClick={onOpenVoice} className="text-sm font-semibold text-wa-teal">
            Choose voice →
          </button>
        </Row>

        <Row title="Reset demo" hint="Clears the chat, calls, words and memories, and starts onboarding again.">
          <button type="button" onClick={onReset} className="rounded-full border border-red-300 px-4 py-1.5 text-sm font-semibold text-red-700">
            Reset demo
          </button>
        </Row>

        {error && <p className="px-4 text-sm text-red-700">{error}</p>}
        <p className="px-4 pt-2 text-[11px] leading-snug text-wa-muted">
          KIKI prototype · Inclusive education · Voice is the main input: hold the mic in the chat or take a call.
        </p>
      </div>
    </div>
  );
}
