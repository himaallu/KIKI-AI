// Batch audio frames to keep websocket and main-thread overhead small.
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(1600);
    this.used = 0;
    this.port.onmessage = () => {
      this.port.postMessage(this.samples.slice(0, this.used));
      this.port.postMessage('end');
      this.done = true;
    };
  }
  process(inputs) {
    if (this.done) return false;
    for (const sample of inputs[0]?.[0] || []) {
      this.samples[this.used++] = Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
      if (this.used === this.samples.length) {
        this.port.postMessage(this.samples);
        this.used = 0;
      }
    }
    return true;
  }
}
registerProcessor('kiki-pcm', PcmCapture);
