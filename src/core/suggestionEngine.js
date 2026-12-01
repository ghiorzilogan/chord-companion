import { noteNameToPitchClass, scaleStepsFor } from './theory.js';
import { chordSymbol } from './chordDetector.js';

const MAJOR_DEGREES = [
  { roman: 'I', triad: 'maj', seventh: 'maj7' },
  { roman: 'ii', triad: 'min', seventh: 'min7' },
  { roman: 'iii', triad: 'min', seventh: 'min7' },
  { roman: 'IV', triad: 'maj', seventh: 'maj7' },
  { roman: 'V', triad: 'maj', seventh: '7' },
  { roman: 'vi', triad: 'min', seventh: 'min7' },
  { roman: 'vii', triad: 'dim', seventh: 'm7b5' },
];

const MINOR_DEGREES = [
  { roman: 'i', triad: 'min', seventh: 'min7' },
  { roman: 'ii', triad: 'dim', seventh: 'm7b5' },
  { roman: 'III', triad: 'maj', seventh: 'maj7' },
  { roman: 'iv', triad: 'min', seventh: 'min7' },
  { roman: 'v', triad: 'min', seventh: 'min7' },
  { roman: 'VI', triad: 'maj', seventh: 'maj7' },
  { roman: 'VII', triad: 'maj', seventh: '7' },
];

const NEXT_DEGREE_MAJOR = {
  0: [3, 4, 5, 1], 1: [4, 6, 3], 2: [5, 3, 1], 3: [4, 0, 1, 6],
  4: [0, 5, 3], 5: [3, 4, 1, 2], 6: [0, 2],
};
const NEXT_DEGREE_MINOR = {
  0: [3, 4, 5, 6], 1: [4, 6], 2: [5, 3], 3: [4, 0, 6],
  4: [0, 5], 5: [6, 3, 0], 6: [0, 2],
};

function degreeTable(mode) {
  return mode === 'minor' ? MINOR_DEGREES : MAJOR_DEGREES;
}
function nextTable(mode) {
  return mode === 'minor' ? NEXT_DEGREE_MINOR : NEXT_DEGREE_MAJOR;
}

function degreeChord(key, degreeIndex, useSeventh) {
  const steps = scaleStepsFor(key.mode);
  const tonicPc = noteNameToPitchClass(key.tonic);
  const table = degreeTable(key.mode);
  const root = (tonicPc + steps[degreeIndex]) % 12;
  const quality = useSeventh ? table[degreeIndex].seventh : table[degreeIndex].triad;
  return { root, quality, roman: table[degreeIndex].roman, degreeIndex };
}

function findDegreeForRoot(key, rootPc) {
  const steps = scaleStepsFor(key.mode);
  const tonicPc = noteNameToPitchClass(key.tonic);
  for (let i = 0; i < steps.length; i++) {
    if ((tonicPc + steps[i]) % 12 === rootPc) return i;
  }
  return null;
}

function toCard(chord, key, laneType, pathDegrees, label, brightness) {
  const path = pathDegrees.map((c) => ({
    root: c.root,
    quality: c.quality,
    symbol: chordSymbol(c.root, c.quality, key),
  }));
  return {
    laneType,
    label,
    brightness,
    chord: { root: chord.root, quality: chord.quality, symbol: chordSymbol(chord.root, chord.quality, key) },
    path,
  };
}

function buildStayInKey(key, fromDegreeIndex, darkness) {
  const table = degreeTable(key.mode);
  const nexts = nextTable(key.mode)[fromDegreeIndex] ?? [];
  const cards = [];
  for (const degreeIndex of nexts) {
    const chord = degreeChord(key, degreeIndex, false);
    const followUps = nextTable(key.mode)[degreeIndex] ?? [0];
    const followDegree = followUps[0] ?? 0;
    const follow = degreeChord(key, followDegree, false);
    const isMinorish = chord.quality.includes('min') || chord.quality === 'dim' || chord.quality === 'm7b5';
    if (darkness < 0 && !isMinorish) continue;
    if (darkness > 0 && isMinorish) continue;
    cards.push(toCard(chord, key, 'stay', [follow], `${table[degreeIndex].roman}`, darkness));
  }
  return cards;
}

function secondaryDominantsFor(key, fromDegreeIndex) {
  const cards = [];
  const targets = (nextTable(key.mode)[fromDegreeIndex] ?? []).filter((d) => d !== 4 && d !== 6);
  for (const targetDegree of targets) {
    const target = degreeChord(key, targetDegree, false);
    const domRoot = (target.root + 7) % 12;
    const dom = { root: domRoot, quality: '7' };
    cards.push(toCard(dom, key, 'out', [target], `V7/${degreeTable(key.mode)[targetDegree].roman}`, 1));
  }
  return cards;
}

function borrowedChordsFor(key, darkness) {
  const tonicPc = noteNameToPitchClass(key.tonic);
  const cards = [];
  if (key.mode === 'major') {
    // Borrow from the parallel minor: darker colour, step out then resolve back to IV or I.
    const borrow = [
      { root: (tonicPc + 5) % 12, quality: 'min', roman: 'iv' },
      { root: (tonicPc + 8) % 12, quality: 'maj', roman: 'bVI' },
      { root: (tonicPc + 10) % 12, quality: 'maj', roman: 'bVII' },
    ];
    for (const b of borrow) {
      const home = degreeChord(key, 0, false);
      cards.push(toCard(b, key, 'out', [degreeChord(key, 3, false), home], b.roman, -1));
    }
  } else {
    // Borrow from the parallel major: brighter colour, step out then resolve back to i.
    const borrow = [
      { root: (tonicPc + 5) % 12, quality: 'maj', roman: 'IV' },
      { root: (tonicPc + 9) % 12, quality: 'min', roman: 'vi' },
      { root: (tonicPc + 11) % 12, quality: 'dim', roman: 'vii' },
    ];
    for (const b of borrow) {
      const home = degreeChord(key, 0, false);
      cards.push(toCard(b, key, 'out', [degreeChord(key, 4, false), home], b.roman, 1));
    }
  }
  return cards;
}

function chromaticMediants(fromChord, key) {
  const jumps = [3, 4, -3, -4, 8, 9];
  const home = degreeChord(key, 0, false);
  return jumps.map((semi) => {
    const root = ((fromChord.root + semi) % 12 + 12) % 12;
    const chord = { root, quality: 'maj' };
    return toCard(chord, key, 'out', [home], 'chromatic jump', 1);
  });
}

/**
 * @param {{tonic:string, mode:string}} key
 * @param {{root:number, quality:string}} currentChord
 * @param {{stayDarkness?:number, outDarkness?:number}} [opts] darkness in [-1,0,1], negative = darker, positive = brighter
 */
export function getSuggestions(key, currentChord, opts = {}) {
  const { stayDarkness = 0, outDarkness = 0 } = opts;
  const fromDegree = findDegreeForRoot(key, currentChord.root) ?? 0;

  const stayLane = buildStayInKey(key, fromDegree, stayDarkness);

  let outLane = [
    ...secondaryDominantsFor(key, fromDegree),
    ...borrowedChordsFor(key, outDarkness),
  ];
  if (outDarkness > 0) {
    outLane = [...outLane, ...chromaticMediants(currentChord, key)];
  }

  return {
    stay: dedupe(stayLane),
    out: dedupe(outLane),
  };
}

function dedupe(cards) {
  const seen = new Set();
  return cards.filter((c) => {
    const key = `${c.chord.symbol}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export { degreeChord, findDegreeForRoot, degreeTable };
