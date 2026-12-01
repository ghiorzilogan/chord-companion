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

// Each quality gets its own two-stop gradient rather than one flat hue, so a
// chord has a little internal motion to it. The system reads left-to-right
// as a mood spectrum: warm/bright (maj, 6, add9) -> open/airy (sus, 7,
// maj7) -> blue/sad (min family) -> dark/tense (half-dim, dim) - with
// augmented as the one deliberate odd-one-out (a warm-to-magenta jolt,
// since it's the chord that sounds "wrong" in a good way).
const QUALITY_GRADIENT = {
  maj: [{ h: 48, s: 75, l: 72 }, { h: 206, s: 68, l: 78 }], // sunrise gold into sky blue
  maj7: [{ h: 206, s: 55, l: 85 }, { h: 265, s: 42, l: 87 }], // pale sky into soft lavender, dreamy
  '6': [{ h: 45, s: 68, l: 80 }, { h: 190, s: 52, l: 76 }], // honeyed, jazzy warmth with an airy edge
  add9: [{ h: 210, s: 58, l: 83 }, { h: 280, s: 42, l: 86 }], // periwinkle sparkle
  sus2: [{ h: 195, s: 52, l: 85 }, { h: 160, s: 38, l: 82 }], // wide open interval, icy mint
  sus4: [{ h: 195, s: 52, l: 78 }, { h: 140, s: 42, l: 74 }], // open but leaning, wants to resolve
  '7': [{ h: 190, s: 62, l: 68 }, { h: 18, s: 68, l: 66 }], // airy cyan pulling toward a warm resolution
  min: [{ h: 225, s: 42, l: 46 }, { h: 252, s: 35, l: 25 }], // steel blue into deep indigo
  min7: [{ h: 215, s: 38, l: 55 }, { h: 233, s: 30, l: 36 }], // gentler sadness than a plain minor
  min6: [{ h: 268, s: 28, l: 55 }, { h: 220, s: 33, l: 36 }], // bittersweet, dusty mauve-blue
  m7b5: [{ h: 250, s: 33, l: 36 }, { h: 283, s: 30, l: 20 }], // unsettled, half-diminished
  dim: [{ h: 350, s: 38, l: 30 }, { h: 263, s: 33, l: 16 }], // dark with a red tension edge
  dim7: [{ h: 278, s: 32, l: 16 }, { h: 250, s: 20, l: 6 }], // maximal tension, nearly black
  aug: [{ h: 18, s: 78, l: 66 }, { h: 318, s: 62, l: 64 }], // the odd one out: warm coral into magenta
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// The two moods a chord's own colour gets pulled toward depending on how it
// was played, independent of its base chord-type hue.
const BRUISED = { h: 222, s: 45, l: 28 }; // soft + rolled/arpeggiated
const BRIGHT = { h: 46, s: 85, l: 78 }; // hard + all at once

function shiftStop(stop, bruisedPull, brightPull) {
  const h = lerp(lerp(stop.h, BRUISED.h, bruisedPull), BRIGHT.h, brightPull);
  const s = lerp(lerp(stop.s, BRUISED.s, bruisedPull), BRIGHT.s, brightPull);
  const l = lerp(lerp(stop.l, BRUISED.l, bruisedPull), BRIGHT.l, brightPull);
  return { h: Math.round(h), s: clamp(Math.round(s), 0, 100), l: clamp(Math.round(l), 10, 92) };
}

/**
 * @param {string} quality
 * @param {{velocity?:number, spreadMs?:number}} [playStyle] velocity 0-127, spreadMs = time between first and last note-on
 * @returns {{h:number, s:number, l:number, css:string, css2:string, gradientCss:string, stops:string[]}}
 */
export function chordColor(quality, playStyle = {}) {
  const [stopA, stopB] = QUALITY_GRADIENT[quality] || QUALITY_GRADIENT.maj;
  const { velocity = 90, spreadMs = 0 } = playStyle;

  const hardness = clamp((velocity - 40) / 87, 0, 1); // 0 = soft, 1 = hard
  const rolled = clamp(spreadMs / 250, 0, 1); // 0 = all at once, 1 = rolled/arpeggiated

  // Soft + rolled -> pull toward bruised/sad blue; hard + together -> pull toward bright blue/yellow.
  const bruisedPull = clamp(rolled - hardness, 0, 1) * 0.55;
  const brightPull = clamp(hardness - rolled, 0, 1) * 0.55;

  const a = shiftStop(stopA, bruisedPull, brightPull);
  const b = shiftStop(stopB, bruisedPull, brightPull);
  const cssA = `hsl(${a.h}, ${a.s}%, ${a.l}%)`;
  const cssB = `hsl(${b.h}, ${b.s}%, ${b.l}%)`;

  return {
    h: a.h,
    s: a.s,
    l: a.l,
    css: cssA,
    css2: cssB,
    gradientCss: `linear-gradient(135deg, ${cssA}, ${cssB})`,
    stops: [cssA, cssB],
  };
}

/**
 * Build a CSS gradient where each chord shows its own two-tone gradient in
 * its own segment, with a hard seam between chords rather than blending
 * into the next one's colours.
 * @param {Array<{quality:string, playStyle?:object}>} chords
 */
export function progressionGradient(chords) {
  if (!chords.length) return 'transparent';
  const stops = [];
  const segment = 100 / chords.length;
  chords.forEach((c, i) => {
    const [colorA, colorB] = chordColor(c.quality, c.playStyle).stops;
    const start = i * segment;
    const end = (i + 1) * segment;
    stops.push(`${colorA} ${start}%`, `${colorB} ${end}%`);
  });
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

export function moodLaneForKeyAndDarkness(darkness) {
  if (darkness > 0) return MOOD_LANES[0];
  if (darkness < 0) return MOOD_LANES[2];
  return MOOD_LANES[1];
}
