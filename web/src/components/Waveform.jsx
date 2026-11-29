// Decorative voice-note waveform. Heights are derived from the message id so they stay stable.
function bars(seed, count) {
  let x = Number(seed) * 9301 + 49297;
  return Array.from({ length: count }, (_, i) => {
    x = (x * 9301 + 49297) % 233280;
    const r = x / 233280;
    const envelope = 0.55 + 0.45 * Math.sin((i / count) * Math.PI);
    return Math.max(0.18, r * envelope);
  });
}

export default function Waveform({ seed = 1, progress = 0, count = 30, tone = 'kiki' }) {
  const played = tone === 'me' ? 'bg-[#4FB6A3]' : 'bg-wa-teal';
  const rest = tone === 'me' ? 'bg-[#9BC9A8]' : 'bg-[#B9C3C8]';
  return (
    <div className="flex h-6 w-full items-center gap-[2px]" aria-hidden="true">
      {bars(seed, count).map((h, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full ${i / count < progress ? played : rest}`}
          style={{ height: `${Math.round(h * 100)}%` }}
        />
      ))}
    </div>
  );
}
