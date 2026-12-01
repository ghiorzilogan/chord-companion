# Chord Companion

A browser theory helper: play chords on MIDI piano or guitar, and it works out the key, names the chords, and suggests what to play next — sorted by mood and colour. Working name only; see `src/config.js`.

Built from [`../chord-companion-spec.md`](../chord-companion-spec.md).

## Run it

```bash
npm install
npm run dev
```

Open the printed `localhost` URL in Chrome (Web MIDI needs Chrome or another Chromium browser — Safari and Firefox don't support it).

## Using it

1. Pick **Piano / MIDI** (recommended first) or **Guitar**.
2. Grant MIDI / microphone access when the browser asks.
3. **Record**, play at least two chords, **Submit**.
4. Confirm the key if asked, tap the chord you left off on.
5. Browse the **Stay in key** / **Step out and come back** lanes, push them darker/brighter, preview with the ▶ button, and watch the on-screen keyboard light up with finger numbers.
6. The 🔓 counter bottom-right opens your unlocked-chord chart. It's saved in this browser's `localStorage` — clearing site data resets it.

Add your own key-matched song references in `src/data/favoriteSongs.json` (format in `favoriteSongs.README.md`).

## What's built (milestones 1–9 from the spec)

- MIDI input with live chord name, Record → Submit → Exit/Redo flow
- Key detection (Krumhansl-Schmuckler profile matching), with "choose a key" when ambiguous and "ask before switching" mid-session
- Chord detection for maj/m/7/maj7/m7/sus2/sus4/add9/6/m6/dim/dim7/m7b5/aug + slash chords, with the alternate reading shown for ambiguous spellings (e.g. Am7 vs C6)
- Suggestion engine: diatonic "stay in key" lane, borrowed-chord/secondary-dominant/chromatic-mediant "step out and come back" lane, each with a short path back home, each pushable darker/brighter
- Mood colours per chord (base colour from chord type, shifted by MIDI velocity/timing toward bruised-blue or bright-blue-and-yellow) and a per-chord progression "painting"
- On-screen keyboard with finger numbers, previous-chord dots, voice-led-to-the-previous-chord voicing, and a grey-out-outside-key toggle
- Chord unlock chart saved to `localStorage`
- Favourite-songs-by-key panel (hand-edit the JSON)
- Guitar input (v2): Web Audio chroma analysis with onset-triggered listening windows, feeding the same chord detector, plus a basic auto-generated fretboard diagram

## Known limitation: guitar detection

Polyphonic pitch detection from raw audio is a genuinely hard, unsolved-in-general problem. The guitar path uses chroma (pitch-class energy) analysis rather than true note-by-note detection — it's a reasonable best-effort for clean DI guitar, standard tuning, but treat its chord guesses as a rougher draft than the MIDI path's exact readings, especially for sparse fingerpicked voicings.

## Later (not built — per spec, explicitly deferred)

Capo support, alternate tunings, role-based (not just type-based) chord colour, an Ableton plugin version, and branding.
