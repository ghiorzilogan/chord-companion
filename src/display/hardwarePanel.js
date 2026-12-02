import { noteColorsFor } from './noteColors.js';
import { ScreenParticles } from './screenParticles.js';

/**
 * The on-screen "hardware": a forest-green instrument body with knobs,
 * transport buttons, 8 RGB performance pads, and an embedded screen that
 * fireworks the current chord. Purely a display shell — key logic (voicing,
 * fingering, grey-out) still lives in KeyboardDisplay, mounted into
 * getKeysMount(). Pads and the screen's fireworks both read colour from
 * ../display/noteColors.js, so they're always in sync with each other.
 */
export class HardwarePanel {
  constructor(container) {
    this.container = container;
    this._activeKey = null;
    this._build();
    this.particles = new ScreenParticles(this.screenCanvas);
  }

  _build() {
    this.container.innerHTML = `
      <div class="hw-rack">
        <div class="hw-body">
          <div class="hw-top">
            <div class="hw-knobs">
              ${Array.from({ length: 6 }, (_, i) => `
                <div class="hw-knob" style="--i:${i}"><span class="hw-knob-label">E${i + 1}</span></div>
              `).join('')}
            </div>
            <div class="hw-transport">
              <button class="hw-tbtn" tabindex="-1">⏮</button>
              <button class="hw-tbtn" tabindex="-1">▶</button>
              <button class="hw-tbtn" tabindex="-1">⏭</button>
              <button class="hw-tbtn hw-tbtn-rec" tabindex="-1">●</button>
            </div>
            <div class="hw-screen-bezel">
              <div class="hw-screen-stripe">CHORD</div>
              <div class="hw-screen">
                <canvas class="hw-screen-canvas"></canvas>
                <div class="hw-screen-overlay">
                  <div class="hw-chord-name">—</div>
                  <div class="hw-chord-notes">play something</div>
                </div>
                <div class="hw-screen-glass"></div>
              </div>
            </div>
            <div class="hw-pads">
              ${Array.from({ length: 8 }, (_, i) => `
                <div class="hw-pad" data-pad="${i}"><span class="hw-pad-label">P${i + 1}</span></div>
              `).join('')}
            </div>
          </div>
          <div class="hw-keys-mount"></div>
        </div>
      </div>`;

    this.screenCanvas = this.container.querySelector('.hw-screen-canvas');
    this.chordNameEl = this.container.querySelector('.hw-chord-name');
    this.chordNotesEl = this.container.querySelector('.hw-chord-notes');
    this.padEls = Array.from(this.container.querySelectorAll('.hw-pad'));
    this.keysMount = this.container.querySelector('.hw-keys-mount');
  }

  getKeysMount() {
    return this.keysMount;
  }

  /** @param {{symbol:string, pitchClasses:number[], noteNames?:string[]}|null} chord */
  showChord(chord) {
    if (!chord) {
      this.chordNameEl.textContent = '—';
      this.chordNotesEl.textContent = 'play something';
      this._setPads([]);
      this._activeKey = null;
      return;
    }
    this.chordNameEl.textContent = chord.symbol;
    this.chordNotesEl.textContent = (chord.noteNames || []).join('  ·  ');
    const colors = noteColorsFor(chord.pitchClasses);
    this._setPads(colors);

    const key = `${chord.symbol}:${chord.pitchClasses.join(',')}`;
    if (key !== this._activeKey) {
      this._activeKey = key;
      this.particles.burst(colors);
    }
  }

  _setPads(colors) {
    this.padEls.forEach((el, i) => {
      const color = colors[i];
      if (color) {
        el.style.setProperty('--pad-color', color);
        el.classList.add('hw-pad-active');
      } else {
        el.classList.remove('hw-pad-active');
      }
    });
  }

  destroy() {
    this.particles.stop();
  }
}
