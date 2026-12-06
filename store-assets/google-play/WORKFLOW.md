# Marketing production workflow

Static rendering and validation are self-contained: copy this directory anywhere and run its Python tools. No app source paths or system fonts are required. Dependencies belong to this pack, never the mobile `package.json`.

## Current pipeline

1. Capture the Android candidate and retain original PNGs in `source-captures/<locale>/`.
2. Record actual version, source revision, device, locale, theme, screen state, and approval in `capture-manifest.json`. Refresh hashes deliberately after recapture.
3. Edit localized headlines and alt text in `screenshots.json`.
4. Run `python tools/render_store_assets.py` from this directory.
5. Run `python tools/validate_assets.py`; review `validation-report.json` and every image in `preview.html`.
6. Review translations and native authenticity before approving exports for upload. A format pass alone does not clear publication.

Pillow 11.3.0 is already available on this workstation. `requirements.txt` pins it for another environment; installing it there requires the owner's authorization. Pillow is separate from the Remotion packages.

## Separate video workspace

The installed video project lives at `../pamasko-wheel-marketing/`. Its public source template and pinned lockfile live in [remotion-project/](remotion-project/README.md). Use the setup script to recreate it without overwriting user edits. Dependencies, imported working assets, skill installation, raw footage, and temporary renders stay in that sibling directory. The app's package manifest and lockfile are unchanged.

The image pack remains here as the source of truth. `npm run assets` in the sibling project copies selected files after checking capture hashes. Remotion renders a 60-second tutorial and 30-second promo to its ignored `renders/` folder. Reviewed MP4s are copied back into this pack's `video/` folder for delivery.

Only the official pinned Remotion skill is installed, scoped to the sibling `.agents/skills/` directory with implicit invocation disabled. See `remotion-project/SKILL-PROVENANCE.json`. No extra screenshot editor or Sharp installation is needed.

## Milestones

| Step | Status |
| --- | --- |
| Brand art, bilingual copy, static templates | Prepared |
| Self-contained fonts, specs, validation, preview, draft ZIP | Prepared |
| Current native Android screenshot and recording capture | Open |
| Fluent Filipino copy review | Open |
| Remotion skill and independent locked project | Installed and render-checked |
| English screenshot tutorial and promo | Captioned MP4s; see `video/` |
| Native promo and vertical videos | Pending footage |
| Play eligibility and final upload review | Blocked / open |

The public tutorial source and render instructions are in `video/README.md`. Use real wheel footage early and the host as operator; retain the durable result-before-animation flow. Do not recreate simulated app screens for video.

## Capture harness

`tools/capture-current.cjs` is run from the app repository root. It expects an isolated current-source copy exported to `dist/store-current-capture/build`, with the web-only store-provider guard removed in that copy, the native open-session-store copied to its `.web.ts` adapter, single-page web output, and WASM enabled in Metro. It does not modify app source. Set `PLAYWRIGHT_CORE_PATH` to the existing Playwright module and `CHROME_PATH` to an installed Chrome executable. No tool installation is implicit. The harness asserts equal utility-button widths and labeled help before capture.

To package the validated static pack from the app root:

```powershell
python store-assets/google-play/tools/package_assets.py --output dist/pamasko-wheel-assets-draft.zip
```
