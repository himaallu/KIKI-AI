// Browser speech-to-text (Web Speech API). Works in Chrome (and recent Safari).
// Used for hold-to-talk: start() on press, stop() on release → { text, confidence }.

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

export const browserSttSupported = Boolean(SR);

export const STT_ERRORS = {
  stt_permission: 'Enable Speech to Text on your ElevenLabs API key, then record again.',
  stt_unavailable: 'ElevenLabs transcription is unavailable. Please retry.',
  'not-allowed': 'Allow microphone access for localhost in this browser. On Mac, also enable this browser in System Settings → Privacy & Security → Microphone.',
  'service-not-allowed': 'This browser blocked speech recognition. Open Kiki directly in a browser with speech recognition enabled.',
  'audio-capture': 'The browser could not open an input device. Check the selected microphone in your sound settings.',
  network: 'The browser could not reach its speech recognition service. Check your connection or try a different browser.',
  'language-not-supported': 'This browser can’t recognise that language. Try another mic language.',
};

export function createHoldRecognizer({ lang = 'hi-IN', onInterim, onListening } = {}) {
  if (!SR) throw new Error('SpeechRecognition not supported');
  const rec = new SR();
  rec.lang = lang;
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  let finalText = '';
  let interimText = '';
  let confidences = [];
  let error = null;
  let ended = false;
  let resolveEnd;
  const endPromise = new Promise((r) => (resolveEnd = r));

  rec.onaudiostart = () => onListening?.();
  rec.onresult = (e) => {
    // With continuous=true, e.results holds every result so far: rebuild from scratch.
    finalText = '';
    interimText = '';
    confidences = [];
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) {
        finalText += ' ' + r[0].transcript;
        if (r[0].confidence > 0) confidences.push(r[0].confidence);
      } else {
        interimText += ' ' + r[0].transcript;
      }
    }
    onInterim?.((finalText + ' ' + interimText).trim());
  };
  rec.onerror = (e) => {
    if (e.error !== 'aborted' && e.error !== 'no-speech') error = e.error;
  };
  rec.onend = () => {
    ended = true;
    resolveEnd();
  };

  const result = () => {
    const text = (finalText + ' ' + interimText).replace(/\s+/g, ' ').trim();
    const confidence = confidences.length ? confidences.reduce((a, b) => a + b, 0) / confidences.length : null;
    return { text, confidence, error };
  };

  return {
    start() {
      rec.start();
    },
    // Ask the recogniser to finish; results can arrive a moment after release.
    async stop() {
      if (!ended) {
        try {
          rec.stop();
        } catch {
          /* already stopped */
        }
        await Promise.race([endPromise, new Promise((r) => setTimeout(r, 2500))]);
      }
      return result();
    },
    abort() {
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
    },
  };
}
