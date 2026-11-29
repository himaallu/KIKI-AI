// "Kiki is calling…": WhatsApp-style incoming call with a ringtone. Accept starts the call,
// Decline answers "Not now"; unanswered after 30 s it becomes a missed call.
import { useEffect, useRef } from 'react';
import Avatar from '../components/Avatar.jsx';

const RING_FOR_MS = 30000;

// A soft two-note ring, every 2.5 s, made with Web Audio (no audio file needed).
function startRingtone() {
  let ctx;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ctx = new Ctx();
    ctx.resume?.();
  } catch {
    return () => {};
  }
  const note = (freq, at, dur) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.18, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  };
  const ring = () => {
    const t = ctx.currentTime + 0.05;
    note(784, t, 0.35); // G5
    note(988, t + 0.4, 0.5); // B5
    navigator.vibrate?.([300, 150, 300]);
  };
  ring();
  const timer = setInterval(ring, 2500);
  return () => {
    clearInterval(timer);
    navigator.vibrate?.(0);
    ctx.close?.().catch(() => {});
  };
}

export default function IncomingCall({ preview, onAccept, onDecline, onMissed }) {
  const missedRef = useRef(onMissed);
  missedRef.current = onMissed;

  useEffect(() => {
    const stop = startRingtone();
    const timeout = setTimeout(() => missedRef.current?.(), RING_FOR_MS);
    return () => {
      stop();
      clearTimeout(timeout);
    };
  }, []);

  return (
    <div
      className="absolute inset-0 z-50 flex flex-col items-center justify-between bg-gradient-to-b from-[#0B3D36] via-[#075E54] to-[#06443D] px-6 text-white"
      style={{ paddingTop: 'max(3.5rem, env(safe-area-inset-top))', paddingBottom: 'max(3rem, env(safe-area-inset-bottom))' }}
      role="alertdialog"
      aria-label="Incoming call from Kiki"
      data-noautoplay=""
    >
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center gap-1.5 text-xs text-white/70">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
            <path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Z" />
          </svg>
          Practice call · no judging
        </div>
        <div className="text-3xl font-semibold">Kiki</div>
        <div className="text-sm text-white/80">Incoming voice call…</div>
      </div>

      <div className="flex flex-col items-center gap-6">
        <div className="relative flex items-center justify-center">
          <span className="absolute h-40 w-40 animate-ping rounded-full bg-wa-green/20" />
          <span className="absolute h-32 w-32 animate-pulse rounded-full bg-wa-green/25" />
          <Avatar size={112} />
        </div>
        {preview && <p className="max-w-[280px] text-center text-[15px] leading-snug text-white/90">“{preview}”</p>}
      </div>

      <div className="flex w-full max-w-[300px] items-center justify-between">
        <div className="flex flex-col items-center gap-2">
          <button type="button" onClick={onDecline} aria-label="Decline" className="flex h-16 w-16 items-center justify-center rounded-full bg-[#F15C6D] shadow-lg active:scale-95">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true">
              <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85a1 1 0 0 1-1.41-.01L.29 13.08a1 1 0 0 1 0-1.41C3.34 8.77 7.46 7 12 7s8.66 1.77 11.71 4.67a1 1 0 0 1 0 1.41l-2.48 2.48a1 1 0 0 1-1.41.01 11.3 11.3 0 0 0-2.67-1.85 1 1 0 0 1-.56-.9v-3.1A15 15 0 0 0 12 9Z" />
            </svg>
          </button>
          <span className="text-xs text-white/80">Decline</span>
        </div>
        <div className="relative flex flex-col items-center gap-2">
          <span className="absolute top-0 h-16 w-16 animate-ping rounded-full bg-wa-green/40" aria-hidden="true" />
          <button type="button" onClick={onAccept} aria-label="Accept" className="relative flex h-16 w-16 items-center justify-center rounded-full bg-wa-green shadow-lg active:scale-95">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true">
              <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
            </svg>
          </button>
          <span className="text-xs text-white/80">Accept</span>
        </div>
      </div>
    </div>
  );
}
