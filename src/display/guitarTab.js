import { TEMPLATES_BY_QUALITY } from '../core/chordDetector.js';

// Standard tuning, low to high: E2 A2 D3 G3 B3 E4.
const OPEN_STRING_PCS = [4, 9, 2, 7, 11, 4];
const SEARCH_FRETS = 9;

/**
 * Auto-generates a simple, playable (not necessarily textbook) fretting for
 * a chord on a 6-string guitar in standard tuning. Picks the lowest fret per
 * string that lands on a chord tone; mutes a string if none is found nearby.
 * @returns {{frets:(number|'x')[], startFret:number}}
 */
export function buildFretShape(rootPc, quality) {
  const template = TEMPLATES_BY_QUALITY[quality];
  const chordTones = new Set(template.intervals.map((i) => (rootPc + i) % 12));

  const rawFrets = OPEN_STRING_PCS.map((openPc) => {
    for (let fret = 0; fret <= SEARCH_FRETS; fret++) {
      if (chordTones.has((openPc + fret) % 12)) return fret;
    }
    return 'x';
  });

  const playedFrets = rawFrets.filter((f) => f !== 'x' && f > 0);
  const startFret = playedFrets.length ? Math.max(0, Math.min(...playedFrets) - (Math.min(...playedFrets) > 3 ? 1 : 0)) : 0;

  return { frets: rawFrets, startFret: rawFrets.every((f) => f === 'x' || f <= 4) ? 0 : startFret };
}

/**
 * Renders a basic chord diagram into `container` (an existing DOM element).
 */
export function renderChordDiagram(container, rootPc, quality) {
  const { frets, startFret } = buildFretShape(rootPc, quality);
  const width = 120, height = 140, stringGap = width / 5, fretGap = (height - 20) / 4;

  const svgParts = [];
  for (let s = 0; s < 6; s++) {
    const x = s * stringGap;
    svgParts.push(`<line x1="${x}" y1="20" x2="${x}" y2="${height}" stroke="currentColor" stroke-width="1" opacity="0.5" />`);
  }
  for (let f = 0; f <= 4; f++) {
    const y = 20 + f * fretGap;
    svgParts.push(`<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="currentColor" stroke-width="${f === 0 && startFret === 0 ? 3 : 1}" opacity="0.6" />`);
  }

  frets.forEach((fret, s) => {
    const x = s * stringGap;
    if (fret === 'x') {
      svgParts.push(`<text x="${x}" y="12" text-anchor="middle" font-size="11" fill="currentColor">x</text>`);
      return;
    }
    if (fret === 0) {
      svgParts.push(`<text x="${x}" y="12" text-anchor="middle" font-size="11" fill="currentColor">o</text>`);
      return;
    }
    const relativeFret = fret - startFret;
    const y = 20 + (relativeFret - 0.5) * fretGap;
    svgParts.push(`<circle cx="${x}" cy="${y}" r="7" class="tab-dot" />`);
  });

  const label = startFret > 0 ? `<text x="${width + 4}" y="30" font-size="10" fill="currentColor">${startFret}fr</text>` : '';

  container.innerHTML = `<svg viewBox="0 0 ${width + 24} ${height}" class="tab-diagram">${svgParts.join('')}${label}</svg>`;
}
