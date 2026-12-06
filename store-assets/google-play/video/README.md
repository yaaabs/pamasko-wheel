# Pamasko Wheel tutorial

This is a 60-second English screenshot walkthrough of Random and Budgeted modes. It uses the current source captures, with written instructions and no music or narration. It is not a recording of taps or a physical Android device.

Open `player.html` through a local HTTP server to play the source composition. The rendered WebM file is `tutorial-en.webm` in this directory.

The sequence covers editing prizes, spinning and handling a result, setting up a Budgeted pool, reviewing totals and odds, reading a summary, finding How to play, and changing settings. `tutorial.json` is the editable script.

## Render

From the app repository root, point `PLAYWRIGHT_CORE_PATH` at an existing Playwright installation and `CHROME_PATH` at Chrome if it is not in the default Windows location. Run:

```powershell
node store-assets/google-play/tools/render_tutorial.cjs dist/pamasko-wheel-tutorial-en.webm
```

The renderer uses Chrome's canvas recorder. Rendering takes about one minute. Review the result before replacing the selected `video/tutorial-en.webm` delivery file. Keep working recordings and temporary renders under the ignored `recordings/` and `renders/` folders.

No new package, API key, external footage, or music is needed. The font license and screenshot provenance are retained in the asset pack.
