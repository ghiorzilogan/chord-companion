# Favourite song references

Hand-edit `favoriteSongs.json`. Each entry:

```json
{ "song": "", "artist": "", "key": "" }
```

`key` must match the app's key label format exactly: `"<Tonic> major"` or
`"<Tonic> minor"`, e.g. `"C major"`, `"F# minor"`, `"Bb major"`. Tonics use
sharps or flats the same way the app shows them (sharp names: C, C#, D, D#,
E, F, F#, G, G#, A, A#, B — or the flat equivalents Db, Eb, Gb, Ab, Bb).

Add or remove entries freely; blank ones are just ignored by the app.
