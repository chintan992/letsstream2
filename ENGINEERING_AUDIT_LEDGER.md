# Engineering Audit Ledger

Recursive senior-dev audit (security → correctness → robustness → performance → a11y → SEO → CI).
Companion to `UI_AUDIT_LEDGER.md`, which covers the visual/UX pass. Do not re-audit an item here;
pick a new one or extend its notes.

Legend **Status**: `fixed` = patched and verified · `open` = confirmed defect, not yet fixed ·
`accepted` = deliberate trade-off, documented · `blocked` = needs owner action.

Baseline at audit start (commit `3649cbb`): `tsc` clean · `eslint .` 0 errors / 7 warnings ·
`vitest` 55/55 · `npm audit` 0 high/critical, 12 moderate (dev tooling only).

---

## Findings

| ID   | Area       | Sev      | Status   | Finding |
| ---- | ---------- | -------- | -------- | ------- |
| E1   | security   | critical | blocked  | Real Gemini + TMDB keys committed in git history of a **public** repo |
| E2   | deps       | low      | open     | 12 moderate advisories, all dev tooling (eslint/minimatch/workbox glob) |
| E3   | ci         | critical | fixed    | `npm run tsc` typechecked **zero files**; 34 real errors were hidden |
| E4   | pwa        | med      | fixed    | Two `<link rel="manifest">` pointing at divergent manifests |
| E5   | pwa        | med      | fixed    | `apple-touch-icon` and two `includeAssets` entries 404'd |
| E6   | pwa        | low      | fixed    | `favicon.ico` declared `type="image/svg+xml"`; theme colours disagreed |
| E7   | pwa        | med      | fixed    | Manifest registered a `mailto` protocol handler for a nonexistent route |
| E8   | security   | high     | fixed    | No security headers (CSP/HSTS/nosniff/referrer/COOP) on either host |
| E9   | correctness| high     | fixed    | `MovieImages` used undefined `index` in map → ReferenceError on image grid |
| E10  | correctness| med      | fixed    | `VideoSource` getters advertised async results the player cannot await |
| E11  | correctness| low      | fixed    | Duplicate `CrewMember` type export made `@/utils/api` ambiguous |
| E12  | dead code  | low      | fixed    | `initSecurity()` was a no-op stub pulling in an unused dependency |
| E13  | correctness| low      | fixed    | Mojibake in `Player.tsx` comment (`â†/â†’`) |
| E14  | robustness | med      | open     | `watch-history-context` effect has stale-closure deps (lint warning) |
| E15  | perf       | low      | accepted | ~47 `console.log` calls ship to production |
| E16  | data       | med      | open     | Firestore list reads are unbounded (no `limit`) in 6 call sites |
| E17  | correctness| low      | open     | `src/utils/supabase.ts` is a localStorage helper, not Supabase |
| E18  | security   | low      | open     | `redirectTo` from router state is not validated before `navigate()` |
| E19  | a11y       | ?        | open     | Landmark/heading/label sweep (see `UI_AUDIT_LEDGER` for page-level pass) |
| E20  | seo        | ?        | open     | OG image is a square app icon, not a 1200×630 card |
| E21  | robustness | ?        | open     | 23 empty `catch {}` blocks — confirm none swallow actionable failures |

---

## Pass 1 — Build/type gate (E3) and the errors it hid

`npm run tsc` was `tsc --noEmit` against the root `tsconfig.json`, which has `"files": []` and only
`references`. Without `--build`, `tsc` follows no references, so the command checked nothing and always
exited 0. CI's "Type check" step (`.github/workflows/pr-checks.yml`) and `npm run verify` both called it.

Fix: `"tsc": "tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit"`.

Enabling it surfaced **34 app errors + 5 node errors**. All fixed:

| File                                     | Error                                                              | Fix |
| ---------------------------------------- | ------------------------------------------------------------------ | --- |
| `components/movie/MovieImages.tsx`       | `Cannot find name 'index'`                                          | map callback now takes `(image, index)` — **was a runtime ReferenceError** on the images tab |
| `components/hero/HeroControls.tsx`       | callback ref returned the assignment value                          | block body |
| `components/PageTransition.tsx`, `navigation/MobileMenu.tsx` | `ease: "easeInOut"` widened to `string` vs `Variants`  | annotated `Variants` |
| `utils/types.ts`                         | `MovieDetails`/`TVDetails` missing `vote_count`, `created_by`, `origin_country` | added (optional) |
| `utils/types/tv.ts`                      | `created_by` required although `getTVDetails` never sets it         | optional + exported `Creator` |
| `utils/types/tmdb.ts`                    | `TMDBImagesResponse` missing `logos`; `TMDBImage` missing `iso_639_1`/`vote_count` | added |
| `utils/services/{movies,tv}.ts`          | image fallbacks missing `logos`                                     | added |
| `hooks/use-tv-details.tsx`               | local `Creator`/`Images` types drifted from the canonical ones      | now imports shared types |
| `components/tv/TVShowCreators.tsx`       | local `Creator` required `profile_path`/`job`                       | matches shared `Creator` |
| `pages/Sports.tsx`                       | reducer state widened `sortOrder` to `string`                       | initial state `as SportsState` |
| `pages/Player.tsx`                       | `iframeUrl` could be `Promise<…>`                                   | see E10 |
| `hooks/usePageStatePersistence.ts`       | `SetStateAction` union not callable                                 | cast the function branch |
| `utils/add-haptic-to-buttons.tsx`        | React 19 `element.props` is `unknown`                               | typed props interface + `ReactElement<Props>` |
| `utils/api.ts`                           | duplicate `CrewMember` star export                                  | explicit `MovieDetails` re-export |
| `utils/services/backup-restore.ts`       | read `data.data` off a value narrowed to `object`                   | use the already-narrowed `innerData` |
| `functions/_lib/simkl-token.ts`          | `ExecutionContext` not in scope                                     | dropped the unused parameter |
| `scripts/vite-simkl-plugin.ts`           | `Uint8Array` not assignable to `RequestInit.body`                   | documented cast to `BodyInit` |
| `workbox.d.ts`                           | imported but "not a module"                                         | `export {}` + import for augmentations |
| `vite.config.ts`                         | `emitFile` on untyped plugin; removed `disableDevLogs` option       | `: Plugin`, option dropped |

Verification: `npm run tsc` → exit 0 (both projects) · `eslint .` 0 errors · `npm run build` completes.

## Pass 2 — PWA / hosting (E4–E8)

- `index.html` linked `/manifest.json` while `vite-plugin-pwa` injected `/manifest.webmanifest`. The two
  had different contents (`id`, `shortcuts`, `launch_handler` only in the first) and browsers use the
  first link, so the generated one was dead weight that could drift. `VitePWA({ manifest: false })` now
  leaves `public/manifest.json` as the only manifest; the service worker and `registerSW.js` still build.
  Verified in `dist/index.html`: exactly one `rel="manifest"`, no `manifest.webmanifest`, `sw.js` present.
- `apple-icon-180.png` did not exist (it was in `includeAssets` and the `<link>`), so every iOS device
  requested a 404. Generated a real 180×180 from `icons/icon-512x512.png`. Removed the two nonexistent
  `manifest-icon-*.maskable.png` entries from `includeAssets`.
- `type="image/svg+xml"` on a `.ico` link corrected to `image/x-icon`; `theme-color` and the manifest
  `theme_color`/`background_color` were `#000000`/`#3b82f6` while the app surface is `#09090b` — all now
  `#09090b`.
- Manifest `protocol_handlers` pointed `mailto:` at `/newEmail?to=%s`, a route that does not exist, and
  `categories` contained an invalid `"tv shows"`. Both removed/corrected. `scope_extensions` was dropped
  too: it only applies when the origin serves `.well-known/web-app-origin-association`, which it does not.
- Added `public/_headers` (Cloudflare Pages) and matching `[[headers]]` rules in `netlify.toml`:
  `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, COOP
  (`same-origin-allow-popups`, required by Firebase popup sign-in), HSTS, plus immutable caching for
  `/assets/*` and revalidation for the HTML shell. Verified `dist/_headers` is emitted.

Deliberately **not** added: a `script-src` CSP. The app renders JSON-LD, loads the Cast SDK and embeds
third-party players; a wrong allowlist breaks sign-in/playback, so it needs a tested policy of its own.

## Pass 3 — Secrets (E1) — needs owner action

`.env` was committed to the **public** repo `chintan992/letsstream2` (added in early history, removed in
`d8a3266`). It is still readable in history:

| Variable                | Class                    | Action |
| ----------------------- | ------------------------ | ------ |
| `VITE_GEMINI_API_KEY`   | **billable secret**      | rotate/revoke in Google AI Studio; the feature was removed but the key is public |
| `VITE_TMDB_API_KEY`     | API key (v3)             | rotate in TMDB account; also ships in the client bundle by design |
| `VITE_FIREBASE_API_KEY` | public by design         | no rotation; protected by rules + HTTP-referrer allowlist |
| `VITE_CUSTOM_API_URL`   | endpoint, not a secret   | none |

History rewriting (`git filter-repo`) is a destructive, force-push operation, so it is left to the owner.
Rotating the Gemini key is sufficient to neutralise the leak; purging history only stops re-discovery.

## Pass 4 — Dead code / dependency (E12)

`src/utils/security.ts` imported `developer-tools-detector` and exported `initSecurity()` that returned a
no-op ("Disabled for testing"). `main.tsx` called it. Module deleted, call removed, dependency uninstalled.

---

## Verification log

| Change                    | Check                                                        | Result |
| ------------------------- | ------------------------------------------------------------ | ------ |
| Type gate                 | `npm run tsc`                                                | exit 0, both projects |
| App types                 | `tsc -p tsconfig.app.json --noEmit`                          | 0 errors (was 34) |
| Node types                | `tsc -p tsconfig.node.json --noEmit`                         | 0 errors (was 5) |
| Lint                      | `eslint .`                                                   | 0 errors, 7 pre-existing warnings |
| Build                     | `npm run build`                                              | completes; SEO injected for 13 routes |
| Manifest                  | `grep 'rel="manifest"' dist/index.html`                      | exactly one, `/manifest.json` |
| PWA assets                | `ls dist/{apple-icon-180.png,_headers,sw.js,registerSW.js}`  | all present |
| Mojibake                  | `grep -rn "â€\|Â·\|â†" src/`                                 | 0 (was 1) |
| Dead dependency           | `grep developer-tools package.json`                          | none |
