let ctx = null;

function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function playNote(audioCtx, midi, startAt, duration) {
  const freq = midiToFreq(midi);
  const osc1 = audioCtx.createOscillator();
  const osc2 = audioCtx.createOscillator();
  osc1.type = 'triangle';
  osc2.type = 'sine';
  osc1.frequency.value = freq;
  osc2.frequency.value = freq * 2.01;

  const gain = audioCtx.createGain();
  const osc2Gain = audioCtx.createGain();
  osc2Gain.gain.value = 0.15;

  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(0.28, startAt + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  osc1.connect(gain);
  osc2.connect(osc2Gain);
  osc2Gain.connect(gain);
  gain.connect(audioCtx.destination);

  osc1.start(startAt);
  osc2.start(startAt);
  osc1.stop(startAt + duration + 0.05);
  osc2.stop(startAt + duration + 0.05);
}

/** Plays a chord (array of MIDI notes) with a simple synthesized piano sound. */
export function previewChord(midiNotes, duration = 1.1) {
  const audioCtx = getCtx();
  const now = audioCtx.currentTime;
  midiNotes.forEach((midi) => playNote(audioCtx, midi, now, duration));
}

/** Plays a short sequence of chords, one after another, for previewing a path. */
export function previewProgression(chordsOfMidiNotes, chordDuration = 0.9, gap = 0.15) {
  const audioCtx = getCtx();
  let t = audioCtx.currentTime;
  for (const notes of chordsOfMidiNotes) {
    notes.forEach((midi) => playNote(audioCtx, midi, t, chordDuration));
    t += chordDuration + gap;
  }
}
