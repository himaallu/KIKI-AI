// After-call recap (plan §10.3): what you said today, new words, and the dial change.
// Shown as a sheet right after the call and posted in the chat.

function duration(sec = 0) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function Chips({ words, tone }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {words.map((w) => (
        <span
          key={w}
          className={'rounded-full px-2.5 py-0.5 text-[13px] ' + (tone === 'unlocked' ? 'bg-wa-green/20 font-semibold text-[#0B6B3A]' : 'bg-[#E7F5F2] text-wa-teal')}
        >
          {tone === 'unlocked' ? '★ ' : ''}
          {w}
        </span>
      ))}
    </div>
  );
}

export default function RecapCard({ recap, onOpenWords, compact = false }) {
  const { phrases = [], newWords = [], unlocked = [], wordsUsed = [], dial } = recap;
  const moved = dial && dial.after > dial.before;
  return (
    <div className={compact ? '' : 'text-wa-ink'}>
      <div className="flex items-center gap-2 text-[13px] font-semibold text-wa-teal">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
          <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
        </svg>
        Call recap · {duration(recap.durationSec)}
      </div>

      {phrases.length > 0 && (
        <div className="mt-2">
          <div className="text-xs text-wa-muted">Today you said</div>
          <ul className="mt-0.5 space-y-0.5">
            {phrases.map((p) => (
              <li key={p} className="text-[15px] leading-snug">
                “{p}”
              </li>
            ))}
          </ul>
        </div>
      )}

      {unlocked.length > 0 && (
        <div className="mt-2.5">
          <div className="text-xs text-wa-muted">Words you can say now</div>
          <Chips words={unlocked} tone="unlocked" />
        </div>
      )}

      {newWords.length > 0 && (
        <div className="mt-2.5">
          <div className="text-xs text-wa-muted">New words</div>
          <Chips words={newWords} />
        </div>
      )}

      {dial && (
        <div className="mt-3 rounded-lg bg-[#F0F2F5] px-3 py-2">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-semibold">
              Next call: {dial.after}% {dial.target}
            </span>
            {moved && <span className="text-xs font-semibold text-[#0B6B3A]">▲ from {dial.before}%</span>}
          </div>
          <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-black/10">
            <div className="h-full rounded-full bg-wa-green" style={{ width: `${dial.after}%` }} />
          </div>
          <div className="mt-1 text-[11px] text-wa-muted">
            {moved
              ? `You used ${wordsUsed.length} ${dial.target} words. Kiki will speak a little more ${dial.target}.`
              : dial.after >= 90
                ? `Kiki is already speaking mostly ${dial.target}.`
                : `You used ${wordsUsed.length} of ${dial.needed} ${dial.target} words needed to move the dial.`}
          </div>
        </div>
      )}

      {onOpenWords && (
        <button type="button" onClick={onOpenWords} className="mt-2.5 text-[13px] font-semibold text-wa-teal">
          See my words →
        </button>
      )}
    </div>
  );
}
