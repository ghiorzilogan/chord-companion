# Chord Companion — Design System

One idea: a well-worn outdoor field-guide for a music instrument — the grainy,
sun-bleached look of a trail/surf poster, applied to a precise practice tool.
Not a toy, not corporate SaaS.

Reference: Figma moodboard "Pinterest-Moodboard" (fileKey zElZqOo95jI9JosBAmGe3x) —
borrowing, not copying: condensed poster display type (Orbis, RETRO, Atlass.),
single warm accent on dark ground (Ride or Die, Rooted.), white photo-print
framing lines (Club Capri, Summer Athletics), heavy film grain throughout.

## Palette (one accent, off-black/off-white, no pure #000/#fff)

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#141f1a` | app background — near-black forest green |
| `--bg-raised` | `#1b2924` | panels, cards, rack body |
| `--bg-sunk` | `#0d1613` | screens, wells, inset readouts |
| `--surface` | `#f2ecdc` | cream — primary text-on-dark surfaces, key panel/button fills |
| `--surface-dim` | `#d9d0b8` | cream pressed/secondary state |
| `--ink` | `#f2ecdc` | primary text on dark |
| `--ink-on-cream` | `#1b2924` | text on cream fills |
| `--muted` | `#8fa092` | secondary text on dark (AA on `--bg`) |
| `--muted-on-cream` | `#5c6a5e` | secondary text on cream |
| `--border` | `#2e3f37` | hairlines on dark |
| `--border-on-cream` | `#c7bc9e` | hairlines on cream |
| `--accent` | `#e35b2b` | the one accent — burnt orange. CTAs, active/selected state, chord-name glow. Max 2 uses per screen. |
| `--accent-ink` | `#1b1410` | text on accent fill |
| `--record` | `#c23b3b` | recording state only (functional, not the brand accent) |

Note-identity colors (the rainbow used for live key-lighting / pads / screen
fireworks in `noteColors.js`) are a separate functional data-encoding layer,
not a branding choice — left as-is.

## Type (2 fonts)

- Display — **Anton**: chord names, screen readout, step headings, big numbers.
  Always set in caps or near-caps, tight letter-spacing.
- Detail/UI — **IBM Plex Mono**: labels, buttons, badges, meta text, knob/pad
  labels. Small sizes run in uppercase with +0.06–0.1em tracking, like gear
  silkscreen printing — ties the "hardware" feel to the poster feel.

No Georgia, no Inter. Body copy (muted descriptions) uses Plex Mono at regular
size/weight, not caps.

## Grain (the one signature texture)

A single fixed-position SVG turbulence noise layer over the whole app
(`body::after`), low opacity, `mix-blend-mode: overlay`. Not reapplied per
panel — one texture, one place, so it reads as print stock rather than a
"grain on everything" tell.

## Spacing / radius / depth

- 8pt grid for all padding/margin/gap.
- Radius: 4px on cards/buttons/chips (cut, not soft/pill-shaped — print
  aesthetic, not iOS). Fully round only for the toast and the progress FAB,
  which are floating "buttons," not panels.
- Depth: flat panels on cream/dark fields with a 1px hairline border, no drop
  shadows except a soft lift under floating elements (toast, FAB, progress
  modal) and the hardware rack's physical recess shadow. Shadows are warm
  near-black, never pure black.

## Motion signature

Entrances: slide up 6px + fade, 160ms ease-out — a quick, flat "stamp down"
rather than a bouncy pop. Already-established: the 3D intro's kickflip
spin+flip is the hero motion moment and stays untouched.

## Hardware panel

Re-skinned in the same system, not left as the old cream/brass retro-synth:
rack body goes near-black forest green (`--bg-sunk`) with a single thin
accent-orange trim line (one use), screen readout text in cream Anton (no more
green CRT phosphor glow), pads/keys keep their functional rainbow note-colors
exactly as before — only the surrounding chassis changes.
