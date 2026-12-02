/**
 * Single source of truth for "what colour is this note". The chord screen's
 * firework bursts and the hardware's RGB pads both read from this same map,
 * so they can never drift apart — change a colour here and it updates
 * everywhere at once.
 */
export const NOTE_COLORS = {
  0: '#2e8bff', // C  - electric blue
  1: '#25d9e8', // C# - cyan
  2: '#9b5cff', // D  - violet
  3: '#e94ff0', // D# - magenta
  4: '#ff5fa0', // E  - pink
  5: '#ff8a3d', // F  - orange
  6: '#ffd23d', // F# - yellow
  7: '#ffb020', // G  - warm gold
  8: '#9bff3d', // G# - lime
  9: '#3dff7a', // A  - green
  10: '#3dfff0', // A# - turquoise
  11: '#b23dff', // B  - purple
};

export function noteColor(pitchClass) {
  const pc = ((pitchClass % 12) + 12) % 12;
  return NOTE_COLORS[pc];
}

export function noteColorsFor(pitchClasses) {
  return pitchClasses.map(noteColor);
}
