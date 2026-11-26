class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = [];
    this._chunkSamples16k = 640; // 40ms @ 16kHz
    this._resampleRatio = sampleRate / 16000;
    this._phase = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channel = input[0];
    if (!channel || channel.length === 0) return true;

    // Linear interpolation downsample to 16kHz
    let idx = this._phase;
    let sumSq = 0;
    let count = 0;

    while (idx < channel.length) {
      const i0 = Math.floor(idx);
      const i1 = Math.min(i0 + 1, channel.length - 1);
      const frac = idx - i0;
      const sample = channel[i0] * (1 - frac) + channel[i1] * frac;
      const clamped = Math.max(-1, Math.min(1, sample));
      const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
      this._buffer.push(int16);
      sumSq += clamped * clamped;
      count++;
      idx += this._resampleRatio;
    }

    this._phase = idx - channel.length;

    while (this._buffer.length >= this._chunkSamples16k) {
      const slice = this._buffer.splice(0, this._chunkSamples16k);
      const int16Arr = new Int16Array(slice);
      let chunkSq = 0;
      for (let i = 0; i < int16Arr.length; i++) {
        const norm = int16Arr[i] / 32768;
        chunkSq += norm * norm;
      }
      const rms = Math.sqrt(chunkSq / int16Arr.length);
      this.port.postMessage(
        {
          pcmBuffer: int16Arr.buffer,
          rms,
        },
        [int16Arr.buffer],
      );
    }

    return true;
  }
}

registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
