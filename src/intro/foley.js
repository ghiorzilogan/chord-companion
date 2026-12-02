/**
 * Synthesized "kickflip" sound cue for the intro's instrument-pick animation —
 * a launch whoosh, a couple of mid-spin flicks, and a landing thunk+clack.
 * Fully procedural (noise bursts + oscillators), so there's no audio asset to
 * license or fetch.
 */
let ctx = null;

function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function noiseBuffer(context, duration) {
  const rate = context.sampleRate;
  const length = Math.max(1, Math.floor(rate * duration));
  const buffer = context.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function playWhoosh(context, when) {
  const src = context.createBufferSource();
  src.buffer = noiseBuffer(context, 0.35);
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(400, when);
  filter.frequency.exponentialRampToValueAtTime(2600, when + 0.16);
  filter.frequency.exponentialRampToValueAtTime(600, when + 0.34);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(0.5, when + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.34);
  src.connect(filter).connect(gain).connect(context.destination);
  src.start(when);
  src.stop(when + 0.36);
}

function playFlicks(context, when) {
  for (let i = 0; i < 3; i++) {
    const t = when + i * 0.09 + Math.random() * 0.02;
    const src = context.createBufferSource();
    src.buffer = noiseBuffer(context, 0.025);
    const filter = context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2500;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    src.connect(filter).connect(gain).connect(context.destination);
    src.start(t);
    src.stop(t + 0.04);
  }
}

function playLanding(context, when) {
  const osc = context.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(140, when);
  osc.frequency.exponentialRampToValueAtTime(48, when + 0.18);
  const oscGain = context.createGain();
  oscGain.gain.setValueAtTime(0.6, when);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);
  osc.connect(oscGain).connect(context.destination);
  osc.start(when);
  osc.stop(when + 0.24);

  const src = context.createBufferSource();
  src.buffer = noiseBuffer(context, 0.05);
  const filter = context.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 1200;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.5, when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
  src.connect(filter).connect(gain).connect(context.destination);
  src.start(when);
  src.stop(when + 0.08);
}

/** @param {number} spinDuration seconds between launch and landing */
export function playKickflip(spinDuration) {
  try {
    const context = getCtx();
    const now = context.currentTime + 0.01;
    playWhoosh(context, now);
    playFlicks(context, now + spinDuration * 0.25);
    playLanding(context, now + spinDuration);
  } catch {
    // Audio is a nice-to-have on the intro — never block the pick animation over it.
  }
}
