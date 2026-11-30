import { liveTranscript } from './realtimeStt.js';
export function cloudRecognizer(stream, userId, onListening, onPartial) {
  const controller = new AbortController();
  const chunks = [];
  const format = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type));
  if (!format) throw new Error('Unsupported recording format');
  const recorder = new MediaRecorder(stream, { mimeType: format });
  const close = () => stream.getTracks().forEach(track => track.stop());
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  recorder.onstart = onListening;
  let timer, live;
  const ended = new Promise(resolve => {
    recorder.onstop = () => { clearTimeout(timer); close(); resolve(true); };
    recorder.onerror = () => { clearTimeout(timer); close(); resolve(false); };
  });
  function finish() {
    if (recorder.state !== 'inactive') recorder.stop();
  }
  return {
    start() { recorder.start(); live = liveTranscript(stream, userId, onPartial); timer = setTimeout(() => { live.abort(); finish(); }, 60000); },
    abort() { live?.abort(); controller.abort(); finish(); close(); },
    async stop() {
      try {
        const transcript = live.finish();
        finish();
        if (!await ended) return { error: 'audio-capture' };
        const text = await transcript;
        if (text) return {text};
        if (!chunks.length) return { text: '' };
        return await transcribeClip(userId, new Blob(chunks, { type: format }), controller.signal);
      } catch { return { error: 'stt_unavailable' }; }
      finally { close(); }
    },
  };
}

export async function transcribeClip(userId, clip, signal) {
  const response = await fetch('/api/transcribe/' + encodeURIComponent(userId), {
    method: 'POST', body: clip, signal,
  });
  const data = await response.json();
  return response.ok ? { text: data.text } : { error: data.error || 'stt_unavailable' };
}
