// "My words": two columns, Understands and Can say, with counts (plan §10.4).
import { useEffect, useState } from 'react';
import { api } from '../api.js';

function Dots({ n, of }) {
  return (
    <span className="ml-1.5 inline-flex gap-0.5" aria-label={`${n} of ${of} uses`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={`h-1.5 w-1.5 rounded-full ${i < n ? 'bg-wa-teal' : 'bg-black/15'}`} />
      ))}
    </span>
  );
}

export default function WordsScreen({ user, onClose, embedded = false, refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api.words(user.id).then(setData).catch(() => setError(true));
  }, [user.id, refreshKey]);

  const target = user.target_lang || 'your new language';

  return (
    <div className={`${embedded ? 'h-full' : 'absolute inset-0 z-40'} flex flex-col bg-[#F0F2F5]`}>
      {!embedded && (
      <header className="flex h-[60px] shrink-0 items-center gap-3 bg-wa-panel px-2 text-wa-ink md:border-l md:border-wa-line">
        <button type="button" onClick={onClose} className="rounded-full p-2 text-wa-icon hover:bg-black/5" aria-label="Back to chat">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
            <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2Z" />
          </svg>
        </button>
        <div>
          <div className="text-base font-semibold leading-tight">My words</div>
          <div className="text-xs text-wa-muted">{target} words from your calls with Kiki</div>
        </div>
      </header>
      )}

      <div className="flex-1 overflow-y-auto p-3">
        {error && <p className="p-4 text-center text-sm text-red-700">Couldn’t load your words.</p>}
        {data && data.counts.understands + data.counts.canSay === 0 && (
          <p className="p-6 text-center text-sm text-wa-muted">No words yet. Have a call with Kiki and they’ll show up here.</p>
        )}
        {data && data.counts.understands + data.counts.canSay > 0 && (
          <div className="grid grid-cols-2 gap-3">
            <section className="rounded-xl bg-white p-3 shadow-sm">
              <h2 className="flex items-baseline justify-between text-sm font-semibold text-wa-ink">
                Understands <span className="text-2xl tabular-nums text-wa-teal">{data.counts.understands}</span>
              </h2>
              <p className="mb-2 text-[11px] leading-snug text-wa-muted">Use a word {data.canSayAt} times on calls to move it across.</p>
              <ul className="space-y-1.5">
                {data.understands.map((w) => (
                  <li key={w.word} className="flex items-center justify-between text-[15px]">
                    <span className="truncate">{w.word}</span>
                    <Dots n={w.correctUses} of={data.canSayAt} />
                  </li>
                ))}
              </ul>
            </section>
            <section className="rounded-xl bg-white p-3 shadow-sm">
              <h2 className="flex items-baseline justify-between text-sm font-semibold text-wa-ink">
                Can say <span className="text-2xl tabular-nums text-[#0B6B3A]">{data.counts.canSay}</span>
              </h2>
              <p className="mb-2 text-[11px] leading-snug text-wa-muted">Words you’ve used in conversation.</p>
              <ul className="space-y-1.5">
                {data.canSay.map((w) => (
                  <li key={w.word} className="flex items-center justify-between text-[15px]">
                    <span className="truncate font-medium">★ {w.word}</span>
                    <span className="text-[11px] tabular-nums text-wa-muted">×{w.correctUses}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
