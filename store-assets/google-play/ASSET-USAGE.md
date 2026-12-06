# Official asset location and usage

The canonical marketing pack is **`store-assets/google-play/` in the Pamasko Wheel repository**.

`../pamasko-wheel-marketing/` is the separate installed video workspace. Its versioned project template is `remotion-project/`; the images and scripts in this pack remain the canonical asset sources. `dist/pamasko-wheel-assets-draft.zip` is a generated delivery copy; edit the source pack and regenerate it rather than editing ZIP contents.

## What is available

| Material | Current location | Status |
| --- | --- | --- |
| English static assets | `exports/en-US/` | 1 icon, 1 feature graphic, 8 screenshots |
| Filipino / Taglish static assets | `exports/fil-PH/` | 1 icon, 1 feature graphic, 8 screenshots |
| Transparent brand mark | `design/pamasko-mark-transparent.png` | For composition on existing backgrounds |
| Original decorative illustration | `design/feature-illustration-source.png` | For marketing backgrounds, not app screenshots |
| Raw current-source screenshots | `source-captures/<locale>/` | Browser capture originals; native approval pending |
| Localized copy and alt text | `screenshots.json` | Canonical screenshot wording |
| Gallery | `preview.html` | Browse the current exports |
| Specifications and verification | `asset-specs.json`, `validation-report.json`, `capture-manifest.json` | Format rules, export hashes, and source fingerprint |
| Screenshot tutorial | `video/tutorial-en.mp4` | 60 seconds, English captions, 1920 × 1080, no audio |
| Screenshot promo | `video/promo-en.mp4` | 30 seconds, H.264, no audio |
| Native promotional video | Not produced | Requires app recording |

## Choose the right file

| Placement | Use | Avoid |
| --- | --- | --- |
| Main README or product introduction | English `feature-graphic.jpg` and selected current English screenshots | Starter Expo images, old captures under `dist/` |
| Filipino / Taglish promotion | Filipino `feature-graphic.jpg` and Filipino screenshot set | Mixing screenshot languages within a localized listing |
| Logo over a colored background | Transparent mark, preserving aspect ratio | The original opaque square mark; stretching the logo |
| Google Play icon field | Locale export `app-icon.png` (512 × 512) | Transparent standalone logo as a replacement for the finished icon |
| Google Play feature graphic field | Locale export `feature-graphic.jpg` (1024 × 500) | Screenshot composition or source illustration alone |
| Google Play phone screenshots | Locale `screenshots/01-wheel.png` through `08-settings.png` (1080 × 1920) | Older UI with an icon-only help control |
| Social post or YouTube thumbnail | Create a dedicated export for the placement | Claiming the feature graphic already fits every social placement |

## Messaging

Lead with the app's benefit: **“Pamasko, with a twist.”** / **“Pamasko, may twist.”** Explain that the host sets up gifts and operates the wheel. Keep English and Taglish clear, brief, and natural. Avoid jackpot, wagering, paid-spin claims, forced jokes, and franchise quotations.

Current availability wording is **“Google Play release planned”**, followed by the fact that it is not available yet. Do not display an official “Get it on Google Play” badge or a store download link until the listing is live. No launch date is confirmed.

The static pack has 20 exports in total. Source captures, illustrations, and marks are additional working assets. The pack is ready to review; final native Android capture approval, Filipino linguistic review, and the Play eligibility decision remain open.

## Video status

A **60-second screenshot tutorial** is available at [video/tutorial-en.mp4](video/tutorial-en.mp4). It uses the current browser captures, covers both modes, and has written English instructions without music or narration. The [source composition and render guide](video/README.md) are included.

It is a screenshot walkthrough, not a recording of live taps or an Android device. A 30-second screenshot promo is also available. Native recording, a longer tutorial, and Filipino captions remain future work. Remotion is installed in the sibling workspace.

See [WORKFLOW.md](WORKFLOW.md) for rendering, validation, packaging, and the separate video workspace.
