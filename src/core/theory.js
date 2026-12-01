export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const FLAT_KEY_TONICS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb']);
// Minor keys whose relative major is a flat key also read better in flats.
const FLAT_MINOR_TONICS = new Set(['D', 'G', 'C', 'F', 'Bb', 'Eb', 'Ab']);

export function pitchClass(midiNote) {
  return ((midiNote % 12) + 12) % 12;
}

export function noteNameFromPitchClass(pc, key) {
  const useFlats = key ? keyPrefersFlats(key) : false;
  return (useFlats ? FLAT_NAMES : SHARP_NAMES)[((pc % 12) + 12) % 12];
}

export function keyPrefersFlats(key) {
  if (!key) return false;
  const tonic = key.tonic;
  if (tonic.includes('b')) return true;
  if (tonic.includes('#')) return false;
  if (key.mode === 'minor') return FLAT_MINOR_TONICS.has(tonic);
  return FLAT_KEY_TONICS.has(tonic);
}

export function noteNameToPitchClass(name) {
  const idx = SHARP_NAMES.indexOf(name);
  if (idx >= 0) return idx;
  return FLAT_NAMES.indexOf(name);
}

export function midiToNoteName(midiNote, key) {
  const pc = pitchClass(midiNote);
  const octave = Math.floor(midiNote / 12) - 1;
  return `${noteNameFromPitchClass(pc, key)}${octave}`;
}

export const MAJOR_SCALE_STEPS = [0, 2, 4, 5, 7, 9, 11];
export const NATURAL_MINOR_SCALE_STEPS = [0, 2, 3, 5, 7, 8, 10];
export const HARMONIC_MINOR_SCALE_STEPS = [0, 2, 3, 5, 7, 8, 11];

export function scaleStepsFor(mode) {
  return mode === 'minor' ? NATURAL_MINOR_SCALE_STEPS : MAJOR_SCALE_STEPS;
}

export function keyScalePitchClasses(key) {
  const tonicPc = noteNameToPitchClass(key.tonic);
  return scaleStepsFor(key.mode).map((step) => (tonicPc + step) % 12);
}

export function isDiatonicToKey(pc, key) {
  return keyScalePitchClasses(key).includes(((pc % 12) + 12) % 12);
}

export function keyLabel(key) {
  if (!key) return '';
  return `${key.tonic} ${key.mode === 'minor' ? 'minor' : 'major'}`;
}
