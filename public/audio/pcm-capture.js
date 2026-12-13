class LBBPcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(2048);
    this.offset = 0;
    this.port.onmessage = event => {
      if (event.data === "reset") this.offset = 0;
    };
  }

  process(inputs) {
    const input = inputs[0];
    const channel = input && input[0];
    if (!channel) return true;

    let position = 0;
    while (position < channel.length) {
      const count = Math.min(this.buffer.length - this.offset, channel.length - position);
      this.buffer.set(channel.subarray(position, position + count), this.offset);
      this.offset += count;
      position += count;

      if (this.offset === this.buffer.length) {
        const pcm = new Int16Array(this.buffer.length);
        for (let i = 0; i < this.buffer.length; i++) {
          const sample = Math.max(-1, Math.min(1, this.buffer[i]));
          pcm[i] = sample < 0 ? sample * 32768 : sample * 32767;
        }
        this.port.postMessage(pcm.buffer, [pcm.buffer]);
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor("lbb-pcm-capture", LBBPcmCapture);
