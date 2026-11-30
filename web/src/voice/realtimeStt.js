import processorUrl from './pcm-worklet.js?url';

// A failed live transcription falls back to the clip already held by the recorder.
export function liveTranscript(stream, userId, onPartial) {
  const controller = new AbortController();
  let socket, context, node, ready = false, closed = false, timer;
  const queued = [];
  let resolve;
  const result = new Promise(done => { resolve = done; });
  function close(text = '') {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    controller.abort();
    node?.disconnect();
    context?.close().catch(() => {});
    socket?.close();
    resolve(text);
  }
  function send(message) {
    if (closed) return;
    if (ready) socket.send(JSON.stringify(message));
    else if (queued.length < 60) queued.push(message);
    else close();
  }
  async function connect() {
    const response = await fetch('/api/transcribe/' + encodeURIComponent(userId) + '/session', {method:'POST', signal:controller.signal});
    if (!response.ok) throw new Error();
    const {token} = await response.json();
    if (closed) return;
    const query = new URLSearchParams({token, model_id:'scribe_v2_realtime', audio_format:'pcm_16000', commit_strategy:'manual'});
    socket = new WebSocket('wss://api.elevenlabs.io/v1/speech-to-text/realtime?' + query);
    socket.onerror = socket.onclose = () => close();
    socket.onmessage = ({data}) => {
      if (closed) return;
      const msg = JSON.parse(data);
      if (msg.message_type === 'session_started') {
        ready = true;
        for (const item of queued.splice(0)) send(item);
      } else if (msg.message_type === 'partial_transcript') onPartial?.(msg.text);
      else if (msg.message_type === 'committed_transcript') close(msg.text.trim());
      else if (msg.error) close();
    };
  }
  async function capture() {
    context = new AudioContext({sampleRate:16000});
    await context.audioWorklet.addModule(processorUrl);
    if (closed) return;
    node = new AudioWorkletNode(context, 'kiki-pcm');
    context.createMediaStreamSource(stream).connect(node);
    node.connect(context.destination); // the processor emits silent output
    node.port.onmessage = ({data}) => {
      if (data === 'end') {
        send({message_type:'input_audio_chunk', audio_base_64:'AAA=', commit:true, sample_rate:16000});
      } else if (data.length) {
        send({message_type:'input_audio_chunk', audio_base_64:btoa(String.fromCharCode(...new Uint8Array(data.buffer))), sample_rate:16000});
      }
    };
    await context.resume();
  }
  Promise.all([connect(),capture()]).catch(() => close());
  return {
    abort: () => close(),
    finish() {
      if (!node || !ready) close();
      else if (!closed) {
        node.port.postMessage('flush');
        timer = setTimeout(() => close(), 1000);
      }
      return result;
    },
  };
}
