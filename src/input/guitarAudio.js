/**
 * Best-effort guitar chord capture from a clean DI signal (standard tuning
 * only). Pitch detection for full polyphonic guitar chords is genuinely hard;
 * this uses a chroma (pitch-class energy) approach from the FFT rather than
 * trying to pick out individual fundamentals, which holds up reasonably well
 * for strummed and fingerpicked chords alike. Expect it to be noisier than
 * the MIDI path — treat its chord guesses as a draft, not ground truth.
 */

const FFT_SIZE = 8192;
const MIN_FREQ = 70; // just below guitar low E (E2 ~82Hz)
const MAX_FREQ = 1500; // enough partials to disambiguate chord tones
const ONSET_RMS = 0.02;
const WINDOW_MS = 550; // "about one beat" at a moderate tempo
const MAX_WINDOW_MS = 1400;
const COOLDOWN_MS = 120;

function freqToPitchClass(freq) {
  const midi = 69 + 12 * Math.log2(freq / 440);
  return ((Math.round(midi) % 12) + 12) % 12;
}

export class GuitarAudioInput {
  constructor({ onChordWindow } = {}) {
    this.onChordWindow = onChordWindow || (() => {});
    this.audioCtx = null;
    this.analyser = null;
    this.source = null;
    this.state = 'idle';
    this.windowEndAt = 0;
    this.cooldownUntil = 0;
    this.chroma = new Array(12).fill(0);
    this.lowChroma = new Array(12).fill(0); // energy below ~200Hz, used to guess the bass note
    this._raf = null;
  }

  async listDevices() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'audioinput');
  }

  async init(deviceId) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: deviceId ? { deviceId: { exact: deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } : { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    this.source = this.audioCtx.createMediaStreamSource(stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = FFT_SIZE;
    this.analyser.smoothingTimeConstant = 0;
    this.source.connect(this.analyser);
    this._loop();
  }

  stop() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this.audioCtx?.close();
  }

  _loop() {
    this._raf = requestAnimationFrame(() => this._loop());
    if (!this.analyser) return;

    const timeData = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(timeData);
    const rms = Math.sqrt(timeData.reduce((s, v) => s + v * v, 0) / timeData.length);

    const now = performance.now();
    const freqData = new Float32Array(this.analyser.frequencyBinCount);
    this.analyser.getFloatFrequencyData(freqData);
    const binHz = this.audioCtx.sampleRate / this.analyser.fftSize;

    if (this.state === 'idle' && rms > ONSET_RMS && now > this.cooldownUntil) {
      this.state = 'listening';
      this.chroma = new Array(12).fill(0);
      this.lowChroma = new Array(12).fill(0);
      this.windowEndAt = now + WINDOW_MS;
      this._windowStartedAt = now;
    } else if (this.state === 'listening' && rms > ONSET_RMS * 1.5) {
      this.windowEndAt = Math.min(now + WINDOW_MS, this._windowStartedAt + MAX_WINDOW_MS);
    }

    if (this.state === 'listening') {
      this._accumulate(freqData, binHz);
      if (now >= this.windowEndAt) {
        this._finalize();
        this.cooldownUntil = now + COOLDOWN_MS;
      }
    }
  }

  _accumulate(freqData, binHz) {
    for (let i = 0; i < freqData.length; i++) {
      const freq = i * binHz;
      if (freq < MIN_FREQ || freq > MAX_FREQ) continue;
      const db = freqData[i];
      if (db < -90) continue;
      const magnitude = Math.pow(10, db / 20);
      const pc = freqToPitchClass(freq);
      this.chroma[pc] += magnitude;
      if (freq < 200) this.lowChroma[pc] += magnitude;
    }
  }

  _finalize() {
    this.state = 'idle';
    const max = Math.max(...this.chroma);
    if (max <= 0) return;
    const threshold = max * 0.22;
    const activePcs = this.chroma
      .map((v, pc) => ({ pc, v }))
      .filter((x) => x.v > threshold)
      .sort((a, b) => b.v - a.v)
      .map((x) => x.pc);

    if (activePcs.length < 2) return;

    const bassPc = this.lowChroma.indexOf(Math.max(...this.lowChroma));
    // Synthesize representative MIDI notes in a guitar-like register so the
    // shared chordDetector (which only cares about pitch class + bass) can
    // work on them unchanged.
    const notes = activePcs.map((pc) => 48 + pc);
    const bassNote = 40 + ((bassPc - (40 % 12) + 12) % 12);

    this.onChordWindow({ notes, bassNote, pitchClasses: activePcs });
  }
}
