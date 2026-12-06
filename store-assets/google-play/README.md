# Pamasko Wheel Google Play assets

**Status: draft.** The Play eligibility question and native Android screenshot review remain open. Do not upload this folder as a release package yet.

- `source-captures/`: raw, unedited browser QA screenshots and capture provenance.
- `design/`: original generated feature illustration, Pamasko art sources, and prompt.
- `screenshots.json`: localized headline, caption, and alt text for eight screens per locale.
- `tools/render_store_assets.py`: builds the app icon, feature graphics, and screenshot compositions.
- `exports/en-US/` and `exports/fil-PH/`: formatted draft exports.

From the repository root, with Pillow available, run:

```powershell
python store-assets/google-play/tools/render_store_assets.py
python store-assets/google-play/tools/validate_assets.py
```

The screenshot compositions use real app captures; the headlines and layout are separate from the captured UI. Captures are from browser QA rather than the final Android candidate. Replace/approve them from a native run before publishing. See [asset specifications](asset-specs.json) and [remaining checks](validation-report.json).

Open [preview.html](preview.html) to browse the assets. [WORKFLOW.md](WORKFLOW.md) describes the portable structure and separate video workspace. [asset-specs.json](asset-specs.json) contains format rules; [validation-report.json](validation-report.json) contains export hashes and format results. Fonts and their license are bundled under `design/fonts/`.

See [ASSET-USAGE.md](ASSET-USAGE.md) for the official folder, placement recommendations, inventory, availability wording, and video status.

[Watch the 60-second screenshot tutorial](video/tutorial-en.mp4) · [Tutorial source and render instructions](video/README.md)

[Watch the 30-second screenshot promo](video/promo-en.mp4) · [Recreate the Remotion workspace](remotion-project/README.md)
