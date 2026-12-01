export const MOOD_LANES = [
  {
    id: 'uplifting',
    name: 'Uplifting',
    feeling: "Airy, wholesome, youthful, everything's perfect",
    gradient: ['#bfe3ff', '#fff3b0'],
  },
  {
    id: 'hard-but-hopeful',
    name: 'Hard but hopeful',
    feeling: "Things are hard, but we'll get through it",
    gradient: ['#39506e', '#7fa8c9'],
  },
  {
    id: 'hopeless',
    name: 'Hopeless',
    feeling: 'Where do we go from here?',
    gradient: ['#0c1b2e', '#1c3350'],
  },
];

// Base hue/lightness per chord quality: major brighter, minor sadder, sus/7th airier, diminished tense.
const QUALITY_COLOR = {
  maj: { h: 50, s: 70, l: 70 },
  min: { h: 220, s: 55, l: 35 },
  '7': { h: 195, s: 70, l: 65 },
  maj7: { h: 55, s: 65, l: 75 },
  min7: { h: 225, s: 50, l: 40 },
  m7b5: { h: 250, s: 55, l: 25 },
  dim: { h: 260, s: 60, l: 20 },
  dim7: { h: 265, s: 60, l: 18 },
  aug: { h: 30, s: 75, l: 55 },
  '6': { h: 190, s: 60, l: 68 },
  min6: { h: 215, s: 50, l: 42 },
  sus2: { h: 200, s: 60, l: 72 },
  sus4: { h: 200, s: 60, l: 70 },
  add9: { h: 205, s: 60, l: 74 },
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * @param {string} quality
 * @param {{velocity?:number, spreadMs?:number}} [playStyle] velocity 0-127, spreadMs = time between first and last note-on
 */
// The two moods a chord's own colour gets pulled toward depending on how it
// was played, independent of its base chord-type hue.
const BRUISED = { h: 222, s: 45, l: 28 }; // soft + rolled/arpeggiated
const BRIGHT = { h: 46, s: 85, l: 78 }; // hard + all at once

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function chordColor(quality, playStyle = {}) {
  const base = QUALITY_COLOR[quality] || QUALITY_COLOR.maj;
  const { velocity = 90, spreadMs = 0 } = playStyle;

  const hardness = clamp((velocity - 40) / 87, 0, 1); // 0 = soft, 1 = hard
  const rolled = clamp(spreadMs / 250, 0, 1); // 0 = all at once, 1 = rolled/arpeggiated

  // Soft + rolled -> pull toward bruised/sad blue; hard + together -> pull toward bright blue/yellow.
  const bruisedPull = clamp(rolled - hardness, 0, 1) * 0.65;
  const brightPull = clamp(hardness - rolled, 0, 1) * 0.65;

  const h = lerp(lerp(base.h, BRUISED.h, bruisedPull), BRIGHT.h, brightPull);
  const s = lerp(lerp(base.s, BRUISED.s, bruisedPull), BRIGHT.s, brightPull);
  const l = lerp(lerp(base.l, BRUISED.l, bruisedPull), BRIGHT.l, brightPull);

  const rh = Math.round(h), rs = clamp(Math.round(s), 0, 100), rl = clamp(Math.round(l), 10, 92);
  return { h: rh, s: rs, l: rl, css: `hsl(${rh}, ${rs}%, ${rl}%)` };
}

/**
 * Build a CSS gradient where each chord keeps its own flat colour in its own
 * segment, rather than blending into the next one.
 * @param {Array<{quality:string, playStyle?:object}>} chords
 */
export function progressionGradient(chords) {
  if (!chords.length) return 'transparent';
  const stops = [];
  const segment = 100 / chords.length;
  chords.forEach((c, i) => {
    const color = chordColor(c.quality, c.playStyle).css;
    const start = i * segment;
    const end = (i + 1) * segment;
    stops.push(`${color} ${start}%`, `${color} ${end}%`);
  });
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

export function moodLaneForKeyAndDarkness(darkness) {
  if (darkness > 0) return MOOD_LANES[0];
  if (darkness < 0) return MOOD_LANES[2];
  return MOOD_LANES[1];
}
