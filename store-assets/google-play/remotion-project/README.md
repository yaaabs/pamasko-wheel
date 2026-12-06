# Pamasko Wheel video workspace

This template creates the separate `pamasko-wheel-marketing` project. The Expo app does not import it or install its dependencies.

## Setup

From the app repository root:

```powershell
python store-assets/google-play/tools/setup-remotion-workspace.py --destination ../pamasko-wheel-marketing
cd ../pamasko-wheel-marketing
npm ci --ignore-scripts
npm run assets
npm run typecheck
npm run studio
```

The asset command reads the sibling app's `store-assets/google-play` folder by default. Pass another pack path with `npm run assets -- <path>`. It checks screenshot hashes before copying the selected images, mark, font, and script into the ignored `public/` folder.

The setup script refuses to overwrite changed workspace files. Keep editing in the sibling project, then copy intentional source updates back into this template for version control. Source files ending in `.template` are materialized without that suffix; this keeps Expo's TypeScript checks separate from the video project.

## Render

```powershell
npm run still
npm run render:tutorial
npm run render:promo
```

`PamaskoTutorial` is a 60-second captioned walkthrough; `PamaskoPromo` is a 30-second preview. Both are 1920 × 1080 at 24 fps, with H.264 MP4 output. They use current browser screenshots, not live taps or Android recordings. There is no audio.

The scenes are controlled by the imported `tutorial.json` data. Edit that script in the canonical asset pack and run `npm run assets` again to refresh the workspace. Composition timing and scene content are data-driven rather than independently authored Studio timeline items.

All motion uses Remotion frame values. The bundled font is loaded before rendering. Renders go under ignored `renders/`; raw footage belongs in ignored `recordings/`. Remotion may download its bundled browser for the first render. Studio's default development server also offers a LAN address; stop it when finished and do not publish it as an app service.

## Dependencies and license

Remotion and its CLI are pinned to `4.0.548` in the independent lockfile. The renderer's `ws` dependency is overridden to patched `8.23.1` for [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr). Recheck `npm audit` when updating the workspace.

See [REMOTION-LICENSE.md](REMOTION-LICENSE.md) for the installed package's terms. This is a personal project; reassess eligibility if the publishing entity changes. Local test renders use `--is-production=false`; no cloud render service or paid API is configured. [Remotion licensing](https://www.remotion.dev/pricing) · [Telemetry behavior](https://www.remotion.dev/docs/telemetry).

`SKILL-PROVENANCE.json` records the reviewed official skill revision. The skill is installed only in the sibling workspace; its files are not redistributed here. Its upstream snapshot contains no license file. Optional skill upgrades and external component installers were not authorized by this setup.
