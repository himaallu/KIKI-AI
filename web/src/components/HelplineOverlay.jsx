// Shown when someone mentions self-harm (plan §7.2): Tele-MANAS 14416, free, 24/7.
export default function HelplineOverlay({ helpline, onClose }) {
  if (!helpline) return null;
  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-[#0B3D36]/95 px-8 text-center text-white" role="alertdialog" aria-label="Helpline">
      <div className="text-lg font-semibold leading-snug">You don’t have to go through this alone.</div>
      <div className="rounded-2xl bg-white px-6 py-5 text-wa-ink shadow-xl">
        <div className="text-sm text-wa-muted">{helpline.name}</div>
        <div className="text-4xl font-bold tracking-wide">{helpline.number}</div>
        <div className="mt-1 text-sm">free, 24/7</div>
      </div>
      <a href={`tel:${helpline.number}`} className="w-full max-w-[260px] rounded-full bg-wa-green py-3 text-base font-semibold text-wa-header shadow">
        📞 Call {helpline.number}
      </a>
      <button type="button" onClick={onClose} className="rounded-full bg-white/15 px-5 py-2 text-sm">
        Close
      </button>
    </div>
  );
}
