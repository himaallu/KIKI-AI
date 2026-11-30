// Hold-to-talk: press and hold to record a voice note, release to send.
// Speech is transcribed by the browser (Web Speech API) while you hold.
import { useRef, useState } from 'react';
import { browserSttSupported, createHoldRecognizer, STT_ERRORS } from '../voice/browserStt.js';

export default function MicButton({ lang, disabled, onStart, onInterim, onResult, onCancel, onError }) {
  const [held, setHeld] = useState(false);
  const recRef = useRef(null);
  const startRef = useRef(0);

  const begin = () => {
    if (disabled || recRef.current) return;
    if (!browserSttSupported) {
      onError?.('Voice input needs Google Chrome. You can use the buttons above for now.');
      return;
    }
    try {
      const rec = createHoldRecognizer({ lang, onInterim });
      rec.start();
      recRef.current = rec;
      startRef.current = performance.now();
      setHeld(true);
      onStart?.();
    } catch {
      recRef.current = null;
      onError?.('Could not start the microphone. Try again.');
    }
  };

  const end = async (cancel = false) => {
    const rec = recRef.current;
    if (!rec) return;
    recRef.current = null;
    setHeld(false);
    const durationMs = performance.now() - startRef.current;
    if (cancel) {
      rec.abort();
      onCancel?.();
      return;
    }
    const { text, confidence, error } = await rec.stop();
    if (error) {
      onCancel?.();
      onError?.(STT_ERRORS[error] || 'Could not hear that. Try again.');
    } else if (!text) {
      onCancel?.();
      onError?.(
        durationMs < 600
          ? 'Hold the mic button while you speak, then let go.'
          : 'Kiki didn’t hear anything. Hold the mic and speak a little louder.',
      );
    } else {
      onResult?.({ text, confidence, durationMs });
    }
  };

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={held ? 'Release to send' : 'Hold to talk'}
      aria-pressed={held}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        begin();
      }}
      onPointerUp={() => end(false)}
      onPointerCancel={() => end(true)}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          end(false);
        }
      }}
      style={{ touchAction: 'none', WebkitTouchCallout: 'none', userSelect: 'none' }}
      className={
        'flex h-12 w-12 shrink-0 select-none items-center justify-center rounded-full text-white shadow-md transition-transform disabled:opacity-50 ' +
        (held ? 'scale-125 bg-wa-teal' : 'bg-wa-accent')
      }
    >
      <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
        <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
      </svg>
    </button>
  );
}
