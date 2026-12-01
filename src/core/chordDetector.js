import { noteNameFromPitchClass, pitchClass, isDiatonicToKey } from './theory.js';

// Interval sets are relative to the chord root, in semitones.
export const CHORD_TEMPLATES = [
  { quality: 'maj', suffix: '', intervals: [0, 4, 7] },
  { quality: 'min', suffix: 'm', intervals: [0, 3, 7] },
  { quality: 'dim', suffix: 'dim', intervals: [0, 3, 6] },
  { quality: 'aug', suffix: 'aug', intervals: [0, 4, 8] },
  { quality: 'maj7', suffix: 'maj7', intervals: [0, 4, 7, 11] },
  { quality: '7', suffix: '7', intervals: [0, 4, 7, 10] },
  { quality: 'min7', suffix: 'm7', intervals: [0, 3, 7, 10] },
  { quality: 'm7b5', suffix: 'm7b5', intervals: [0, 3, 6, 10] },
  { quality: 'dim7', suffix: 'dim7', intervals: [0, 3, 6, 9] },
  { quality: '6', suffix: '6', intervals: [0, 4, 7, 9] },
  { quality: 'min6', suffix: 'm6', intervals: [0, 3, 7, 9] },
  { quality: 'sus2', suffix: 'sus2', intervals: [0, 2, 7] },
  { quality: 'sus4', suffix: 'sus4', intervals: [0, 5, 7] },
  { quality: 'add9', suffix: 'add9', intervals: [0, 2, 4, 7] },
];

export const TEMPLATES_BY_QUALITY = Object.fromEntries(CHORD_TEMPLATES.map((t) => [t.quality, t]));

function intervalSetFromRoot(pitchClasses, rootPc) {
  return new Set(pitchClasses.map((pc) => ((pc - rootPc) % 12 + 12) % 12));
}

function setsEqual(a, b) {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

function scoreCandidate(root, template, key, bassPc) {
  let score = 0;
  if (key && isDiatonicToKey(root, key)) score += 2;
  if (root === bassPc) score += 1;
  // Prefer simpler/more common qualities when everything else ties.
  const commonality = { maj: 5, min: 5, '7': 4, maj7: 3, min7: 4, sus4: 2, sus2: 2, '6': 1, min6: 1, dim: 1, aug: 0, dim7: 0, m7b5: 0, add9: 0 };
  score += (commonality[template.quality] ?? 0) * 0.1;
  return score;
}

/** Builds a close root-position voicing around middle C, for preview playback. */
export function chordToMidiNotes(rootPc, quality, baseOctave = 60) {
  const template = TEMPLATES_BY_QUALITY[quality];
  let rootMidi = baseOctave - (baseOctave % 12) + rootPc;
  if (rootMidi < baseOctave - 6) rootMidi += 12;
  return template.intervals.map((i) => rootMidi + i);
}

export function chordSymbol(rootPc, quality, key, bassPc) {
  const template = TEMPLATES_BY_QUALITY[quality];
  const rootName = noteNameFromPitchClass(rootPc, key);
  let symbol = `${rootName}${template.suffix}`;
  if (bassPc != null && bassPc !== rootPc) {
    symbol += `/${noteNameFromPitchClass(bassPc, key)}`;
  }
  return symbol;
}

/**
 * Detect the chord formed by a set of notes.
 * @param {number[]} midiNotes - raw MIDI note numbers (or any pitch-bearing numbers)
 * @param {object} [opts]
 * @param {{tonic:string, mode:string}} [opts.key] - current key, used to disambiguate and spell names
 * @param {number} [opts.bassNote] - MIDI note of the lowest-sounding note, for slash-chord labeling
 * @returns {{root:number, quality:string, symbol:string, bass:number|null, alternate:object|null}|null}
 */
export function detectChord(midiNotes, opts = {}) {
  if (!midiNotes || midiNotes.length < 2) return null;
  const { key = null } = opts;
  const bassMidi = opts.bassNote ?? Math.min(...midiNotes);
  const bassPc = pitchClass(bassMidi);
  const pcs = [...new Set(midiNotes.map(pitchClass))];

  const exactMatches = [];
  for (const rootPc of pcs) {
    const intervals = intervalSetFromRoot(pcs, rootPc);
    for (const template of CHORD_TEMPLATES) {
      const templateSet = new Set(template.intervals);
      if (setsEqual(intervals, templateSet)) {
        exactMatches.push({ root: rootPc, quality: template.quality, template });
      }
    }
  }

  let candidates = exactMatches;
  if (candidates.length === 0) {
    // No exact match: allow one extra or one missing note (partial / fingerpicked chords).
    const loose = [];
    for (const rootPc of pcs) {
      const intervals = intervalSetFromRoot(pcs, rootPc);
      for (const template of CHORD_TEMPLATES) {
        const templateSet = new Set(template.intervals);
        const missing = [...templateSet].filter((i) => !intervals.has(i)).length;
        const extra = [...intervals].filter((i) => !templateSet.has(i)).length;
        if (missing + extra === 1) loose.push({ root: rootPc, quality: template.quality, template, penalty: missing + extra });
      }
    }
    candidates = loose;
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => scoreCandidate(b.root, b.template, key, bassPc) - scoreCandidate(a.root, a.template, key, bassPc));

  const best = candidates[0];
  const rest = candidates.slice(1).filter((c, i, arr) => arr.findIndex((o) => o.root === c.root && o.quality === c.quality) === i && !(c.root === best.root && c.quality === best.quality));

  const result = {
    root: best.root,
    quality: best.quality,
    bass: bassPc !== best.root ? bassPc : null,
    symbol: chordSymbol(best.root, best.quality, key, bassPc !== best.root ? bassPc : null),
    alternate: null,
  };

  if (rest.length > 0) {
    const alt = rest[0];
    result.alternate = {
      root: alt.root,
      quality: alt.quality,
      symbol: chordSymbol(alt.root, alt.quality, key, null),
    };
  }

  return result;
}
