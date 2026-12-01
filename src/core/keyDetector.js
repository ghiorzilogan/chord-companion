import { SHARP_NAMES, pitchClass } from './theory.js';

const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function rotate(arr, n) {
  return arr.map((_, i) => arr[(i - n + 12) % 12]);
}

function correlation(a, b) {
  const meanA = a.reduce((s, v) => s + v, 0) / a.length;
  const meanB = b.reduce((s, v) => s + v, 0) / b.length;
  let num = 0, denA = 0, denB = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  if (denA === 0 || denB === 0) return 0;
  return num / Math.sqrt(denA * denB);
}

export class KeyDetector {
  constructor() {
    this.histogram = new Array(12).fill(0);
    this.chordCount = 0;
    this.confirmedKey = null;
  }

  reset() {
    this.histogram = new Array(12).fill(0);
    this.chordCount = 0;
    this.confirmedKey = null;
  }

  addChord(midiNotes) {
    const pcs = midiNotes.map(pitchClass);
    for (const pc of pcs) this.histogram[pc] += 1;
    this.chordCount += 1;
  }

  /** @returns {{candidates: Array<{tonic:string, mode:string, confidence:number}>, needsMoreData: boolean}} */
  guessKey() {
    if (this.chordCount < 2) {
      return { candidates: [], needsMoreData: true };
    }
    const scored = [];
    for (let tonic = 0; tonic < 12; tonic++) {
      const majorScore = correlation(this.histogram, rotate(MAJOR_PROFILE, tonic));
      const minorScore = correlation(this.histogram, rotate(MINOR_PROFILE, tonic));
      scored.push({ tonic: SHARP_NAMES[tonic], tonicPc: tonic, mode: 'major', raw: majorScore });
      scored.push({ tonic: SHARP_NAMES[tonic], tonicPc: tonic, mode: 'minor', raw: minorScore });
    }
    scored.sort((a, b) => b.raw - a.raw);
    const max = scored[0].raw;
    const min = scored[scored.length - 1].raw;
    const range = max - min || 1;
    const candidates = scored.slice(0, 5).map((s) => ({
      tonic: s.tonic,
      mode: s.mode,
      confidence: Math.max(0, Math.min(1, (s.raw - min) / range)),
    }));
    return { candidates, needsMoreData: false };
  }

  /**
   * Decide what the UI should do with a fresh guess: auto-confirm the first
   * key found, or ask before switching away from an already-confirmed key.
   */
  evaluate() {
    const { candidates, needsMoreData } = this.guessKey();
    if (needsMoreData) return { status: 'needs_more_data' };

    const top = candidates[0];
    const runnerUp = candidates[1];
    const ambiguous = runnerUp && top.confidence - runnerUp.confidence < 0.08;

    if (!this.confirmedKey) {
      if (ambiguous) {
        return { status: 'choose_key', candidates: candidates.slice(0, 3) };
      }
      this.confirmedKey = { tonic: top.tonic, mode: top.mode };
      return { status: 'confirmed', key: this.confirmedKey, confidence: top.confidence };
    }

    const sameAsConfirmed = top.tonic === this.confirmedKey.tonic && top.mode === this.confirmedKey.mode;
    if (sameAsConfirmed) {
      return { status: 'confirmed', key: this.confirmedKey, confidence: top.confidence };
    }

    return {
      status: 'ask_switch',
      currentKey: this.confirmedKey,
      proposedKey: { tonic: top.tonic, mode: top.mode },
      confidence: top.confidence,
    };
  }

  confirmKey(key) {
    this.confirmedKey = key;
  }
}
