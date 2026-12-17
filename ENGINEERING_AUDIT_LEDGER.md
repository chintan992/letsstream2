# Engineering Audit Ledger

Recursive senior-dev audit (security → correctness → robustness → performance → a11y → SEO → CI).
Companion to `UI_AUDIT_LEDGER.md`, which covers the visual/UX pass. Do not re-audit an item here;
pick a new one or extend its notes.

Legend **Status**: `fixed` = patched and verified · `open` = confirmed defect, not yet fixed ·
`accepted` = deliberate trade-off, documented · `blocked` = needs owner action.

Baseline at audit start (commit `3649cbb`): `tsc` clean · `eslint .` 0 errors / 7 warnings ·
`vitest` 55/55 · `npm audit` 0 high/critical, 12 moderate (dev tooling only).

Current state (64 findings): 58 fixed · 0 open · 5 accepted (E15, E16, E21, E25, E26) ·
1 closed by the owner rotating the leaked keys (E1).
Gate: `tsc` clean · `eslint .` 0 errors / 6 warnings · `vitest` 119/119 · `prettier --check` clean ·
`npm audit` 0 · `npm run build` ok.

---

## Findings

| ID  | Area        | Sev      | Status   | Finding                                                                                            |
| --- | ----------- | -------- | -------- | -------------------------------------------------------------------------------------------------- |
| E1  | security    | critical | blocked  | Real Gemini + TMDB keys committed in git history of a **public** repo                              |
| E2  | deps        | low      | fixed    | 12 moderate advisories (eslint/minimatch/workbox glob) → 0 via bumps + overrides                   |
| E3  | ci          | critical | fixed    | `npm run tsc` typechecked **zero files**; 34 real errors were hidden                               |
| E4  | pwa         | med      | fixed    | Two `<link rel="manifest">` pointing at divergent manifests                                        |
| E5  | pwa         | med      | fixed    | `apple-touch-icon` and two `includeAssets` entries 404'd                                           |
| E6  | pwa         | low      | fixed    | `favicon.ico` declared `type="image/svg+xml"`; theme colours disagreed                             |
| E7  | pwa         | med      | fixed    | Manifest registered a `mailto` protocol handler for a nonexistent route                            |
| E8  | security    | high     | fixed    | No security headers (HSTS/nosniff/referrer/COOP) on either host                                    |
| E9  | correctness | high     | fixed    | `MovieImages` used undefined `index` in map → ReferenceError on image grid                         |
| E10 | correctness | med      | fixed    | `VideoSource` getters advertised async results the player cannot await                             |
| E11 | correctness | low      | fixed    | Duplicate `CrewMember` type export made `@/utils/api` ambiguous                                    |
| E12 | dead code   | low      | fixed    | `initSecurity()` was a no-op stub pulling in an unused dependency                                  |
| E13 | correctness | low      | fixed    | Mojibake in `Player.tsx` comment (`â†/â†’`)                                                        |
| E14 | robustness  | med      | fixed    | `watch-history-context` effect had stale-deps warning; ref + justified disable                     |
| E15 | perf        | low      | accepted | ~47 `console.log` calls ship to production                                                         |
| E16 | data        | low      | accepted | Firestore list reads are unbounded, but every query is scoped to `user_id`                         |
| E17 | correctness | low      | fixed    | `src/utils/supabase.ts` renamed to `local-storage.ts` (it never used Supabase)                     |
| E18 | security    | low      | fixed    | `redirectTo` from router state is now restricted to same-origin paths                              |
| E19 | a11y        | med      | fixed    | Unlabeled search inputs, unnamed sports button, missing `<main>` on player                         |
| E20 | seo         | low      | fixed    | OG/Twitter image was the square 512 app icon, not a 1200x630 card                                  |
| E21 | robustness  | low      | accepted | 23 empty `catch {}` blocks reviewed — all intentional (storage parse/best-effort)                  |
| E22 | seo         | high     | fixed    | Every page had **two** canonicals/descriptions/titles; stale one won on SPA nav                    |
| E23 | a11y        | med      | fixed    | 380 nested `<button>` inside `<a>` on the homepage (MediaCard play chip)                           |
| E24 | a11y        | med      | fixed    | Player page's global Space/arrow shortcuts stole keys from focused controls                        |
| E25 | security    | low      | accepted | TMDB key ships in the client bundle; Firebase key is public by design                              |
| E26 | perf        | low      | accepted | Homepage renders ~380 cards / 541 lazy images; heavy but not broken                                |
| E27 | data        | high     | fixed    | In-memory dedupe compared raw `media_id`, so `"1771"` and `1771` stayed duplicates                 |
| E28 | dead code   | low      | fixed    | 116 unused locals/imports removed; `noUnusedLocals` + lint rule now on                             |
| E29 | data        | med      | fixed    | Restoring the same backup twice duplicated favourites/watchlist rows                               |
| E30 | ux          | low      | fixed    | `ContentRow` accepted `isLoadingMore` but showed nothing; `MediaActions` ignored `onViewDetails`   |
| E31 | a11y        | med      | fixed    | No skip-to-content link; keyboard users tabbed through the whole navbar                            |
| E32 | a11y        | med      | fixed    | Sports cards nested the favourite button inside the link; dead posters showed broken images        |
| E33 | correctness | high     | fixed    | video.js kept playing the **previous episode's** stream on episode change                          |
| E34 | dead code   | low      | fixed    | Dead inline `window.appBaseUrl` script and a stale service-worker comment                          |
| E35 | ux          | low      | fixed    | `offline.html` used an off-brand blue and ignored reduced-motion                                   |
| E36 | a11y        | med      | fixed    | Measured contrast: `text-white/40` 3.74:1, `/30` 2.59:1, `/20` 1.75:1                              |
| E37 | data        | med      | fixed    | Debounced page state was dropped on unmount; `clearState` could be undone by a pending write       |
| E38 | correctness | med      | fixed    | Aborted stream fetch hid the spinner for the request that replaced it                              |
| E39 | dead code   | med      | fixed    | `enhanceAppWithHaptics` never reached the rendered tree, so it did nothing                         |
| E40 | correctness | high     | fixed    | A TMDB network failure was reported as "Movie/TV not found" with no way to retry                   |
| E41 | correctness | high     | fixed    | Playback position was never saved (always 0), so Continue Watching never resumed                   |
| E42 | security    | med      | fixed    | `window.open(url, "_blank")` left `window.opener` writable (reverse tabnabbing)                    |
| E43 | robustness  | med      | fixed    | Corrupted `localStorage.searchHistory` crashed the search page during render                       |
| E44 | correctness | med      | fixed    | Movies filters were treated as absent-on-URL, so genre/sort reset (and were wiped) on reload/back  |
| E45 | correctness | med      | fixed    | The media-preference period selector was accepted and ignored                                      |
| E46 | a11y        | med      | fixed    | `/movie/:id` had no `<main>`, so the skip link target did not exist                                |
| E47 | security    | high     | fixed    | Email verification was enforced only in `signIn()`, so any other session path skipped it           |
| E48 | privacy     | high     | fixed    | Sign-in/sign-up sent the raw email address to Google Analytics and cached it in localStorage       |
| E49 | security    | med      | fixed    | No App Check, so the public API key allowed scripted account creation and Firestore quota abuse    |
| E50 | security    | med      | fixed    | `browserLocalPersistence` with no idle bound: a session never expired once established             |
| E51 | security    | med      | fixed    | Password policy was client-only and the error copy demanded 6 chars where the UI demanded 8        |
| E52 | tests       | med      | fixed    | Zero automated tests covered any auth flow (gate, redirects, reset, policy, sanitizer)             |
| E53 | security    | med      | fixed    | Firestore rules could not be deployed from the repo; `FireStoreRules.md` had already drifted       |
| E54 | correctness | med      | fixed    | `signUp` signed the unverified user in, so every provider ran for an account being bounced         |
| E55 | ux          | med      | fixed    | A missed verification email was unrecoverable: `sendVerificationEmail` had no caller               |
| E56 | security    | med      | fixed    | Simkl token was read from an unscoped `simkl_prefs` fallback and never revoked                     |
| E57 | ux          | low      | fixed    | Unverified sign-in fired the right toast and then "Login Failed – unexpected error"                |
| E58 | dead code   | low      | fixed    | `linkWithCredential` without re-auth, unreachable because the login page redirects signed-in users |
| E59 | correctness | low      | fixed    | Popup-blocked fallback toasted "successfully signed in" before the redirect actually completed     |
| E60 | correctness | low      | fixed    | Email was not trimmed/lower-cased on sign-in or sign-up (forgot-password already did)              |
| E61 | privacy     | low      | fixed    | Signed-in browsing data (`fdf_watch_history`, analytics queue, search history) survived logout     |
| E62 | robustness  | low      | fixed    | Nothing rendered until auth resolved, so a stuck listener meant a permanently blank app            |
| E63 | security    | low      | fixed    | The `from` redirect sanitizer accepted C0 control characters (`"/\t/evil.com"` → external)         |
| E64 | ux          | low      | fixed    | Enumeration-friendly error copy, indexable auth pages, undocumented Simkl allowlist env vars       |

---

## Pass 1 — Build/type gate (E3) and the errors it hid

`npm run tsc` was `tsc --noEmit` against the root `tsconfig.json`, which has `"files": []` and only
`references`. Without `--build`, `tsc` follows no references, so the command checked nothing and always
exited 0. CI's "Type check" step (`.github/workflows/pr-checks.yml`) and `npm run verify` both called it.

Fix: `"tsc": "tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit"`.

Enabling it surfaced **34 app errors + 5 node errors**. All fixed:

| File                                                         | Error                                                                              | Fix                                                                                          |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `components/movie/MovieImages.tsx`                           | `Cannot find name 'index'`                                                         | map callback now takes `(image, index)` — **was a runtime ReferenceError** on the images tab |
| `components/hero/HeroControls.tsx`                           | callback ref returned the assignment value                                         | block body                                                                                   |
| `components/PageTransition.tsx`, `navigation/MobileMenu.tsx` | `ease: "easeInOut"` widened to `string` vs `Variants`                              | annotated `Variants`                                                                         |
| `utils/types.ts`                                             | `MovieDetails`/`TVDetails` missing `vote_count`, `created_by`, `origin_country`    | added (optional)                                                                             |
| `utils/types/tv.ts`                                          | `created_by` required although `getTVDetails` never sets it                        | optional + exported `Creator`                                                                |
| `utils/types/tmdb.ts`                                        | `TMDBImagesResponse` missing `logos`; `TMDBImage` missing `iso_639_1`/`vote_count` | added                                                                                        |
| `utils/services/{movies,tv}.ts`                              | image fallbacks missing `logos`                                                    | added                                                                                        |
| `hooks/use-tv-details.tsx`                                   | local `Creator`/`Images` types drifted from the canonical ones                     | now imports shared types                                                                     |
| `components/tv/TVShowCreators.tsx`                           | local `Creator` required `profile_path`/`job`                                      | matches shared `Creator`                                                                     |
| `pages/Sports.tsx`                                           | reducer state widened `sortOrder` to `string`                                      | initial state `as SportsState`                                                               |
| `pages/Player.tsx`                                           | `iframeUrl` could be `Promise<…>`                                                  | see E10                                                                                      |
| `hooks/usePageStatePersistence.ts`                           | `SetStateAction` union not callable                                                | cast the function branch                                                                     |
| `utils/add-haptic-to-buttons.tsx`                            | React 19 `element.props` is `unknown`                                              | typed props interface + `ReactElement<Props>`                                                |
| `utils/api.ts`                                               | duplicate `CrewMember` star export                                                 | explicit `MovieDetails` re-export                                                            |
| `utils/services/backup-restore.ts`                           | read `data.data` off a value narrowed to `object`                                  | use the already-narrowed `innerData`                                                         |
| `functions/_lib/simkl-token.ts`                              | `ExecutionContext` not in scope                                                    | dropped the unused parameter                                                                 |
| `scripts/vite-simkl-plugin.ts`                               | `Uint8Array` not assignable to `RequestInit.body`                                  | documented cast to `BodyInit`                                                                |
| `workbox.d.ts`                                               | imported but "not a module"                                                        | `export {}` + import for augmentations                                                       |
| `vite.config.ts`                                             | `emitFile` on untyped plugin; removed `disableDevLogs` option                      | `: Plugin`, option dropped                                                                   |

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

A tested CSP was added later (see Pass 13): the first pass deliberately deferred `script-src`, and the
policy shipped only after a zero-violation Playwright run against the built bundle.

## Pass 3 — Secrets (E1) — needs owner action

`.env` was committed to the **public** repo `chintan992/letsstream2` (added in early history, removed in
`d8a3266`). It is still readable in history:

| Variable                | Class                  | Action                                                                           |
| ----------------------- | ---------------------- | -------------------------------------------------------------------------------- |
| `VITE_GEMINI_API_KEY`   | **billable secret**    | rotate/revoke in Google AI Studio; the feature was removed but the key is public |
| `VITE_TMDB_API_KEY`     | API key (v3)           | rotate in TMDB account; also ships in the client bundle by design                |
| `VITE_FIREBASE_API_KEY` | public by design       | no rotation; protected by rules + HTTP-referrer allowlist                        |
| `VITE_CUSTOM_API_URL`   | endpoint, not a secret | none                                                                             |

History rewriting (`git filter-repo`) is a destructive, force-push operation, so it is left to the owner.
Rotating the Gemini key is sufficient to neutralise the leak; purging history only stops re-discovery.

## Pass 4 — Dead code / dependency (E12)

`src/utils/security.ts` imported `developer-tools-detector` and exported `initSecurity()` that returned a
no-op ("Disabled for testing"). `main.tsx` called it. Module deleted, call removed, dependency uninstalled.

## Pass 5 — Rendered audit with a real browser

The in-app preview bridge timed out twice, so this used Playwright driving system Chrome against
`scripts/serve-dist.cjs` (which serves the per-route prerendered HTML, unlike `vite preview`'s SPA
fallback). Scripts were throwaway and deleted; findings are reproducible from the commands below.

### E22 — duplicated and stale SEO tags (high)

`inject-seo.cjs` writes per-route `<title>`, canonical, description, OG and Twitter tags into the
prerendered HTML. React Helmet then renders its own copies on hydration. Result, measured on
`/movie`:

- `link[rel=canonical]` → 2 elements, `meta[name=description]` → 2, `title` → 2.
- After an in-app navigation `/` → `/movie`, the **first** canonical was still
  `https://letsstream.chintan992.dev/` while the URL was `/movie`, because the prerendered tag is never
  updated by the SPA.

Fix: every tag `inject-seo.cjs` writes now carries `data-static-seo`; `App` removes those nodes once
Helmet has rendered, leaving Helmet as the single owner of the head. Verified: exactly one canonical,
and it follows client-side navigation (`/movie` → `…/movie`), while the static HTML still carries the
correct tag for crawlers that do not execute JS.

### E23 — interactive elements nested inside anchors (med)

`MediaCard` wrapped the whole card in `<Link>`, including the overlay "Play" button: 380 `a button`
matches on `/`, 20 on `/movie`. Nested interactives are invalid HTML and confuse screen readers.

Fix: stretched-link pattern. The link now wraps only the title and stretches over the card with
`after:absolute after:inset-0`; the overlay is `pointer-events-none` with the Play button
`pointer-events-auto relative z-20`, and the favourite/watchlist controls stay siblings above it.
Verified with Playwright: nested interactives → 0; poster click → `/movie/1368337`; Play click →
`/watch/movie/1368337`; favourite click stays on `/movie` and shows the auth toast; screenshot shows
no visual change.

### E19 — accessibility labels and landmarks (med)

- Navbar, `/search`, `/sports` filter and the episode sidebar inputs relied on `placeholder` alone.
  All four now have `aria-label`s.
- The sports match favourite button was icon-only; it now has an accessible name and `aria-pressed`.
- `/watch/movie/:id` had no `<main>`; the player container is now the main landmark.
- Re-measured every route: 0 unnamed visible buttons, 0 unlabeled inputs, `<main>` present everywhere.

### E24 — keyboard shortcuts hijacked focused controls (med)

`VideoJsPlayer` bound Space and the arrow keys on `window` and called `preventDefault` whenever the
player existed. With a button focused, Space activated playback instead of the button, and arrow keys
could not scroll the page. The handler now ignores events from buttons, links, menu items, selects and
contenteditable regions, and ignores modifier-key combos.

## Pass 6 — Dependencies (E2)

`npm audit` reported 12 moderate advisories, all in dev tooling: the `minimatch` DoS reached through
`eslint`/`typescript-eslint` and through `glob` in `workbox-build`.

- Bumped `eslint` 10.14 → 10.15 and `typescript-eslint` 8.72 → 8.73 (the patched releases).
- Added `overrides` for `glob: ^14.0.6` and `minimatch: ^11.0.9`, which are the fixed versions and are
  only used by build-time tooling (verified with `npm ls`: nothing else depends on them).
- `npm audit` → **0 vulnerabilities**. `eslint`, `vitest` and `npm run build` all still pass, so the
  overrides did not break the toolchain.

## Pass 7 — Watch-history identity (E27)

`utils/watch-history-utils.ts` deduplicated on `` `${media_type}-${media_id}` `` and compared ids with
`!==`. SIMKL wrote `media_id` as a quoted string, so `"1771"` and `1771` produced two keys and two cards.
`lib/watch-history-dedupe.ts` (Pass 0 work) cleans Firestore, but nothing stopped the in-memory merge from
recreating the duplicate. Both now normalise through a `mediaKey(type, id)` helper that stringifies the
id; 6 unit tests added in `utils/watch-history-utils.test.ts` (merge, recency, distinct media, invalid
dates, and the numeric-string case for both helpers).

## Pass 8 — Dead props hiding missing UI (E30)

Enabling `noUnusedLocals` over the now-real type project surfaced 116 unused symbols. Most are cosmetic
(`import React` under the automatic JSX runtime, unused icons), but two were functional:

- `ContentRow` took `isLoadingMore` and rendered nothing, so infinite scroll gave no feedback. It now
  renders a spinner with `role="status"`. The unused `onLoadMore` prop was removed (no call sites).
- `MediaActions` took `onViewDetails` and `mediaType` and never rendered a details action. It now renders
  an `aria-label="View details"` button wired to `onViewDetails`; the unused `mediaType` prop was dropped.
  Verified at 390px and 1440px: the header still fits, and the button navigates to `/movie/550`.

The remaining unused imports are logged as E28 rather than mass-edited, because they have no runtime
effect and touching ~40 files would bury the behavioural fixes.

## Pass 9 — Skip link and sports cards (E31–E32)

- Added `components/SkipToContent.tsx`, the first focusable element in the app. It is visible only on
  focus and moves focus to the page's `<main>` (setting `id`/`tabindex` imperatively so no page markup
  had to change). Verified: first Tab reveals "Skip to main content", Enter focuses `<main id="main-content">`.
- `SportMatchCard` had the same nested-interactive problem as `MediaCard` (34 on `/sports`) and no
  `onError` on the poster, so the upstream feed's dead `thumbs.poocloud.in` host rendered broken images.
  Applied the stretched-link pattern and a trophy-placeholder fallback. Verified: nested → 0, broken
  images → 0, favourite click stays on `/sports`, card click → `/sports/player/27493`.

## Pass 10 — Idempotent restore (E29)

Restore merges and never deletes, so restoring the same file twice appended a second copy of every
favourite and watchlist row. The restore loop now reads the user's existing `(media_type, media_id)`
pairs for each collection first (a failed pre-read only logs and falls back to the old behaviour) and
skips rows already present. Skipped counts are surfaced in the result UI alongside added/updated/errors.

## Pass 11 — Player lifecycle, offline page, contrast (E33–E36)

### E33 — stale stream on episode change (high)

`VideoJsPlayer` initialises video.js once (guarded by `playerRef.current`) and only changes source
through the user's picker. The watch route keeps the same component mounted when `season`/`episode`
change, so with an API source the player kept playing the **previous episode**. The player is now keyed on
`${mediaType}-${id}-${season}-${episode}` in `Player.tsx`, and additionally on the first stream URL in
`VideoPlayer.tsx` so a new/refreshed stream set also re-creates it. Not exercisable locally (the source
API rejects this origin), so this one is reasoned + typechecked; the iframe path was already keyed on its
URL and behaved correctly.

### E34–E35 — dead inline script and the offline page

- `index.html` set `window.appBaseUrl`/`appBasePath`, which nothing reads. Removed, along with a stale
  comment claiming service-worker registration lived in `src/utils/register-sw.ts` (it is injected by
  `vite-plugin-pwa`). One fewer inline script also keeps a future CSP simpler.
- `public/offline.html` still used the old blue (`#3b82f6`) and grey palette and animated regardless of
  `prefers-reduced-motion`. Aligned to `#09090b`/`#e63462` and added a reduced-motion block.

### E36 — measured contrast

Computed against `#09090b`: accent 4.77:1, muted 7.76:1, `white/70` 9.71, `/60` 7.34, `/50` 5.32,
`/40` **3.74**, `/30` **2.59**, `/20` **1.75**. Fixed the meaningful cases: the player's remaining-time
text and quality badge, and the sports "Active:" label now use `/60`; semantic empty/error icons moved
from `/30`/`/20` to `/40` (≥3:1 non-text). Decorative separators and icon-only controls already had
labels and were left alone.

## Pass 13 — Content-Security-Policy (E8 extension)

Shipped in `public/_headers` and `netlify.toml`:

```
default-src 'self'
script-src 'self' googletagmanager.com gstatic.com apis.google.com google.com
style-src 'self' 'unsafe-inline' fonts.googleapis.com
img-src 'self' data: blob: https:
font-src 'self' data: fonts.gstatic.com
connect-src 'self' https: wss:
media-src 'self' blob: https:
frame-src 'self' https:
worker-src 'self' blob:  ·  manifest-src 'self'
object-src 'none'  ·  base-uri 'self'  ·  form-action 'self'
frame-ancestors 'none'  ·  upgrade-insecure-requests
```

`script-src` has **no** `'unsafe-inline'`: the built shell contains no inline scripts, and JSON-LD blocks
are data rather than executable script (no violation was reported on detail pages that emit them).
`style-src` needs `'unsafe-inline'` because Tailwind/Radix/motion write inline styles. `img`/`media`/
`frame`/`connect` keep `https:` because posters come from TMDB and sports hosts, and the player embeds
third-party streaming iframes whose hosts change without notice — an explicit list would break playback.

How it was verified: a small proxy re-served `dist/` with the exact header value parsed back out of
`_headers`/`netlify.toml`, then Playwright loaded 12 routes and recorded every console message matching
`Content Security Policy` / `Refused to …`, every failed request, and every image with
`naturalWidth === 0`. Result: **0 violations**, all images loaded (541/541 on the homepage), service
worker registered. The one thing the first candidate broke — the Google Fonts stylesheet — was found
this way and fixed by allowing `fonts.googleapis.com` in `style-src` and `fonts.gstatic.com` in
`font-src`. Remaining failed requests are pre-existing and unrelated: the dead `thumbs.poocloud.in`
poster host (already handled with a fallback) and the local video-source API rejecting this origin.

X-Frame-Options was aligned from `SAMEORIGIN` to `DENY` to match `frame-ancestors 'none'` (modern
browsers honour the CSP, older ones the header).

## Pass 12 — Bundle secrets (E25)

Scanned `dist/` for key-shaped strings: only the Firebase web API key (public by design, protected by
rules + referrer allowlist) and the TMDB v3 key (read by the browser to call TMDB directly) are present.
The leaked Gemini key and `SIMKL_CLIENT_SECRET` do **not** appear in the bundle.

## Pass 14 — Authentication pipeline (E47–E64)

Scope: auth context, sign-in/sign-up/forgot-password pages, `ProtectedRoute`, Firebase init, Firestore +
Storage rules, Simkl OAuth, session/token storage, analytics payloads, CI coverage. The credentials
layer was sound (Firebase-managed, no secrets or tokens in the bundle, no token logging, default-deny
rules with per-owner scoping, PKCE + HttpOnly state cookie for Simkl); every finding below is about an
_enforcement boundary_ or a session/UX hole around it.

### E47 — the verification gate was client-side only (high)

`signIn()` checked `emailVerified`, signed out and threw. Nothing else did:

- `onAuthStateChanged` published any user, so a persisted session, a redirect result, or a session that
  survived a failed `signOut` skipped the gate entirely.
- The gate cannot be enforced from the browser anyway. The web API key is public (E25), so
  `POST identitytoolkit…/accounts:signUp` mints an ID token for an unverified account, and
  `firestore.rules` only tested `request.auth != null`.

Fix: the gate now runs in the `onAuthStateChanged` handler too (any unverified session is ended), and
`firestore.rules`'s `isAuthenticated()` requires `request.auth.token.email_verified == true`, which also
gates `isOwner`/`isResourceOwner`/`isRequestOwner` and therefore every collection. `email_verified` is in
the ID token for password and Google users and absent for anything else, so the rule fails closed.

Owner action: rules ship with `firebase deploy --only firestore:rules` (see E53). Accounts created
before verification existed are now pushed to the verification flow instead of failing with
`permission-denied`, because the client gate signs them out first and the login page offers a resend.

### E48 — the email address was sent to Google Analytics (high)

`Login`/`Signup` called `trackEvent({ name: "user_login", params: { method, email } })`. GA4's terms
forbid PII in event parameters, and `analytics-offline` serialised the same payload into
`localStorage`. Fix: the call sites send only `method`, and `trackEvent` sanitises every payload through
`src/lib/analytics-privacy.ts` (sensitive key fragments and address-shaped values). Queued events
written before the fix are dropped on load instead of replayed.

### E49 — App Check

`firebase/app-check` is initialised right after `initializeApp` (and for the auxiliary auth app) when
`VITE_RECAPTCHA_SITE_KEY` is set. No-op otherwise, so nothing breaks before the key exists, and a failed
init warns instead of taking the app down. Vendor Firebase chunk grew 705,711 → 719,941 bytes (+2 %).

Owner action: register the web app in the console, add the debug token printed in local dev, then
enable enforcement per product. Enforcement is deliberately not automatic — turning it on before the
app is registered would fail every request.

### E50 — session lifetime (med)

`browserLocalPersistence` + non-expiring refresh tokens meant a session lasted until explicit sign-out.
Added an idle bound (`src/utils/auth-session.ts`): activity is timestamped at most once a minute, checked
at mount and every minute, and an expired session is ended with a specific toast. Configurable via
`VITE_SESSION_IDLE_TIMEOUT_DAYS` (default 30, `0` disables). Keyed on `uid` rather than the `user` object,
so an hourly token refresh is not mistaken for user activity.

Accepted, not fixed: re-authentication before profile edits and no refresh-token revocation on sign-out.
The only sensitive mutation the app exposes is display name/photo (there is no change-email or
change-password UI), and revoking refresh tokens would sign the user out of every other device — a
different, destructive action than "sign out here".

### E51 — password policy (med)

The validator requires 8 characters plus lower/upper/digit/symbol, while `auth/weak-password` told users
"at least 6 characters" (Firebase's own floor). The error copy now states the enforced rule, a
`auth/password-does-not-meet-requirements` mapping was added, and sign-up sets
`autoComplete="new-password"` so password managers generate instead of suppressing. A test asserts the
copy and the validator agree.

Owner action: set the matching server-side policy (Firebase console → Authentication → Settings → Password
policy) so the rule is not only enforced in the UI.

### E52 — coverage (med)

Every auth flow was untested, and the global setup mocks `@/hooks/auth-context` wholesale, which is how
the gate and the double-toast bug survived. Added `src/hooks/auth-context.test.tsx` (real provider via
`importActual`: unverified sign-in, auth-state gate, normalisation, single-toast reporting, sign-up off
the main session, resend, Google redirect/cancel outcomes, idle expiry, logout purge) plus
`safe-redirect`, `auth-session`, `analytics-privacy` and `password-validation` tests. 77 → 119 tests.

### E53–E54, E56 — session and deployment integrity

- `signUp` created the account on the **main** app, so the unverified user was briefly signed in and every
  provider ran for them; a failed `signOut` was swallowed. Account creation and verification re-sends now
  run on a secondary in-memory app (`src/lib/firebase-auth-aux.ts`), so the main session never sees them.
- Added `firebase.json` + `.firebaserc` + `storage.rules`, so rules are deployable and reviewable. The
  Storage rules pin writes to `users/{uid}/`, images only, < 5 MB, verified user. `FireStoreRules.md` was a
  stale duplicate that had already lost the `simklSync` block; it is now a pointer to `firestore.rules`.
- `user-preferences` no longer reads the device-scoped legacy `simkl_prefs` blob (a stale token from a
  previous user on the same browser could be adopted by the next account when the cloud read failed).
  `ProfileEditModal` validates against an explicit MIME allowlist instead of `image/*` (SVG excluded) and
  derives the storage extension from the type, not the filename.

### E55, E57–E64 — the user-visible tail

- A missed verification email was unrecoverable: `sendVerificationEmail` required an authenticated
  session and had no caller. Replaced with `resendVerificationEmail(email, password)` (aux app), surfaced
  on the login page as an inline action that reuses the credentials already typed.
- Expected errors were re-thrown into the generic catch, so an unverified sign-in toasted "Email Not
  Verified" _and_ "Login Failed – an unexpected error occurred". Typed `AuthFlowError`s now return from
  `reportAuthError` without a second toast; tests pin one toast per attempt.
- Removed the unreachable, non-re-authenticated `linkWithCredential` branch (the login page redirects
  signed-in users, so `auth.currentUser` was always null there).
- `signInWithGoogle` now returns `"signed-in" | "redirecting" | "cancelled"`; the popup-blocked fallback
  no longer toasts success and navigates while the page is being handed to Google.
- Email is trimmed and lower-cased once, at the context boundary (`utils/auth-input.ts`).
- Logout purges device-local user data (`fdf_watch_history`, legacy `simkl_prefs`, `searchHistory`, the
  analytics queue) — `src/utils/local-data-cleanup.ts`.
- Auth resolution has a 10 s watchdog, so a stuck listener renders the app instead of a blank screen.
- `sanitizeRedirectPath` resolves the candidate against `window.location.origin` instead of matching a
  regex; `"/\t/evil.example"` was accepted by `/^\/(?!\/|\\)/` and resolves off-origin.
- Enumeration-friendly copy softened (`email-already-in-use`, `user-not-found`, `wrong-password` now say
  "we couldn't sign you in" rather than confirming an account exists); `/login` and `/signup` are
  `noIndex`; `.env.example` documents `SIMKL_ALLOWED_ORIGINS`, `SIMKL_ALLOWED_REDIRECT_URIS`,
  `VITE_RECAPTCHA_SITE_KEY` and `VITE_SESSION_IDLE_TIMEOUT_DAYS` — the Simkl endpoints return 403 when the
  allowlists are unset, and neither was documented.

---

## Verification log

| Change              | Check                                                          | Result                                                           |
| ------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------- |
| Type gate           | `npm run tsc`                                                  | exit 0, both projects                                            |
| App types           | `tsc -p tsconfig.app.json --noEmit`                            | 0 errors (was 34)                                                |
| Node types          | `tsc -p tsconfig.node.json --noEmit`                           | 0 errors (was 5)                                                 |
| Lint                | `eslint .`                                                     | 0 errors, 6 pre-existing warnings                                |
| Build               | `npm run build`                                                | completes; SEO injected for 13 routes                            |
| Manifest            | `grep 'rel="manifest"' dist/index.html`                        | exactly one, `/manifest.json`                                    |
| PWA assets          | `ls dist/{apple-icon-180.png,_headers,sw.js,registerSW.js}`    | all present                                                      |
| Mojibake            | `grep -rn "â€\|Â·\|â†" src/`                                   | 0 (was 1)                                                        |
| Dead dependency     | `grep developer-tools package.json`                            | none                                                             |
| SEO uniqueness      | Playwright: count canonical/description/title per route        | 1 each (was 2)                                                   |
| SEO after SPA nav   | click Home → Movies, read canonical                            | `…/movie` (was `…/`)                                             |
| Nested interactives | Playwright: `a button, a a, button button`                     | /movie 0 (was 20), / 0 (was 380)                                 |
| Card interactions   | poster / Play / favourite clicks                               | details / player / stays put                                     |
| Labels & landmarks  | Playwright sweep of 6 routes                                   | 0 unlabeled inputs, 0 unnamed buttons, `<main>` everywhere       |
| Dependencies        | `npm audit`                                                    | 0 vulnerabilities (was 12 moderate)                              |
| Bundle secrets      | grep `dist/` for Gemini key + SIMKL secret                     | neither present                                                  |
| Movie retry / 404   | Playwright: bogus id vs blocked TMDB, then retry               | "not found" (no retry) vs error + retry loads the movie          |
| Page state flush    | `vitest` hook test, unmount inside the debounce window         | value persisted (failed before the fix)                          |
| Stream fetch        | `vitest` hook test, source switched mid-flight                 | spinner stays with the newest request                            |
| Movies filters      | Playwright: change sort, reload, open a card, go back          | "Highest Rated" survives all three                               |
| Movies URL params   | Playwright: `/movie?genre=28&sort=title`                       | URL wins: Title (A-Z) + Action                                   |
| Corrupted storage   | Playwright: `searchHistory = {"bad":true}`                     | page renders, no errors                                          |
| Playback progress   | `clampResumeTime` unit tests (4 cases)                         | stale position clamped, unknown duration passed through          |
| CSP                 | Playwright, 12 routes, exact shipped header                    | 0 violations, 541/541 homepage images, SW registered             |
| CSP (negative)      | same run without `fonts.googleapis.com` in style-src           | violation reported → allowlist corrected before shipping         |
| OG card             | `dist/og-image.png` + prerendered/runtime meta                 | 1200x630, one og:image + one twitter:image, alt text present     |
| Unused checks       | `tsc --noUnusedLocals --noUnusedParameters`                    | 0 errors, both projects (was 116)                                |
| Auth gate (client)  | `auth-context.test.tsx`: unverified sign-in + auth-state event | session ended, `signOut` called, one toast                       |
| Auth gate (server)  | `firestore.rules`: `email_verified` guard, brace balance       | guard on `isAuthenticated()`, 37/37 braces, `simklSync` kept     |
| Analytics PII       | `analytics-privacy.test.ts` (10 cases)                         | email/token/address-shaped values dropped; queued replays purged |
| Redirect sanitiser  | `safe-redirect.test.ts` incl. `"/\t/evil.example"`             | off-origin results 0 (was 1)                                     |
| Session idle bound  | `auth-session.test.ts` + provider test with 40-day marker      | session ended, marker cleared                                    |
| Password policy     | `password-validation.test.ts`                                  | copy and validator both require 8 chars + 4 classes              |
| Toast count         | `auth-context.test.tsx` asserts `toast` call count             | exactly 1 per attempt (was 2 for unverified sign-in)             |
| Sign-up session     | `auth-context.test.tsx`: `createUnverifiedAccount` path        | main auth never signs in; no provider runs                       |
| Logout purge        | `auth-context.test.tsx`: device data + queue                   | `fdf_watch_history` and activity marker removed                  |
| Auth tests          | `vitest run`                                                   | 119/119 pass (was 77, 0 auth)                                    |
| Auth type gate      | `npm run tsc`, `eslint .`, `prettier --check .`                | exit 0 · 0 errors / 6 pre-existing warnings · clean              |
| Auth build          | `npm run build` + `bundle:size`                                | ok, 110 chunks / 2795 KiB; firebase chunk +2 % (App Check)       |
| Rules deployable    | `firebase.json`, `.firebaserc`, `storage.rules` present        | `firebase deploy --only firestore:rules,storage` resolves        |
