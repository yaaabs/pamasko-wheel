# Pamasko Wheel website

This static Astro site uses Tailwind CSS through the Vite plugin. It builds independently of Expo. Use Node 22.23.4 or newer in the Node 22 series and npm. From this directory, run

```sh
npm ci
npm run dev
```

Open the local address printed by Astro. The repository root's `npm run web` starts the Expo preview instead.

| Command | Purpose |
| --- | --- |
| `npm run check` | Check Astro and TypeScript files |
| `npm run build` | Generate the static site in `dist/` |
| `npm run verify` | Run checks and a production build, as in CI |
| `npm run preview` | Serve the last production build locally |
| `npm run check:release` | Check GitHub release metadata and request one byte from the public APK |

The homepage and privacy page share `src/layouts/BaseLayout.astro`. Import screenshots and illustrations from `src/assets/` using Astro's Image component. Keep originals in the [marketing pack](../store-assets/google-play/ASSET-USAGE.md). The phone previews are browser captures of the app UI. Everything under `public/` ships as-is, including the tutorial, its poster and the display font with its license.

## Updating the Android beta

1. Update the version, file name, byte count and SHA-256 in `src/config/release.ts` from an approved GitHub release. Keep APK binaries outside this website.
2. Run `npm run check:release` with network access. This compares public metadata and checks availability. Verify the actual downloaded file, signing identity and installation separately before a release.
3. Run `npm run verify` and `npm run preview`. Check the download links, guide, tutorial and privacy page at mobile and desktop widths. Update the repository README release link.
4. When Google Play publishes the listing, update the status, FAQ and download actions together using the official linked badge.

## Website performance before release

Run [PageSpeed Insights](https://pagespeed.web.dev/) on the deployed production homepage for both mobile and desktop before each website release. Record the tested URL, revision, date, performance score, LCP, CLS, and available INP with the release evidence. Identify lab and field measurements separately; field data may be unavailable when traffic is insufficient.

The mobile lab targets are a Lighthouse performance score of at least 90, LCP at most 2.5 seconds, and CLS at most 0.1. When field data is available, target INP at most 200 ms. Compare changes under consistent conditions, repeat noisy lab results, and investigate regressions before release. Check the homepage and privacy social previews and confirm `SITE_URL` produces absolute canonical and image URLs on the deployed build.

## Future Vercel setup

Use the existing repository with `main` as the production branch. Choose the Astro preset, root directory `website`, install command `npm ci`, build command `npm run build` and output directory `dist`. Include development dependencies during installation. No deployment is configured here.

Set `SITE_URL` to the confirmed HTTPS production origin to generate canonical links and absolute social image URLs. Without it, local builds omit canonical URLs and use a relative social image. Add a sitemap when the domain is confirmed.
