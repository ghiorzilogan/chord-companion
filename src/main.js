import './style.css';
import { APP_NAME } from './config.js';
import { detectChord, chordToMidiNotes } from './core/chordDetector.js';
import { KeyDetector } from './core/keyDetector.js';
import { getSuggestions } from './core/suggestionEngine.js';
import { chordColor, progressionGradient } from './core/moodColor.js';
import { UnlockTracker } from './core/unlocks.js';
import { Recorder } from './core/recorder.js';
import { previewChord, previewProgression } from './core/pianoSynth.js';
import { keyLabel, pitchClass } from './core/theory.js';
import { MidiInput } from './input/midi.js';
import { GuitarAudioInput } from './input/guitarAudio.js';
import { KeyboardDisplay } from './display/keyboard.js';
import { renderChordDiagram } from './display/guitarTab.js';
import favoriteSongs from './data/favoriteSongs.json';

const app = document.getElementById('app');

const state = {
  screen: 'setup', // setup | idle | recording | keyChoice | askSwitch | chooseChord | suggestions
  inputMode: null, // 'midi' | 'guitar'
  midiDevices: [],
  heldNotes: [],
  liveChord: null,
  recorder: new Recorder(),
  keyDetector: new KeyDetector(),
  unlocks: new UnlockTracker(),
  takeChords: [], // chords detected from the most recently submitted take
  keyChoiceCandidates: [],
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
      state.liveChord = notes.length >= 2 ? detectChord(notes, {}) : null;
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
      if (state.screen === 'setup') render();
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
      state.liveChord = detectChord(notes, { bassNote });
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

  state.takeChords = events.map((evt) => ({ ...evt, raw: detectChord(evt.notes, { bassNote: evt.bassNote }) }));

  if (evaluation.status === 'choose_key') {
    setState({ screen: 'keyChoice', keyChoiceCandidates: evaluation.candidates });
  } else if (evaluation.status === 'ask_switch') {
    setState({ screen: 'askSwitch', askSwitchInfo: evaluation });
  } else {
    setState({ screen: 'chooseChord' });
  }
}

function chooseKey(key) {
  state.keyDetector.confirmKey(key);
  setState({ screen: 'chooseChord' });
}

function resolveAskSwitch(accept) {
  if (accept) state.keyDetector.confirmKey(state.askSwitchInfo.proposedKey);
  setState({ screen: 'chooseChord', askSwitchInfo: null });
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
      <main>${innerHtml}</main>
      <div id="toast-container">${state.toast ? `<div class="toast">${state.toast}</div>` : ''}</div>
      ${progressModalHtml()}
    </div>
  `;
  attachGlobalListeners();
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

function renderSetup() {
  shell(`
    <section class="panel">
      <h2>Choose your instrument</h2>
      <p class="muted">Piano/MIDI first — it gives exact notes, velocity and timing. Guitar is a best-effort v2.</p>
      <div class="setup-options">
        <button id="use-midi" class="big-button">🎹 Piano / MIDI</button>
        <button id="use-guitar" class="big-button">🎸 Guitar (v2)</button>
      </div>
      <div id="setup-status" class="muted"></div>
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
      <span class="live-label">Now playing</span>
      <span class="live-chord">${state.liveChord ? state.liveChord.symbol : (state.heldNotes.length ? '…' : '—')}</span>
    </div>`;
}

function renderLiveBar() {
  const bar = app.querySelector('.live-chord');
  if (bar) bar.textContent = state.liveChord ? state.liveChord.symbol : state.heldNotes.length ? '…' : '—';
}

function renderIdle() {
  shell(`
    ${liveChordHtml()}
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
    ${liveChordHtml()}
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
  shell(`
    <section class="panel center">
      <h2>More than one key fits</h2>
      <p class="muted">Pick the one that sounds right.</p>
      <div class="key-options">
        ${state.keyChoiceCandidates
          .map((c, i) => `<button class="big-button secondary" data-i="${i}">${keyLabel(c)} <span class="muted">(${Math.round(c.confidence * 100)}%)</span></button>`)
          .join('')}
      </div>
    </section>
  `);
  app.querySelectorAll('.key-options button').forEach((btn) =>
    btn.addEventListener('click', () => chooseKey(state.keyChoiceCandidates[Number(btn.dataset.i)]))
  );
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
  const gradient = progressionGradient(
    state.takeChords.map((c) => ({ quality: c.raw?.quality || 'maj', playStyle: { velocity: avg(c.velocities), spreadMs: c.spreadMs } }))
  );
  shell(`
    <section class="panel">
      <h2>${keyLabel(key)}</h2>
      <div class="progression-painting" style="background:${gradient}"></div>
      <p class="muted">Tap the chord you left off on.</p>
      <div class="chord-chips">
        ${state.takeChords
          .map(
            (c, i) =>
              `<button class="chord-chip" data-i="${i}" ${c.raw ? '' : 'disabled'} style="border-color:${chordColor(c.raw?.quality || 'maj', { velocity: avg(c.velocities), spreadMs: c.spreadMs }).css}">${c.raw ? c.raw.symbol : '?'}</button>`
          )
          .join('')}
      </div>
    </section>
  `);
  app.querySelectorAll('.chord-chip').forEach((btn) =>
    btn.addEventListener('click', () => selectLeftOffChord(Number(btn.dataset.i)))
  );
}

function avg(arr) {
  return arr && arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 90;
}

function renderSuggestions() {
  const key = state.keyDetector.confirmedKey;
  const current = state.takeChords[state.currentChordIndex].raw;
  const suggestions = getSuggestions(key, current, { stayDarkness: state.stayDarkness, outDarkness: state.outDarkness });

  shell(`
    <section class="panel">
      <div class="suggestions-header">
        <h2>${current.symbol} <span class="muted">in ${keyLabel(key)}</span></h2>
        <label class="grey-toggle"><input type="checkbox" id="grey-toggle" ${state.greyOutsideKey ? 'checked' : ''}/> grey out notes outside the key</label>
      </div>

      <div id="keyboard-view" class="keyboard"></div>

      <div class="lanes">
        ${laneHtml('stay', 'Stay in key', suggestions.stay, state.stayDarkness)}
        ${laneHtml('out', 'Step out and come back', suggestions.out, state.outDarkness)}
      </div>

      ${favoriteSongsHtml(key)}

      <button id="back-to-chords" class="link-button">← back to this take's chords</button>
    </section>
  `);

  // The suggestions panel re-renders its whole DOM subtree on every
  // interaction, so the keyboard container is a fresh node each time —
  // rebuild the display around it, but carry the voicing memory across
  // renders by hand so "closest to the previous chord" still means the
  // previous *suggestion*, not just the previous render.
  keyboardDisplay = new KeyboardDisplay(app.querySelector('#keyboard-view'));
  keyboardDisplay.previousVoicing = keyboardVoicingMemory;
  keyboardDisplay.setGreyOutsideKey(state.greyOutsideKey);
  const shownChord = state.selectedSuggestion || current;
  keyboardDisplay.showChord({ pitchClasses: chordPitchClasses(shownChord), key });
  keyboardVoicingMemory = keyboardDisplay.previousVoicing;

  bindSuggestionsListeners(suggestions, key);
}

function chordPitchClasses(chord) {
  const notes = chordToMidiNotes(chord.root, chord.quality);
  return notes.map(pitchClass);
}

function laneHtml(type, title, cards, darkness) {
  return `
    <div class="lane lane-${type}">
      <div class="lane-header">
        <h3>${title}</h3>
        <div class="darkness-toggle">
          <button data-lane="${type}" data-dir="-1" class="${darkness < 0 ? 'active' : ''}">darker</button>
          <button data-lane="${type}" data-dir="0" class="${darkness === 0 ? 'active' : ''}">—</button>
          <button data-lane="${type}" data-dir="1" class="${darkness > 0 ? 'active' : ''}">brighter</button>
        </div>
      </div>
      <div class="lane-cards">
        ${cards
          .map(
            (card, i) => `
          <div class="suggestion-card" data-lane="${type}" data-i="${i}" style="background:${chordColor(card.chord.quality).css}22; border-left:4px solid ${chordColor(card.chord.quality).css}">
            <div class="card-chord">${card.chord.symbol}</div>
            <div class="card-path muted">→ ${card.path.map((p) => p.symbol).join(' → ')}</div>
            <div class="card-label muted">${card.label}</div>
            <button class="preview-btn" data-lane="${type}" data-i="${i}">▶ preview</button>
          </div>`
          )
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
    })
  );

  if (state.inputMode === 'guitar') {
    const current = state.takeChords[state.currentChordIndex].raw;
    const shown = state.selectedSuggestion || current;
    const tabContainer = document.createElement('div');
    tabContainer.className = 'tab-view';
    renderChordDiagram(tabContainer, shown.root, shown.quality);
    app.querySelector('.lanes').insertAdjacentElement('beforebegin', tabContainer);
  }
}

render();
