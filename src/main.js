import './style.css';
import { APP_NAME } from './config.js';
import { detectChord, chordToMidiNotes } from './core/chordDetector.js';
import { KeyDetector } from './core/keyDetector.js';
import { getSuggestions } from './core/suggestionEngine.js';
import { chordColor, progressionGradient } from './core/moodColor.js';
import { UnlockTracker } from './core/unlocks.js';
import { Recorder } from './core/recorder.js';
import { previewChord, previewProgression } from './core/pianoSynth.js';
import { keyLabel, pitchClass, noteNameFromPitchClass } from './core/theory.js';
import { MidiInput } from './input/midi.js';
import { GuitarAudioInput } from './input/guitarAudio.js';
import { KeyboardDisplay } from './display/keyboard.js';
import { HardwarePanel } from './display/hardwarePanel.js';
import { renderChordDiagram } from './display/guitarTab.js';
import { Fireworks } from './display/fireworks.js';
import { IntroScene } from './intro/introScene.js';
import favoriteSongs from './data/favoriteSongs.json';

const app = document.getElementById('app');
const fireworks = new Fireworks(document.getElementById('fireworks-canvas'));
let lastFiredChordKey = null;

/** Sprays a burst of dots in the chord's own gradient colours — fires once per newly-played chord, not on every held-note update. */
function fireChordBurst(chord) {
  if (!chord) {
    lastFiredChordKey = null;
    return;
  }
  const key = `${chord.root}:${chord.quality}`;
  if (key === lastFiredChordKey) return;
  lastFiredChordKey = key;
  // Once an instrument is connected the hardware panel's own embedded screen
  // fireworks every chord in its per-note colours — the page-wide burst would just double up.
  if (hardwarePanel) return;
  fireworks.burst(chordColor(chord.quality).stops);
}

const state = {
  screen: 'setup', // setup | idle | recording | keyChoice | askSwitch | chooseChord | suggestions
  inputMode: null, // 'midi' | 'guitar'
  midiDevices: [],
  heldNotes: [],
  liveChord: null,
  recorder: new Recorder(),
  keyDetector: new KeyDetector(),
  unlocks: new UnlockTracker(),
  takeChords: [], // raw chord events from the most recently submitted take
  keyChoiceCandidates: [],
  keyChoiceReturnScreen: 'chooseChord',
  askSwitchInfo: null,
  currentChordIndex: null,
  stayDarkness: 0,
  outDarkness: 0,
  greyOutsideKey: false,
  selectedSuggestion: null,
  progressOpen: false,
  toast: null,
};

let midiInput = null;
let guitarInput = null;
let keyboardDisplay = null;
let keyboardVoicingMemory = [];
let hardwarePanel = null;
let introScene = null;

/** @param {{root:number, quality:string, symbol:string}|null} chord */
function hardwareChordPayload(chord, key) {
  if (!chord) return null;
  const pitchClasses = chordPitchClasses(chord);
  const noteNames = pitchClasses.map((pc) => noteNameFromPitchClass(pc, key));
  return { symbol: chord.symbol, pitchClasses, noteNames };
}

function setState(patch) {
  Object.assign(state, patch);
  render();
}

function showToast(text) {
  state.toast = text;
  const container = app.querySelector('#toast-container');
  if (container) container.innerHTML = `<div class="toast">${text}</div>`;
  else render();

  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    state.toast = null;
    const c = app.querySelector('#toast-container');
    if (c) c.innerHTML = '';
  }, 2200);
}

function registerChordPlayed(notes) {
  const chord = detectChord(notes, {});
  if (!chord) return;
  const { isNew } = state.unlocks.registerPlay(chord.root, chord.quality);
  if (isNew) {
    showToast(`New chord unlocked: ${chord.symbol}`);
    const fab = app.querySelector('#progress-toggle');
    if (fab) fab.textContent = `${state.unlocks.totalUnlocked()}/${state.unlocks.totalPossible()}`;
  }
}

// ---------- MIDI wiring ----------

async function connectMidi() {
  midiInput = new MidiInput({
    onHeldNotesChange: (notes) => {
      state.heldNotes = notes;
      state.liveChord = notes.length >= 2 ? detectChord(notes, { key: state.keyDetector.confirmedKey }) : null;
      fireChordBurst(state.liveChord);
      renderLiveBar();
    },
    onChordEvent: (evt) => {
      registerChordPlayed(evt.notes);
      if (state.recorder.recording) {
        state.recorder.addChordEvent(evt);
        renderRecordingScreen();
      }
    },
    onDevicesChange: (devices) => {
      state.midiDevices = devices;
      // The 3D intro doesn't show a device list and a re-render would reset its
      // animation/camera state mid-flight — only the flat fallback needs this.
      if (state.screen === 'setup' && !introScene) render();
    },
  });
  await midiInput.init();
  setState({ inputMode: 'midi', screen: 'idle' });
}

async function connectGuitar() {
  guitarInput = new GuitarAudioInput({
    onChordWindow: ({ notes, bassNote }) => {
      const evt = { notes, velocities: notes.map(() => 90), startedAt: performance.now(), endedAt: performance.now(), spreadMs: 120, bassNote };
      state.heldNotes = notes;
      state.liveChord = detectChord(notes, { bassNote, key: state.keyDetector.confirmedKey });
      fireChordBurst(state.liveChord);
      registerChordPlayed(notes);
      if (state.recorder.recording) {
        state.recorder.addChordEvent(evt);
        renderRecordingScreen();
      }
      renderLiveBar();
    },
  });
  await guitarInput.init();
  setState({ inputMode: 'guitar', screen: 'idle' });
}

// ---------- Recording flow ----------

function startRecording() {
  state.recorder.start();
  setState({ screen: 'recording' });
}

function exitRecording() {
  state.recorder.discard();
  setState({ screen: 'idle' });
}

function submitRecording() {
  const events = state.recorder.submit();
  if (events.length < 2) {
    showToast('Play at least two chords before submitting.');
    setState({ screen: 'idle' });
    return;
  }

  for (const evt of events) state.keyDetector.addChord(evt.notes);
  const evaluation = state.keyDetector.evaluate();

  state.takeChords = events;

  if (evaluation.status === 'choose_key') {
    setState({ screen: 'keyChoice', keyChoiceCandidates: evaluation.candidates, keyChoiceReturnScreen: 'chooseChord' });
  } else if (evaluation.status === 'ask_switch') {
    setState({ screen: 'askSwitch', askSwitchInfo: evaluation });
  } else {
    setState({ screen: 'chooseChord' });
  }
}

/** Lets you revisit the key choice later (from chooseChord or suggestions) without re-recording anything. */
function openKeyChooser(returnScreen) {
  const { candidates, needsMoreData } = state.keyDetector.guessKey();
  if (needsMoreData) return;
  const confirmed = state.keyDetector.confirmedKey;
  const top = candidates.slice(0, 3);
  if (confirmed && !top.some((c) => c.tonic === confirmed.tonic && c.mode === confirmed.mode)) {
    top.unshift({ ...confirmed, confidence: null });
  }
  setState({ screen: 'keyChoice', keyChoiceCandidates: top, keyChoiceReturnScreen: returnScreen });
}

function chooseKey(key) {
  state.keyDetector.confirmKey(key);
  setState({ screen: state.keyChoiceReturnScreen });
}

function resolveAskSwitch(accept) {
  if (accept) state.keyDetector.confirmKey(state.askSwitchInfo.proposedKey);
  setState({ screen: 'chooseChord', askSwitchInfo: null });
}

function chordForEvent(evt) {
  return detectChord(evt.notes, { key: state.keyDetector.confirmedKey, bassNote: evt.bassNote });
}

function selectLeftOffChord(index) {
  keyboardVoicingMemory = [];
  setState({ currentChordIndex: index, screen: 'suggestions', stayDarkness: 0, outDarkness: 0, selectedSuggestion: null });
}

// ---------- Rendering ----------

function render() {
  if (state.screen === 'setup') return renderSetup();
  if (state.screen === 'idle') return renderIdle();
  if (state.screen === 'recording') return renderRecordingScreen();
  if (state.screen === 'keyChoice') return renderKeyChoice();
  if (state.screen === 'askSwitch') return renderAskSwitch();
  if (state.screen === 'chooseChord') return renderChooseChord();
  if (state.screen === 'suggestions') return renderSuggestions();
}

function shell(innerHtml) {
  app.innerHTML = `
    <div class="app-shell">
      <header class="app-header">
        <h1>${APP_NAME}</h1>
        ${state.inputMode ? `<span class="input-mode-badge">${state.inputMode === 'midi' ? 'Piano / MIDI' : 'Guitar'}</span>` : ''}
      </header>
      ${state.inputMode ? liveChordHtml() : ''}
      ${state.inputMode ? '<div id="hardware-view"></div>' : ''}
      <main>${innerHtml}</main>
      <div id="toast-container">${state.toast ? `<div class="toast">${state.toast}</div>` : ''}</div>
      ${progressModalHtml()}
    </div>
  `;
  attachGlobalListeners();
  mountHardware();
  updateLiveMatchHighlight();
}

/** The hardware panel lives above <main> and persists across every screen once an
 *  instrument is connected — recreated each full shell() render (infrequent: screen
 *  changes and explicit toggles, never per-note), then immediately synced via refreshHardware(). */
function mountHardware() {
  if (!state.inputMode) {
    if (hardwarePanel) {
      hardwarePanel.destroy();
      hardwarePanel = null;
      keyboardDisplay = null;
    }
    return;
  }
  if (hardwarePanel) hardwarePanel.destroy();
  hardwarePanel = new HardwarePanel(app.querySelector('#hardware-view'));
  keyboardDisplay = new KeyboardDisplay(hardwarePanel.getKeysMount());
  keyboardDisplay.previousVoicing = keyboardVoicingMemory;
  keyboardDisplay.setGreyOutsideKey(state.greyOutsideKey);
  refreshHardware();
}

/** Keys, the screen and the pads always track whatever you're actually playing right
 *  now. Once you let go, the suggestions step falls back to the chord you're building
 *  on; every other screen just goes dark until you press something again. */
function refreshHardware() {
  if (!hardwarePanel || !keyboardDisplay) return;
  const key = state.keyDetector.confirmedKey;

  if (state.liveChord) {
    keyboardDisplay.showLiveNotes(state.heldNotes);
    hardwarePanel.showChord(hardwareChordPayload(state.liveChord, key));
    return;
  }
  if (state.heldNotes.length) {
    keyboardDisplay.showLiveNotes(state.heldNotes);
    hardwarePanel.showChord(liveNotesPayload(key));
    return;
  }

  const fallback = fallbackChord();
  if (fallback) {
    keyboardDisplay.showChord({ pitchClasses: chordPitchClasses(fallback), key });
    keyboardVoicingMemory = keyboardDisplay.previousVoicing;
    hardwarePanel.showChord(hardwareChordPayload(fallback, key));
  } else {
    keyboardDisplay.clear();
    hardwarePanel.showChord(null);
  }
}

/** The chord to show on the hardware when nothing is currently held — only the
 *  suggestions step has one (the chord you're building on); everywhere else is null. */
function fallbackChord() {
  if (state.screen !== 'suggestions' || state.currentChordIndex == null) return null;
  const current = chordForEvent(state.takeChords[state.currentChordIndex]);
  return state.selectedSuggestion || current;
}

/** 1+ notes held that don't (yet) resolve to a named chord — still worth lighting up. */
function liveNotesPayload(key) {
  const pcs = [...new Set(state.heldNotes.map(pitchClass))];
  const noteNames = pcs.map((pc) => noteNameFromPitchClass(pc, key));
  return { symbol: '', pitchClasses: pcs, noteNames };
}

function attachGlobalListeners() {
  app.querySelector('#progress-toggle')?.addEventListener('click', () => {
    state.progressOpen = !state.progressOpen;
    render();
  });
  app.querySelector('#progress-close')?.addEventListener('click', () => {
    state.progressOpen = false;
    render();
  });
}

function progressModalHtml() {
  if (!state.progressOpen) {
    return `<button id="progress-toggle" class="progress-fab" title="Chord progress">${state.unlocks.totalUnlocked()}/${state.unlocks.totalPossible()}</button>`;
  }
  const chart = state.unlocks.getChart();
  const rows = chart
    .map(
      (row) => `
      <div class="progress-row">
        <span class="progress-root">${row.root}</span>
        ${row.chords
          .map((c) => `<span class="progress-chip ${c.unlocked ? 'unlocked' : 'locked'}">${c.symbol}</span>`)
          .join('')}
      </div>`
    )
    .join('');
  return `
    <div class="progress-modal">
      <div class="progress-panel">
        <div class="progress-header">
          <strong>Chord progress — ${state.unlocks.totalUnlocked()}/${state.unlocks.totalPossible()}</strong>
          <button id="progress-close">Close</button>
        </div>
        <div class="progress-grid">${rows}</div>
      </div>
    </div>`;
}

/** The very first screen: a full-bleed 3D instrument picker (sand, sunset, a hero
 *  keyboard prop, two clickable figurines). Falls back to the old flat buttons if
 *  WebGL isn't available or the scene fails to build for any reason. */
function renderSetup() {
  app.innerHTML = `<div id="intro-root" class="intro-root"></div>`;
  const container = app.querySelector('#intro-root');
  try {
    introScene = new IntroScene(container, {
      onPick: async (mode) => {
        introScene?.dispose();
        introScene = null;
        try {
          if (mode === 'midi') await connectMidi();
          else await connectGuitar();
        } catch (e) {
          renderSetupFallback(e.message);
        }
      },
    });
  } catch {
    renderSetupFallback();
  }
}

function renderSetupFallback(errorMessage) {
  shell(`
    <section class="panel">
      <h2>Choose your instrument</h2>
      <p class="muted">Piano/MIDI first — it gives exact notes, velocity and timing. Guitar is a best-effort v2.</p>
      <div class="setup-options">
        <button id="use-midi" class="big-button">🎹 Piano / MIDI</button>
        <button id="use-guitar" class="big-button">🎸 Guitar (v2)</button>
      </div>
      <div id="setup-status" class="muted">${errorMessage || ''}</div>
    </section>
  `);
  app.querySelector('#use-midi').addEventListener('click', async () => {
    try {
      await connectMidi();
    } catch (e) {
      app.querySelector('#setup-status').textContent = e.message;
    }
  });
  app.querySelector('#use-guitar').addEventListener('click', async () => {
    try {
      await connectGuitar();
    } catch (e) {
      app.querySelector('#setup-status').textContent = e.message;
    }
  });
}

function liveChordHtml() {
  return `
    <div class="live-bar">
      <span class="live-label">You're playing</span>
      <span class="live-chord">${state.liveChord ? state.liveChord.symbol : state.heldNotes.length ? '…' : '—'}</span>
    </div>`;
}

function renderLiveBar() {
  const bar = app.querySelector('.live-chord');
  if (bar) bar.textContent = state.liveChord ? state.liveChord.symbol : state.heldNotes.length ? '…' : '—';
  updateLiveMatchHighlight();
  refreshHardware();
}

/** While browsing suggestions, highlight the card that matches what's currently being played. */
function updateLiveMatchHighlight() {
  if (state.screen !== 'suggestions') return;
  const match = state.liveChord;
  app.querySelectorAll('.suggestion-card').forEach((el) => {
    const isMatch = !!match && Number(el.dataset.root) === match.root && el.dataset.quality === match.quality;
    el.classList.toggle('card-live-match', isMatch);
  });
}

function renderIdle() {
  shell(`
    <section class="panel center">
      <h2>Ready when you are</h2>
      <p class="muted">Play an idea of at least two chords, then Submit.</p>
      <button id="record-btn" class="big-button record">● Record</button>
    </section>
  `);
  app.querySelector('#record-btn').addEventListener('click', startRecording);
}

function renderRecordingScreen() {
  const count = state.recorder.events.length;
  if (app.querySelector('.recording-screen')) {
    updateRecordingScreen(count);
    return;
  }
  shell(`
    <section class="panel center recording-screen">
      <h2 class="recording-pulse">● Recording</h2>
      <div class="level-meter">${Array.from({ length: 12 }, (_, i) => `<span class="bar" data-i="${i}"></span>`).join('')}</div>
      <p class="muted" id="chord-count">${count} chord${count === 1 ? '' : 's'} captured</p>
      <div class="button-row">
        <button id="exit-btn" class="big-button secondary">Exit / Redo</button>
        <button id="submit-btn" class="big-button" ${count < 2 ? 'disabled' : ''}>Submit</button>
      </div>
    </section>
  `);
  bindRecordingButtons();
  animateLevelMeter();
}

function updateRecordingScreen(count) {
  const el = app.querySelector('#chord-count');
  if (el) el.textContent = `${count} chord${count === 1 ? '' : 's'} captured`;
  const btn = app.querySelector('#submit-btn');
  if (btn) btn.disabled = count < 2;
}

function bindRecordingButtons() {
  app.querySelector('#exit-btn').addEventListener('click', exitRecording);
  app.querySelector('#submit-btn').addEventListener('click', submitRecording);
}

function animateLevelMeter() {
  const bars = app.querySelectorAll('.level-meter .bar');
  if (!bars.length) return;
  let raf;
  const tick = () => {
    if (!app.querySelector('.recording-screen')) {
      cancelAnimationFrame(raf);
      return;
    }
    const activity = state.heldNotes.length ? 0.4 + Math.random() * 0.6 : Math.random() * 0.15;
    bars.forEach((bar, i) => {
      const h = Math.max(4, activity * 100 * (0.6 + Math.sin(i + Date.now() / 150) * 0.3));
      bar.style.height = `${h}%`;
    });
    raf = requestAnimationFrame(tick);
  };
  tick();
}

function renderKeyChoice() {
  const canCancel = !!state.keyDetector.confirmedKey;
  shell(`
    <section class="panel center">
      <h2>${canCancel ? 'Change key' : 'More than one key fits'}</h2>
      <p class="muted">Pick the one that sounds right.</p>
      <div class="key-options">
        ${state.keyChoiceCandidates
          .map(
            (c, i) =>
              `<button class="big-button secondary" data-i="${i}">${keyLabel(c)} ${c.confidence != null ? `<span class="muted">(${Math.round(c.confidence * 100)}%)</span>` : '<span class="muted">(current)</span>'}</button>`
          )
          .join('')}
      </div>
      ${canCancel ? `<button id="cancel-key-change" class="link-button">cancel, keep ${keyLabel(state.keyDetector.confirmedKey)}</button>` : ''}
    </section>
  `);
  app.querySelectorAll('.key-options button').forEach((btn) =>
    btn.addEventListener('click', () => chooseKey(state.keyChoiceCandidates[Number(btn.dataset.i)]))
  );
  app.querySelector('#cancel-key-change')?.addEventListener('click', () => setState({ screen: state.keyChoiceReturnScreen }));
}

function renderAskSwitch() {
  const { currentKey, proposedKey } = state.askSwitchInfo;
  shell(`
    <section class="panel center">
      <h2>Switch to ${keyLabel(proposedKey)}?</h2>
      <p class="muted">You've been in ${keyLabel(currentKey)}. This take leans toward a different key — might just be a wrong note.</p>
      <div class="button-row">
        <button id="stay-key" class="big-button secondary">Stay in ${keyLabel(currentKey)}</button>
        <button id="switch-key" class="big-button">Switch to ${keyLabel(proposedKey)}</button>
      </div>
    </section>
  `);
  app.querySelector('#stay-key').addEventListener('click', () => resolveAskSwitch(false));
  app.querySelector('#switch-key').addEventListener('click', () => resolveAskSwitch(true));
}

function renderChooseChord() {
  const key = state.keyDetector.confirmedKey;
  const chords = state.takeChords.map(chordForEvent);
  const gradient = progressionGradient(
    state.takeChords.map((c, i) => ({ quality: chords[i]?.quality || 'maj', playStyle: { velocity: avg(c.velocities), spreadMs: c.spreadMs } }))
  );
  shell(`
    <section class="panel">
      <div class="step-title">
        <h2>Step 1 of 2 — pick where you left off</h2>
      </div>
      <p class="key-status">Key: <strong>${keyLabel(key)}</strong> <button id="change-key" class="link-button inline">change</button></p>
      <p class="muted">Here's everything you just played, in order. The painted bar below shows each chord's own colour and how hard/soft you played it.</p>
      <div class="progression-painting" style="background:${gradient}"></div>
      <p class="instruction">Tap the chord you want to build on — usually the last one you played.</p>
      <div class="chord-chips">
        ${state.takeChords
          .map(
            (c, i) =>
              `<button class="chord-chip" data-i="${i}" ${chords[i] ? '' : 'disabled'} style="--chip-gradient:${chordColor(chords[i]?.quality || 'maj', { velocity: avg(c.velocities), spreadMs: c.spreadMs }).gradientCss}">
                <span class="chip-index">${i + 1}</span>
                <span class="chip-symbol">${chords[i] ? chords[i].symbol : '?'}</span>
              </button>`
          )
          .join('')}
      </div>
    </section>
  `);
  app.querySelectorAll('.chord-chip').forEach((btn) =>
    btn.addEventListener('click', () => selectLeftOffChord(Number(btn.dataset.i)))
  );
  app.querySelector('#change-key').addEventListener('click', () => openKeyChooser('chooseChord'));
}

function avg(arr) {
  return arr && arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 90;
}

function renderSuggestions() {
  const key = state.keyDetector.confirmedKey;
  const current = chordForEvent(state.takeChords[state.currentChordIndex]);
  const suggestions = getSuggestions(key, current, { stayDarkness: state.stayDarkness, outDarkness: state.outDarkness });

  shell(`
    <section class="panel">
      <div class="step-title">
        <button id="back-to-chords" class="back-button">← change starting chord</button>
        <h2>Step 2 of 2 — what to play next</h2>
      </div>
      <p class="key-status">You're on <strong>${current.symbol}</strong>, in <strong>${keyLabel(key)}</strong> <button id="change-key" class="link-button inline">change key</button></p>

      <label class="grey-toggle"><input type="checkbox" id="grey-toggle" ${state.greyOutsideKey ? 'checked' : ''}/> grey out notes outside the key</label>

      <div class="lanes">
        ${laneHtml(
          'stay',
          'Stay in key',
          'Keep developing the idea — these all belong to the key.',
          suggestions.stay,
          state.stayDarkness
        )}
        ${laneHtml(
          'out',
          'Step out and come back',
          'A detour outside the key, with a short path back home.',
          suggestions.out,
          state.outDarkness
        )}
      </div>

      ${favoriteSongsHtml(key)}
    </section>
  `);

  bindSuggestionsListeners(suggestions, key);
}

function chordPitchClasses(chord) {
  const notes = chordToMidiNotes(chord.root, chord.quality);
  return notes.map(pitchClass);
}

function laneHtml(type, title, subtitle, cards, darkness) {
  return `
    <div class="lane lane-${type}">
      <div class="lane-header">
        <div>
          <h3>${title}</h3>
          <p class="lane-subtitle muted">${subtitle}</p>
        </div>
        <div class="darkness-toggle">
          <button data-lane="${type}" data-dir="-1" class="${darkness < 0 ? 'active' : ''}">darker</button>
          <button data-lane="${type}" data-dir="0" class="${darkness === 0 ? 'active' : ''}">neutral</button>
          <button data-lane="${type}" data-dir="1" class="${darkness > 0 ? 'active' : ''}">brighter</button>
        </div>
      </div>
      <div class="lane-cards">
        ${cards
          .map((card, i) => {
            const isSelected = state.selectedSuggestion && state.selectedSuggestion.root === card.chord.root && state.selectedSuggestion.quality === card.chord.quality;
            const color = chordColor(card.chord.quality);
            return `
          <div class="suggestion-card${isSelected ? ' selected' : ''}" data-lane="${type}" data-i="${i}" data-root="${card.chord.root}" data-quality="${card.chord.quality}">
            <div class="card-swatch" style="background:${color.gradientCss}"></div>
            <div class="card-body">
              <div class="card-top">
                <span class="card-chord">${card.chord.symbol}</span>
                <button class="preview-btn" data-lane="${type}" data-i="${i}" title="Preview">▶</button>
              </div>
              <div class="card-path">then <span class="path-chips">${card.path.map((p) => `<span class="path-chip">${p.symbol}</span>`).join('')}</span></div>
              <div class="card-label muted">${card.label}</div>
              <div class="card-match-badge">👈 you're playing this</div>
            </div>
          </div>`;
          })
          .join('') || '<p class="muted">Nothing here at this setting — try a different brightness.</p>'}
      </div>
    </div>`;
}

function favoriteSongsHtml(key) {
  const label = keyLabel(key);
  const matches = favoriteSongs.filter((s) => s.key === label && s.song);
  return `
    <div class="favorites panel-sub">
      <h3>Favourite songs in ${label}</h3>
      ${
        matches.length
          ? `<ul>${matches.map((s) => `<li>${s.song} — ${s.artist}</li>`).join('')}</ul>`
          : `<p class="muted">Add some in <code>src/data/favoriteSongs.json</code> to hear a direction in your head.</p>`
      }
    </div>`;
}

function bindSuggestionsListeners(suggestions, key) {
  app.querySelector('#back-to-chords').addEventListener('click', () => setState({ screen: 'chooseChord' }));
  app.querySelector('#change-key').addEventListener('click', () => openKeyChooser('suggestions'));
  app.querySelector('#grey-toggle').addEventListener('change', (e) => setState({ greyOutsideKey: e.target.checked }));

  app.querySelectorAll('.darkness-toggle button').forEach((btn) =>
    btn.addEventListener('click', () => {
      const lane = btn.dataset.lane;
      const dir = Number(btn.dataset.dir);
      if (lane === 'stay') setState({ stayDarkness: dir });
      else setState({ outDarkness: dir });
    })
  );

  app.querySelectorAll('.suggestion-card').forEach((cardEl) =>
    cardEl.addEventListener('click', (e) => {
      if (e.target.classList.contains('preview-btn')) return;
      const lane = cardEl.dataset.lane;
      const i = Number(cardEl.dataset.i);
      const card = suggestions[lane][i];
      setState({ selectedSuggestion: card.chord });
    })
  );

  app.querySelectorAll('.preview-btn').forEach((btn) =>
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const lane = btn.dataset.lane;
      const i = Number(btn.dataset.i);
      const card = suggestions[lane][i];
      const sequence = [chordToMidiNotes(card.chord.root, card.chord.quality), ...card.path.map((p) => chordToMidiNotes(p.root, p.quality))];
      previewProgression(sequence);
      fireworks.burst(chordColor(card.chord.quality).stops);
      card.path.forEach((p, idx) => setTimeout(() => fireworks.burst(chordColor(p.quality).stops), (idx + 1) * 1050));
    })
  );

  if (state.inputMode === 'guitar') {
    const current = chordForEvent(state.takeChords[state.currentChordIndex]);
    const shown = state.selectedSuggestion || current;
    const tabContainer = document.createElement('div');
    tabContainer.className = 'tab-view';
    renderChordDiagram(tabContainer, shown.root, shown.quality);
    app.querySelector('.lanes').insertAdjacentElement('beforebegin', tabContainer);
  }
}

render();

