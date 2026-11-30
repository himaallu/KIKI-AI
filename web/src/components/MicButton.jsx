// Hold-to-talk: press and hold to record a voice note, release to send.
// Speech is transcribed by the browser (Web Speech API) while you hold.
import { useEffect, useRef, useState } from 'react';
import { cloudRecognizer } from '../voice/cloudStt.js';
import { browserSttSupported, createHoldRecognizer, STT_ERRORS } from '../voice/browserStt.js';

export default function MicButton({ cloudUserId, lang, disabled, onStart, onInterim, onResult, onCancel, onError }) {
  const [held, setHeld] = useState(false);
  const recRef = useRef(null);
  const startRef = useRef(0);

  const permissionReady = useRef(false);
  const attempt = useRef(null);
  useEffect(() => () => {
    attempt.current = null;
    recRef.current?.abort();
  }, []);

  const begin = async () => {
    if (disabled || attempt.current) return;
    if (!cloudUserId && !browserSttSupported) {
      onError?.('This browser does not provide speech recognition. Open localhost:3000 directly in a browser with speech recognition.');
      return;
    }
    const hold = { released: false, listening: false };
    attempt.current = hold;
    setHeld(true);
    let stream;
    try {
      // Request permission before recognition so the first hold can survive the OS dialog.
      if (cloudUserId || (!permissionReady.current && navigator.mediaDevices?.getUserMedia)) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!cloudUserId || attempt.current !== hold || hold.released) stream.getTracks().forEach(track => track.stop());
        permissionReady.current = true;
      }
      if (attempt.current !== hold) return;
      if (hold.released) {
        attempt.current = null;
        onError?.('Microphone ready. Hold the button again and speak when it says Listening.');
        return;
      }
      const onListening = () => {
        if (attempt.current === hold && !hold.released) {
          hold.listening = true;
          startRef.current = performance.now();
          onInterim?.('Listening… let go to send');
        }
      };
      const rec = cloudUserId ? cloudRecognizer(stream, cloudUserId, onListening, onInterim) : createHoldRecognizer({ lang, onInterim, onListening });
      recRef.current = rec;
      onStart?.();
      onInterim?.('Opening microphone…');
      startRef.current = performance.now();
      rec.start();
    } catch (e) {
      stream?.getTracks().forEach(track => track.stop());
      if (attempt.current !== hold) return;
      attempt.current = null;
      recRef.current = null;
      setHeld(false);
      onCancel?.();
      const code = { NotAllowedError: 'not-allowed', SecurityError: 'not-allowed',
        NotFoundError: 'audio-capture', NotReadableError: 'audio-capture' }[e.name];
      onError?.(STT_ERRORS[code] || 'Could not open the microphone. Check your input device and try again.');
    }
  };

  const end = async (cancel = false) => {
    const hold = attempt.current;
    if (!hold || hold.released) return;
    hold.released = true;
    setHeld(false);
    const rec = recRef.current;
    if (!rec) {
      if (cancel) attempt.current = null;
      return;
    }
    if (cancel) {
      attempt.current = recRef.current = null;
      rec.abort();
      onCancel?.();
      return;
    }
    const durationMs = performance.now() - startRef.current;
    if (cloudUserId) onInterim?.('Transcribing…');
    const releasedAt = performance.now();
    const { text, confidence, error } = await rec.stop();
    if (attempt.current !== hold) return;
    attempt.current = recRef.current = null;
    if (text && !error) {
      onResult?.({ text, confidence, durationMs, releasedAt });
      return;
    }
    onCancel?.();
    if (error === 'not-allowed' || error === 'audio-capture') permissionReady.current = false;
    onError?.(STT_ERRORS[error] || (hold.listening
      ? 'The microphone opened, but no words were recognized. Check your input device and mic language.'
      : 'Recognition did not start hearing audio. Hold until Listening appears, then speak.'));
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
        (held ? 'scale-125 bg-[#0B7A6E]' : 'bg-wa-teal')
      }
    >
      <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
        <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
      </svg>
    </button>
  );
}
