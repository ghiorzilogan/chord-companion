import { SHARP_NAMES } from './theory.js';
import { CHORD_TEMPLATES } from './chordDetector.js';

const STORAGE_KEY = 'chordCompanion.unlockedChords';

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function save(set) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
}

export class UnlockTracker {
  constructor() {
    this.unlocked = load();
  }

  /** @returns {{key:string, isNew:boolean}} */
  registerPlay(rootPc, quality) {
    const key = `${rootPc}:${quality}`;
    const isNew = !this.unlocked.has(key);
    if (isNew) {
      this.unlocked.add(key);
      save(this.unlocked);
    }
    return { key, isNew };
  }

  isLocked(rootPc, quality) {
    return !this.unlocked.has(`${rootPc}:${quality}`);
  }

  /** Full chromatic x quality chart with locked/unlocked status, for the progress view. */
  getChart() {
    return SHARP_NAMES.map((name, rootPc) => ({
      root: name,
      rootPc,
      chords: CHORD_TEMPLATES.map((t) => ({
        quality: t.quality,
        symbol: `${name}${t.suffix}`,
        unlocked: this.unlocked.has(`${rootPc}:${t.quality}`),
      })),
    }));
  }

  totalUnlocked() {
    return this.unlocked.size;
  }

  totalPossible() {
    return SHARP_NAMES.length * CHORD_TEMPLATES.length;
  }
}
