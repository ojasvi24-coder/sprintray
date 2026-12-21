# SprintRay concept: demo video

Regenerates the competition demo from the live app with one command.

Outputs (in `out/`):
- `sprintray-demo-main-1080p.mp4` main cut, 1920x1080, 30 fps, about 2:57
- `sprintray-teaser-30s-horizontal-1920x1080.mp4`
- `sprintray-teaser-30s-vertical-1080x1920.mp4`

`script.md` (narration and captions) is regenerated from `script.mjs`, the single source of truth.

## One command

```
cd demo
npm install
DEMO_URL=https://sprintray.vercel.app node make.mjs all
```

`all` resets the demo data, records every section with Playwright (dark theme, 1680x945 viewport), then edits with ffmpeg.
`node make.mjs build` re-edits only, from clips already in `.work/`.
`node capture/capture.mjs speed claims` re-shoots just those sections.
`node capture/theme-check.mjs` checks dark-by-default and the toggle, with 390px screenshots.

## Needs
- Node 20+, installed Google Chrome (Playwright `channel: "chrome"`), Windows.
- Narration: Python 3 with `pip install edge-tts truststore` (Microsoft neural voice, default en-US-AvaNeural; the narration text is sent to Microsoft's speech service). If it is unavailable the build falls back to the local Windows voice (`stage/tts.ps1`).
- ffmpeg comes from the `ffmpeg-static` npm package.
- An admin sign-in is used to call Reset demo data (`/api/v1/demo/reset`), which takes about 30 s and signs everyone out.

## Environment variables
- `DEMO_URL` app to record (default http://localhost:3200)
- `DEMO_PUBLIC_URL` URL shown on the outro (default https://sprintray.vercel.app)
- `DEMO_PACE` pacing multiplier for waits and moves (default 0.6)
- `NO_RESET=1` skip the reset step
- `DEMO_VOICE`, `DEMO_VOICE_RATE` (default +17%), `DEMO_VOICE_PITCH` narration voice settings

## Limits
- 30 fps: Playwright records about 25 fps, so 60 fps would only duplicate frames.
- Narration is a synthetic neural voice (not a recorded human); music is generated with ffmpeg (original, no third-party audio).
- Read aloud is shown in its Stop state; headless Chrome captures no speech audio.
- Fictional data only. Footer disclaimer: Independent concept project, not affiliated with SprintRay.
