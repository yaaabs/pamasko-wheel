# Architecture

## Project boundaries

The root Expo project and the [static Astro site](../website/README.md) have independent npm manifests, locks and CI jobs. Neither imports from the other. Metro, mobile TypeScript, ESLint and EAS exclude `website/`. Jest discovers tests only under the mobile source and test roots.

Keep original marketing artwork in `store-assets/`. Copy optimized public exports into the website so its build needs only the website directory. The Remotion project template and video workspace remain separate.

## Existing foundation

Expo SDK 58, React Native, TypeScript in strict mode, Expo Router, npm lockfile.
The Expo Router root owns the native session store. Home, setup, the wheel, and
history read persisted state on focus. Each spin uses the next saved ordinal and
the wheel animates from the committed draw's pre-spin pool.

SVG, Reanimated, Worklets, Gesture Handler, safe-area support, and Expo UI were
already present. Setup adds Crypto, SQLite, Haptics, Audio, KeepAwake, and a
development-client option. Use those modules only for their planned features;
KeepAwake should be active only during the relevant session flow.

Audio is configured for foreground playback only: no recording permission,
background recording, or background playback service. Expo Go uses its own native
manifest; only a compiled application can verify our final permission set.

## Boundaries

| Location | Responsibility |
| --- | --- |
| `src/app/` | Route screens and navigation layouts. |
| `src/features/` | Gift setup, wheel rendering, and session presentation. |
| `src/ui/` | Shared controls, store ownership, and focused screen reads. |
| `src/domain/` | Pure validation, integer money, inventory/selection, and turn rules. |
| `src/storage/` | SQLite migrations, atomic writes, and recovery. |
| `src/services/` | Platform adapters for secure randomness, audio, and haptics. |

These directories are intentionally not scaffolded empty. Start with local state
or a reducer where needed; add a global state library only for demonstrated pressure.
Use React Native StyleSheet and a small shared theme before adopting another UI
system. React Native Reusables remains an alternative, not an installed dependency.

Implemented domain modules: `random.ts` (bounded unbiased index sampling),
`gifts.ts` (runtime validation, snapshot/totals, immutable draw proposals), and
`wheel.ts` (inventory-proportional sectors and normalized winning orientation).
`src/services/random.ts` is the separate Expo Crypto adapter. Domain modules have
no platform imports. All values are integer centavos until visual formatting.

Draw proposals do not commit awards. `src/storage/session-store.ts` wraps the engine
in atomic SQLite transactions, stores pre-draw geometry and the result before
returning, and treats session/ordinal as the stable retry key. The session store
also controls explicit reveal/participant advancement, leftovers, and local history.

`open-session-store.ts` opens a dedicated uncached Expo SQLite handle and supplies
the existing secure RNG adapter. The store serializes every operation on that
handle; reads have a snapshot transaction and writes/migrations use BEGIN IMMEDIATE.
Schema setup enables WAL, per-connection foreign keys and a 1-second busy timeout.
Cross-handle contention may still fail; callers retry the same ordinal or reload
the pending draw, never invent a new outcome after a storage error.

`tests/helpers/node-sqlite.ts` is a real host SQLite transport for the same SQL and
controller tests. It is excluded from the application/build upload, and cannot
prove Expo bridge timing or physical-device process-death recovery.

## Builds and tooling

- Expo Go is the default local workflow; development builds have an explicit script.
- `eas.json`: development APK (requires Metro), standalone preview APK, production AAB.
- No generated `android/` or `ios/` directories are maintained by hand.
- `.gitignore` excludes generated/local/sensitive files. `.easignore` repeats those
  protections and excludes docs, tests, agent/editor files, and CI from build uploads.
- Jest/Expo and React Native Testing Library test JavaScript behavior. Native SQLite,
  lifecycle, accessibility, offline, and final permission checks require a built app.
- No backend, account system, analytics, advertising, or payment integration.
