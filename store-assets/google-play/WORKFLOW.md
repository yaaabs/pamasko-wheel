# Marketing production workflow

Static rendering and validation are self-contained: copy this directory anywhere and run its Python tools. No app source paths or system fonts are required. Dependencies belong to this pack, never the mobile `package.json`.

## Current pipeline

1. Capture the Android candidate and retain original PNGs in `source-captures/<locale>/`.
2. Record actual version, source revision, device, locale, theme, screen state, and approval in `capture-manifest.json`. Refresh hashes deliberately after recapture.
3. Edit localized headlines and alt text in `screenshots.json`.
4. Run `python tools/render_store_assets.py` from this directory.
5. Run `python tools/validate_assets.py`; review `validation-report.json` and every image in `preview.html`.
6. Review translations and native authenticity before approving exports for upload. A format pass alone does not clear publication.

Pillow 11.3.0 is already available on this workstation. `requirements.txt` pins it for another environment; installing it there requires the owner's authorization. Nothing was installed during this task.

## Proposed sibling workspace

When video tooling is approved, copy this complete pack to `../pamasko-wheel-marketing/google-play/`; preserve the original until the copy is verified. Put native recordings under `captures/recordings/`, Remotion source under `remotion/`, its own package manifest and lockfile there, and temporary/video renders under ignored `renders/`. Keep one canonical asset pack after that migration is reviewed. Do not install Remotion or Sharp in the Expo project.

The smallest current stack is built-in ImageGen for decorative art, the existing Pillow compositor for exact exports, and Maestro/ADB for native capture. Sharp or a screenshot editor would duplicate the current compositor. Remotion adds video composition and is proposed for that specific missing capability. Its package/skill installation and current license terms must be reviewed and approved before use. The screenshot tutorial uses the existing Chrome recorder; a Remotion project is not installed.

## Milestones

| Step | Status |
| --- | --- |
| Brand art, bilingual copy, static templates | Prepared |
| Self-contained fonts, specs, validation, preview, draft ZIP | Prepared |
| Current native Android screenshot and recording capture | Open |
| Fluent Filipino copy review | Open |
| Remotion scope, license, and installation approval | Proposed |
| English screenshot tutorial | Captioned walkthrough; see `video/` |
| Native promo and vertical videos | Pending footage |
| Play eligibility and final upload review | Blocked / open |

The public tutorial source and render instructions are in `video/README.md`. Use real wheel footage early and the host as operator; retain the durable result-before-animation flow. Do not recreate simulated app screens for video.

## Capture harness

`tools/capture-current.cjs` is run from the app repository root. It expects an isolated current-source copy exported to `dist/store-current-capture/build`, with the web-only store-provider guard removed in that copy, the native open-session-store copied to its `.web.ts` adapter, single-page web output, and WASM enabled in Metro. It does not modify app source. Set `PLAYWRIGHT_CORE_PATH` to the existing Playwright module and `CHROME_PATH` to an installed Chrome executable. No tool installation is implicit. The harness asserts equal utility-button widths and labeled help before capture.

To package the validated static pack from the app root:

```powershell
python store-assets/google-play/tools/package_assets.py --output dist/pamasko-wheel-assets-draft.zip
```
