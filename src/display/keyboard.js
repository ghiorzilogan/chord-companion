import { isDiatonicToKey, pitchClass } from '../core/theory.js';
import { noteColor } from './noteColors.js';

const LOW_MIDI = 48; // C3
const HIGH_MIDI = 83; // B5
const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
const BLACK_PCS = [1, 3, 6, 8, 10];
const FINGER_SETS = { 2: [1, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] };

function chooseVoicing(pitchClasses, previousMidiNotes) {
  if (!previousMidiNotes || previousMidiNotes.length === 0) {
    const center = 60;
    return pitchClasses
      .map((pc) => {
        let midi = center - (center % 12) + pc;
        if (midi < center - 6) midi += 12;
        return midi;
      })
      .sort((a, b) => a - b);
  }

  const available = [...previousMidiNotes];
  const result = [];
  for (const pc of pitchClasses) {
    let best = null;
    let bestDist = Infinity;
    for (let octave = 3; octave <= 6; octave++) {
      const candidate = pc + 12 * octave;
      if (candidate < LOW_MIDI || candidate > HIGH_MIDI) continue;
      const nearestPrev = available.length
        ? available.reduce((a, b) => (Math.abs(candidate - a) < Math.abs(candidate - b) ? a : b))
        : candidate;
      const dist = Math.abs(candidate - nearestPrev);
      if (dist < bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
    result.push(best);
    const usedIdx = available.indexOf(available.reduce((a, b) => (Math.abs(best - a) < Math.abs(best - b) ? a : b), available[0]));
    if (usedIdx >= 0) available.splice(usedIdx, 1);
  }
  return result.sort((a, b) => a - b);
}

export class KeyboardDisplay {
  constructor(container) {
    this.container = container;
    this.previousVoicing = [];
    this.greyOutsideKey = false;
    this._buildKeys();
  }

  _buildKeys() {
    this.container.innerHTML = '';
    this.container.classList.add('keyboard');
    this.keyEls = new Map();

    const whiteKeys = [];
    for (let midi = LOW_MIDI; midi <= HIGH_MIDI; midi++) {
      if (WHITE_PCS.includes(pitchClass(midi))) whiteKeys.push(midi);
    }
    const whiteWidth = 100 / whiteKeys.length;

    whiteKeys.forEach((midi, i) => {
      const el = document.createElement('div');
      el.className = 'key key-white';
      el.style.left = `${i * whiteWidth}%`;
      el.style.width = `${whiteWidth}%`;
      el.dataset.midi = midi;
      this.container.appendChild(el);
      this.keyEls.set(midi, el);
    });

    for (let midi = LOW_MIDI; midi <= HIGH_MIDI; midi++) {
      if (!BLACK_PCS.includes(pitchClass(midi))) continue;
      const precedingWhiteIndex = whiteKeys.filter((w) => w < midi).length - 1;
      const el = document.createElement('div');
      el.className = 'key key-black';
      el.style.left = `${(precedingWhiteIndex + 1) * whiteWidth - whiteWidth * 0.3}%`;
      el.style.width = `${whiteWidth * 0.6}%`;
      el.dataset.midi = midi;
      this.container.appendChild(el);
      this.keyEls.set(midi, el);
    }
  }

  setGreyOutsideKey(enabled) {
    this.greyOutsideKey = enabled;
  }

  resetVoicingMemory() {
    this.previousVoicing = [];
  }

  /**
   * @param {{pitchClasses:number[], key:{tonic:string, mode:string}}} chordInfo
   */
  showChord({ pitchClasses, key }) {
    const voicing = chooseVoicing(pitchClasses, this.previousVoicing);
    const sorted = [...voicing].sort((a, b) => a - b);
    const fingers = FINGER_SETS[sorted.length] || FINGER_SETS[5];

    for (const [midi, el] of this.keyEls) {
      el.classList.remove('key-active', 'key-previous', 'key-outside-key', 'key-live');
      el.innerHTML = '';
      el.style.removeProperty('--key-color');
      if (key && this.greyOutsideKey && !isDiatonicToKey(pitchClass(midi), key)) {
        el.classList.add('key-outside-key');
      }
    }

    this.previousVoicing.forEach((midi) => {
      const el = this.keyEls.get(midi);
      if (el && !sorted.includes(midi)) {
        el.classList.add('key-previous');
        const dot = document.createElement('span');
        dot.className = 'key-dot';
        el.appendChild(dot);
      }
    });

    sorted.forEach((midi, i) => {
      const el = this.keyEls.get(midi);
      if (!el) return;
      el.classList.add('key-active');
      const label = document.createElement('span');
      label.className = 'key-finger';
      label.textContent = fingers[i] ?? '';
      el.appendChild(label);
    });

    this.previousVoicing = sorted;
  }

  /** Lights exactly the physical keys being held right now, in that note's own colour —
   *  a raw "you are pressing this" readout, independent of any chord voicing/fingering. */
  showLiveNotes(midiNotes) {
    this.clear();
    for (const midi of midiNotes) {
      const el = this.keyEls.get(midi);
      if (!el) continue;
      el.classList.add('key-live');
      el.style.setProperty('--key-color', noteColor(pitchClass(midi)));
    }
  }

  clear() {
    for (const [, el] of this.keyEls) {
      el.classList.remove('key-active', 'key-previous', 'key-outside-key', 'key-live');
      el.innerHTML = '';
      el.style.removeProperty('--key-color');
    }
  }
}
