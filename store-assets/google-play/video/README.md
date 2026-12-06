# Pamasko Wheel videos

- [Tutorial](tutorial-en.mp4): 60 seconds, English captions, 1920 × 1080, 24 fps, H.264 MP4.
- [Quick preview](promo-en.mp4): 30 seconds in the same format.
- [Earlier WebM tutorial](tutorial-en.webm): retained for compatibility with the original browser recorder.

These use the current source screenshots and bundled font. They contain written instructions with no music or narration. They are screenshot walkthroughs, not recordings of live taps or a physical Android device.

The tutorial covers editing prizes, spinning and handling a result, setting up a Budgeted pool, reviewing totals and odds, reading a summary, finding How to play, and changing settings. `tutorial.json` is the editable script; [metadata.json](metadata.json) records delivered file hashes and format checks.

## Remotion source

The [versioned project template](../remotion-project/README.md) recreates the separate sibling workspace. From that workspace, run:

```powershell
npm run assets
npm run typecheck
npm run still
npm run render:tutorial
npm run render:promo
```

Review renders before copying selected outputs into this directory. Working renders, recordings, installed packages, and local agent settings stay outside the mobile repository.

## Original browser recorder

`player.html` remains an interactive preview of the earlier canvas composition. From the app repository root, point `PLAYWRIGHT_CORE_PATH` to an existing Playwright installation and optionally set `CHROME_PATH`, then run:

```powershell
node store-assets/google-play/tools/render_tutorial.cjs dist/pamasko-wheel-tutorial-en.webm
```

The earlier recorder takes about one minute. No paid API, external footage, or music is used by either render workflow.
