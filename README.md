# The Devil's Challenge

A dependency-light, responsive single-player strategy and puzzle campaign. It includes eight playable rounds, a shared PIECES economy, hints, achievements, synthesized atmospheric audio and effects, browser persistence and PWA support.

## Run locally

```powershell
node server.mjs
```

Open `http://localhost:3000`.

If port 3000 is already used by another application, either open the existing
game server or start this project on another port:

```powershell
$env:PORT=3001; node server.mjs
```

## Test

```powershell
node --test tests/*.test.mjs
```

Progress is stored in the browser's `localStorage`. No account or environment variables are required for this guest release.

The supplied MP3 tracks provide high-stakes menu ambience, dark cinematic round music, an epic Final Game theme and a dedicated elimination sting. Music transitions crossfade automatically; the elimination effect ducks the background track and plays once. Short interaction effects are generated with the Web Audio API. Use the music-note control in the header to mute or restore all audio.
