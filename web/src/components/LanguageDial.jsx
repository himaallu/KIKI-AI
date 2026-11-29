// "20% English · 80% Hindi": how much of Kiki's talk is in the language being learned.
export default function LanguageDial({ dial = 20, target, mother }) {
  const pct = Math.max(0, Math.min(100, Math.round(dial)));
  return (
    <div className="w-full" aria-label={`Language dial: ${pct}% ${target}, ${100 - pct}% ${mother}`}>
      <div className="mb-1.5 flex justify-between text-xs font-medium text-white/85">
        <span>
          {pct}% {target}
        </span>
        <span>
          {100 - pct}% {mother}
        </span>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-white/20">
        <div className="h-full rounded-full bg-wa-green transition-all duration-700" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
