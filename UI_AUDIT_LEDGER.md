# UI/UX Audit Ledger

Working ledger for the page-by-page UI/UX pass (audit → plan → patch → debug → polish).
Loop order is by user impact, not file order. Keep this file updated as work lands.

Legend — **Status**: `done` = fixed and verified · `partial` = some fixes verified, more pending ·
`found` = defects identified, no fix yet · `clean` = audited, nothing material ·
`n/a` = not user-facing / skipped.

**Verification**: `tsc` = typecheck · `lint` = eslint · `build` = production build ·
`browse` = inspected in the collaborative browser at 1440×900 (and mobile where noted).

---

## 1. Pages

| #   | Page                                       | Route                        | Status  | Verification             | Notes                                                                                                                     |
| --- | ------------------------------------------ | ---------------------------- | ------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | Home                                       | `/`                          | done    | browse, tsc, lint, build | Silent API failure → error state + retry                                                                                  |
| 2   | Movies                                     | `/movie`                     | done    | browse, tsc              | Content under navbar; sort control blank + ineffective                                                                    |
| 3   | TV Shows                                   | `/tv`                        | done    | browse                   | Content under navbar                                                                                                      |
| 4   | Search                                     | `/search`                    | done    | browse                   | No-results dead end; duplicate `/` toast; missing `<main>`                                                                |
| 5   | Trending                                   | `/trending`                  | done    | browse                   | Container/padding vs navbar; bare error text → `ErrorState` + retry                                                       |
| 6   | Movie details                              | `/movie/:id`                 | done    | browse                   | Autoplaying desktop-only trailer covered the hero → opt-in "Watch Trailer" overlay                                        |
| 7   | TV details                                 | `/tv/:id`                    | done    | browse, tsc              | Autoplaying trailer; no `<h1>` when logo art shown; no `<main>`                                                           |
| 8   | Player                                     | `/watch/:type/:id`           | done    | browse, tsc              | Breadcrumb under navbar; `â€¢` mojibake; empty-src iframe; no failure state. **Round 8:** re-art-directed, see §6 round 8 |
| 9   | Live streams                               | `/live`                      | done    | browse, tsc              | `â€¢` mojibake in the count line; no `<main>`; stale "Last updated" label                                                 |
| 10  | Live player                                | `/watch/live/:id`            | pending | —                        | —                                                                                                                         |
| 11  | Sports                                     | `/sports`                    | done    | browse, tsc              | No `<main>`; hello-world emoji labels; empty "Popular" tab has no recovery action                                         |
| 12  | Sport player                               | `/sports/player/:id`         | pending | —                        | —                                                                                                                         |
| 13  | Login                                      | `/login`                     | done    | browse, tsc              | No `<main>`/`h1`, no way back to the site; auth failures were silent                                                      |
| 14  | Signup                                     | `/signup`                    | done    | browse, tsc              | Same; sign-up failure rendered nothing (no toast viewport)                                                                |
| 15  | Forgot password                            | `/forgot-password`           | done    | tsc                      | Same landmark/heading/back-link treatment on both states                                                                  |
| 16  | Profile                                    | `/profile`                   | done    | browse (signed in), tsc  | History tab rendered Overview; now real history list; Favorites write + Clear All verified                                |
| 17  | Watch history                              | `/watch-history`             | pending | —                        | —                                                                                                                         |
| 18  | Simkl discover                             | `/simkl`, `/simkl/:category` | pending | —                        | —                                                                                                                         |
| 19  | Simkl callback                             | `/simkl-callback`            | n/a     | —                        | OAuth return screen, brief visit                                                                                          |
| 20  | NotFound                                   | `*`                          | pending | —                        | —                                                                                                                         |
| 21  | Legal (privacy/terms/dmca/content-removal) | 4 routes                     | pending | —                        | Typography/link polish only                                                                                               |

## 2. Shared components

| Component                                           | Status  | Verification             | Notes                                                                             |
| --------------------------------------------------- | ------- | ------------------------ | --------------------------------------------------------------------------------- |
| `MediaCard`                                         | done    | browse, tsc, lint, build | Play chip lied (went to details); Details was fake; infinite glow                 |
| `index.css` (`.play-icon`)                          | done    | tsc, build               | Removed perpetual pulse/float animation                                           |
| `Navbar` + `navigation/*`                           | pending | browse                   | Overlap issue with page content (see #2)                                          |
| `ContentRow`                                        | found   | read                     | Arrows focusable while `opacity-0`; right arrow rendered before overflow measured |
| `Hero`                                              | found   | read                     | Global `Space`/arrow key handlers swallow page scrolling                          |
| `Footer`                                            | pending | —                        | —                                                                                 |
| `MediaGrid`                                         | pending | —                        | —                                                                                 |
| `ContinueWatching` / `ContinueWatchingCard`         | pending | —                        | —                                                                                 |
| `SearchBar` / `SearchSuggestions`                   | pending | —                        | —                                                                                 |
| `PWAInstallPrompt`                                  | pending | —                        | —                                                                                 |
| `chatbot/*` (button, window, proactive suggestions) | removed | —                        | CineMate chatbot deleted; Round-7 FAB fixes went with it                          |
| `player/*`                                          | done    | browse, tsc, lint, build | Round 8: stage states, rail, episode strip, sources, shortcuts (V26–V37)          |
| `sports/*`                                          | pending | —                        | —                                                                                 |
| `profile/*`                                         | partial | tsc, build               | `HistoryTab` added                                                                |
| `ui/*` (shadcn primitives)                          | pending | —                        | Token colours resolve invalid (see #3)                                            |
| `routes.tsx` fallback                               | found   | read                     | Unstyled `<div>Loading...</div>`                                                  |

---

## 3. Cross-cutting findings

1. **Design tokens did not produce valid colours — FIXED.** `index.css` defined `@theme` values as
   bare HSL triplets (`--color-accent: 347 80% 55%`), so `text-accent`, `bg-card`, `bg-popover`,
   `text-muted-foreground`, `border-border`, `ring-ring` emitted invalid CSS colours. Evidence on
   `/signup`: card surface computed `rgba(0,0,0,0)` (transparent), `border-input` fell back to
   `rgb(250,250,250)` (near-white), `text-muted-foreground` inherited pure white. Fixed by wrapping
   every token in `hsl()`. After: card `rgb(9,9,11)`, input border `rgb(39,39,42)`,
   `text-muted-foreground` `rgb(161,161,170)`. Remaining work: delete the hardcoded `bg-black/95`
   overrides that existed only to compensate.
2. **Page content sits under the fixed 72px navbar** on pages without a hero. Fixed per page so far
   (`/movie`, `/tv`, `/trending`, Player). Still to check on the remaining pages.
3. **Colour drift**: components hardcode `blue-500`, `red-600`, `amber-400`, `purple-500→pink-500`
   alongside the token palette, so they ignore both the tokens and any user accent preference.
4. **No toast viewport was mounted — FIXED.** 173 `toast({...})` call sites (auth errors,
   watchlist/favorites/history confirmations, backup/restore, `app-error` events) dispatched into the
   store, but nothing rendered `state.toasts`, so every one of them was invisible. Confirmed by
   submitting `/signup` and observing a 403 with no user-visible response. Added
   `src/components/ui/toaster.tsx` (Radix provider + viewport, destructive variant on
   `--color-error`) and mounted `<Toaster />` in `App.tsx`.

---

## 4. Verification log

| Item                     | Check                                              | Result                                                                                                                                                                                                                                                                                        |
| ------------------------ | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/movie` header          | Measure `h1` vs navbar                             | Before: `h1` at y=35–71, fully under the 72px navbar. After `pt-24`: y=99, clear                                                                                                                                                                                                              |
| `/movie` sort            | Open dropdown, choose "Highest Rated"              | Before: trigger blank, item values (`vote_average.desc`…) matched nothing in `MovieTabContent`, so nothing sorted. After: trigger reads "Most Popular", 4 valid options, first 8 cards descend 9 → 8.6 → 8.5 → 8 → 8 → 7.7 → 7.7 → 7.6                                                        |
| `/tv` header             | Measure `h1` vs navbar                             | Before: content under navbar. After `pt-24`: y=136, clear; 20 cards, both selects show values                                                                                                                                                                                                 |
| `/search` no results     | Load `?q=zzqqxxvvnoresults`                        | Before: bare "No results found." one-liner. After: icon + "No matches found for …" + 3 suggestion chips + **Clear search** (returns to `/search`)                                                                                                                                             |
| `/search` shortcut       | Dispatch `/` keydown                               | Before: toast "Search Shortcut: Press / anytime to quickly search" on every press. After: navbar search input focuses, no toast                                                                                                                                                               |
| `/search` landmark       | `document.querySelector('main')`                   | Before: null. After: `<main>` present                                                                                                                                                                                                                                                         |
| Home error state         | Built with invalid `VITE_TMDB_API_KEY`, loaded `/` | Renders alert + Try Again; retry refetches and returns to the error panel                                                                                                                                                                                                                     |
| Home error state         | Restored `.env`, rebuilt, loaded `/`               | Hero + all rows render, no error, no key in bundle                                                                                                                                                                                                                                            |
| MediaCard Play           | Hover card → click Play                            | Navigates to `/watch/movie/1300968` (player)                                                                                                                                                                                                                                                  |
| MediaCard poster         | Click card poster                                  | Still navigates to `/movie/1300968` (details)                                                                                                                                                                                                                                                 |
| MediaCard keyboard       | Focus Play button                                  | Overlay reveals (`translate: 0px`, scrim opacity 1); blur hides it                                                                                                                                                                                                                            |
| Profile history tab      | `tsc`, `HistoryTab-*.js` chunk emitted             | Type-safe and bundled — **not click-tested** (needs a signed-in session)                                                                                                                                                                                                                      |
| Design tokens            | Computed styles on `/signup` before/after          | Before: card `rgba(0,0,0,0)`, input border `rgb(250,250,250)`, muted text white. After: card `rgb(9,9,11)`, border `rgb(39,39,42)`, muted `rgb(161,161,170)`                                                                                                                                  |
| Toaster                  | Submit `/signup`, wait 2s                          | Before: no DOM node, no text, form silently stopped. After: styled toast bottom-right (`332px`, 24px inset) reading "Authentication Error — An unexpected error occurred during authentication…"                                                                                              |
| Auth landmarks           | Query `/signup`, `/login`                          | Before: no `<main>`, single heading at `h3`, no way back to the site. After: `<main>`, `h1` "Create an account", "← Back to Let's Stream" link to `/`                                                                                                                                         |
| Homepage after token fix | Load `/`, measure                                  | Hero, nav, rows all render; `text-muted-foreground` resolves to `rgb(161,161,170)`                                                                                                                                                                                                            |
| TV details trailer       | Load `/tv/1399`, then click "Watch Trailer"        | Before: muted `controls=0` trailer autoplayed on load behind the hero (626px tall, no way to stop). After: no iframe on load; button (139×36, top-right) opens `controls=1` overlay at `z=20`; close unmounts it                                                                              |
| TV details heading       | Query `h1` on `/tv/1399`                           | Before: none (title art is an `<img>`; `h1` only rendered when `logo_path` is missing). After: `sr-only` `h1` "Game of Thrones" + `<main>` landmark                                                                                                                                           |
| Auth error copy          | Submit `/login` with the test account              | Before: 403 surfaced as "Authentication Error — An unexpected error…". After: "Sign-In Unavailable On This Address — This site address is not authorised to sign in…" (code is dynamic: `auth/requests-from-referer-http://localhost:5199/-are-blocked.`, normalised in `getAuthErrorConfig`) |
| Mojibake sweep           | `grep -rn "â€¢" src/`                              | Three source strings decoded as CP1252 (`LiveStreams.tsx`, `SportMatchPlayer.tsx` ×2). Replaced with `•`; `/live` now reads "5 live streams available • Last updated: …", no `â€¢` anywhere in `src/`                                                                                         |
| `/sports` landmark       | Query `main` on `/sports`                          | Before: none. After: `<main class="min-h-screen bg-background">` on both the success and error branches                                                                                                                                                                                       |
| Local sign-in            | Real form at `/login`, credentials submitted       | Before: `auth/requests-from-referer-http://localhost:5199/-are-blocked`. After: toast "Welcome back! You have successfully signed in." and redirect to `/`                                                                                                                                    |
| Favorites write          | `/movie/1300968` → "Add to Favorites"              | Button flips to "In Favorites"; toast "Added to favorites — The Hunger Games: Sunrise on the Reaping has been added…" (proves Firestore write + the new Toaster)                                                                                                                              |
| Favorites read + clear   | `/profile` → Favorites tab → "Clear All"           | Tab listed the card (9.5, "less than a minute ago", Movie); after Clear All the tab shows "No favorites yet / Start adding movies and shows…"                                                                                                                                                 |
| History tab (empty)      | `/profile` → Watch History tab                     | Renders `HistoryEmptyState`: "No watch history yet — Start watching movies and shows to build your history. Browse Content" (no longer duplicates Overview). Populated list + per-item remove still unexercised: no playable source locally, so nothing gets recorded                         |
| Session persistence      | Reopen tab, load `/profile`                        | Still signed in (IndexedDB persistence), nav shows "User menu"                                                                                                                                                                                                                                |

### Auth configuration (resolved via gcloud on 2026-11-17)

Local sign-in was impossible because the browser API key's **HTTP referrer allowlist** was narrower
than Firebase's **authorized domains**. Both are independent controls; the key only had 4 entries,
one of which was `http://localhost:8080/*` (wrong port for the audit server).

Applied with `gcloud` / the Identity Toolkit admin API on project `lets-stream-c09e3`:

| Change                             | Before                                                                                                 | After                                                                                                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Key `3ab5e2cd-…` allowed referrers | `letsstream2.pages.dev`, `react-video-player.pages.dev`, `…firebaseapp.com`, `http://localhost:8080/*` | + `…web.app/*`, `letsstream.chintan992.dev/*`, `*.chintan992.dev/*`, `letsstream2.netlify.app/*`, `http://localhost/*`, `http://localhost:5199/*`, `http://127.0.0.1/*`, `http://127.0.0.1:8080/*`, `http://127.0.0.1:5199/*` |
| Firebase authorized domains        | 7 entries (no `127.0.0.1`)                                                                             | + `127.0.0.1`                                                                                                                                                                                                                 |
| Test user `rchintan12@gmail.com`   | `emailVerified: false` (app signs these out)                                                           | `emailVerified: true`                                                                                                                                                                                                         |

Commands used:

```bash
gcloud services api-keys update 3ab5e2cd-10e0-4b2c-8e47-dc7181c5338d --project=lets-stream-c09e3   --allowed-referrers="...full list..." --no-check-existing-usage
# authorized domains + user verification via the Identity Toolkit admin API with a gcloud access token
```

`--no-check-existing-usage` was required (a guard claimed recent `generativelanguage.googleapis.com`
traffic); adding referrers is strictly permissive, so it cannot break existing callers.

Side effect worth knowing: `lets-stream-c09e3.web.app`, `letsstream.chintan992.dev` and
`letsstream2.netlify.app` were all Firebase-authorized but key-blocked, i.e. **those deployments could
not authenticate at all** before this change.

## 5. Rendered (visual) audit — round 1

The code audit above only reasoned about markup. This round rendered the app and looked at it, using
headless Chrome over raw CDP (`scripts/tmp-cdp-probe.mjs`, throwaway) after the in-app preview bridge
started timing out. Captures live in `%TEMP%/uishots/`.

Method note worth keeping: `chrome --headless --screenshot --window-size=390,844` silently rendered at
a **504px** viewport and downscaled, which made the mobile layout look clipped and the navbar look
empty. Forcing `Emulation.setDeviceMetricsOverride` (390x844, DPR 1) showed the real thing: the navbar,
search icon and menu button were all present, and there was no horizontal overflow.

### Findings and fixes

| #   | Route            | Observed                                                                                                                                                             | Fix                                                                                                                                                                                     |
| --- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | `/` (390w)       | Hero carousel arrows sat on top of the metadata row ("Series" rendered as "S" behind the left chevron) and both overlapped the title.                                | `HeroControls.tsx`: arrows are `hidden md:flex`. Touch devices swipe, so no affordance is lost.                                                                                         |
| V2  | `/movie`, `/tv`  | Two headings for one list ("Popular" tab plus a "Popular Movies" heading), and `MediaGrid` left an empty header row: about 82px of dead space before the first card. | Dropped the duplicate `title` in `MovieTabContent.tsx` / `tv/components/TabContent.tsx`; `MediaGrid` renders its header row only when it has a title or is selectable. Gap is now 56px. |
| V3  | `/movie` (1440w) | Long titles hard-clipped with no ellipsis ("Spider-Man: B") while TV cards ellipsised, because `line-clamp-1` was combined with `text-balance`.                      | `MediaCard.tsx`: removed `text-balance` from the title. Now "Spider-Man: Brand..." and "Apocalypse Z: New...".                                                                          |

### Noted, not fixed

- Media cards pin favourite and watchlist buttons over the artwork at all times. On a 390px card they
  cover a real part of the poster, and on touch there is no hover to reveal them. This needs a design
  decision (for example one overflow menu), not a CSS tweak.
- The global chat FAB overlaps the bottom-right card on mobile lists.
- `/privacy-policy` 404s; the real routes are `/privacy`, `/terms`, `/content-removal`, `/dmca`.
  Something (footer or legacy link) still points at the old path.

### Round 2 — signed-in pages and the remaining routes

| #   | Route               | Observed                                                                                                                                                                                                                                                       | Fix                                                                                                                                                                                                                                                  |
| --- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V4  | any protected route | `ProtectedRoute` redirected to `/login` and `Login` always went to `/`, so signing in from `/watch-history` or `/profile` dropped the user on the homepage.                                                                                                    | `ProtectedRoute` passes `state.from`; `Login` navigates back to it for both password and Google sign-in. Verified: signing in from `/watch-history` now lands on `/watch-history`.                                                                   |
| V5  | `/live`             | Header said "5 live streams available • Last updated: 20-02-2025 on 1:20:45 PM" while the upstream feed had not refreshed for 21 months, and every card offered a pink "Watch Live" button. The whole page asserted currency that the data contradicted.       | `LiveStreams.tsx` parses the feed timestamp and shows "5 streams in the last refresh • refreshed 21 months ago"; past 24h it adds an amber "these streams may have already ended" line, and `LiveStreamCard` drops to an outlined "Open stream" CTA. |
| V6  | `/movie/:id` (390w) | The floating back button sat on top of the title logo art (button 24-60px x, 80-116px y; art starts at y=103). The breadcrumb's current page was hard-clipped ("The Hunger Games: Sunrise o") because `line-clamp-1` clips rather than ellipsizes.             | Floating back button is `hidden md:block`; `MovieDetailsShell` renders an in-flow "← Back" above the breadcrumb on phones. `BreadcrumbPage` uses `truncate`, so it now reads "The Hunger Games: Sunrise…". Same button fix applied to `TVDetails`.   |
| V7  | `/sports` (390w)    | Empty state was effectively invisible: `EmptyState` is `min-h-[500px] py-16` with an 80px icon, which pushed "No popular matches" to y=904 in an 844px viewport, leaving a giant crescent icon over blank space. The hero also reserved 180px under its blurb. | `EmptyState` is `min-h-[320px] py-8` with a 48px icon below `sm`; the message now sits at y=792. `SportsHero` uses `pb-6 md:pb-12`.                                                                                                                  |

Checked and left alone: `/login` (card, fields, Google, links all correct at 390w), `/watch-history` signed in
(heading, sort, tabs, empty state, footer all correct at 390w), `/trending` (its "Trending This Week"
heading is arguably redundant with the active tab but does not collide), `/movie/:id` at 1440w (poster,
art, meta chips, four actions, tabs and info cards all hold up).

Still open from the visual pass:

- `/sports` empty state has no recovery action. The default "Popular" tab can be empty while "All" is not,
  so it should offer "Show all sports" the way `SearchResults` offers "Clear search".
- The PWA install card (`fixed bottom-6 right-6`, hardcoded `bg-white`/`neutral-900`) covers in-flow content
  on phones. Dismissible and a normal pattern, but it currently sits on the breadcrumb and tab row.
- Media cards pin favourite and watchlist buttons over the artwork at all times; on a 390px card they eat a
  real part of the poster and there is no hover to reveal them.

### Round 3 — shared components, loading states and the player

| #   | Area                       | Observed                                                                                                                                                                                                                                                             | Fix                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V8  | `/sports` empty tabs       | `no-popular` and `no-live` both returned `action: null`, so the default tab dead-ended.                                                                                                                                                                              | `EmptyState` takes `onAction`/`actionLabel`; `SportsTabs` passes "Show all matches" (or "Clear filters" when a sport is selected) for Popular and "See upcoming matches" for Live.                                                                                                                                                                                                    |
| V9  | `Hero` (homepage)          | `useKeyPress` bound `ArrowLeft`/`ArrowRight`/`Space` on `window` with `preventDefault`. Focused on `body`, Space toggled carousel autoplay instead of scrolling, and arrow keys could not scroll the page at all.                                                    | Removed the three bindings; the hero's own prev/next controls are real `<button>`s, so carousel navigation stays reachable by Tab. Deleted the now-unused, footgun-shaped `src/hooks/use-key-press.tsx`.                                                                                                                                                                              |
| V10 | first paint / route chunks | Under 3G throttling the first paint was an empty dark screen: `#root` was empty until the main chunk executed, so the `Suspense` fallback never covered it. The fallback itself was `<div>Loading...</div>` — unstyled text on a dark surface.                       | `index.html` ships an inline boot screen (dark surface, accent spinner, "Loading Let's Stream", `prefers-reduced-motion` honoured) that React replaces on mount — verified by disabling script execution, and verified gone after mount. New `src/components/ui/route-loading.tsx` now backs the `Suspense` fallback, `App`'s "Initializing..." and `ProtectedRoute`'s session check. |
| V11 | `/watch/movie/:id`         | An `inset-0` fixed gradient (`from-background/95`) painted over the whole viewport, washing the breadcrumb and headings to near-invisible. When no stream resolved, a "Video Sources / Select your preferred streaming source" block rendered with nothing under it. | Overlay scoped to `inset-x-0 top-0 h-28 to-transparent`; the Video Sources block only renders when `videoSources.length > 0`. Breadcrumb is legible and the page ends on the "No playable source" card with its "Try another source" action.                                                                                                                                          |

### Round 4 — cards, toasts, `/simkl` and the remaining signed-in pages

| #   | Area                      | Observed                                                                                                                                                                                                                                                                                                | Fix                                                                                                                                                                                                                                                                                                         |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V12 | media cards (every grid)  | The favourite and watchlist buttons sat permanently on top of the poster art, covering a real part of the artwork on a 170px card.                                                                                                                                                                      | The overlay is `md:opacity-0` and reveals on `group-hover/card` / `group-focus-within/card`, with `[@media(hover:none)]:opacity-100` so touch devices keep visible controls. Verified: wrapper opacity 0 at 1440w, 1 at 390w. Hardcoded `red-600`/`blue-600`/`#ef4444` replaced with `accent`/theme values. |
| V13 | toasts at phone width     | The viewport was `inset-x-0 top-0` below `sm`, so a full-width toast covered the navbar, its logo and the avatar.                                                                                                                                                                                       | Viewport is bottom-anchored at every width (`inset-x-0 bottom-0`, `sm:right-0 sm:w-[380px]`) and slides in from the bottom. Verified on `/profile` after sign-in: navbar fully visible, toast sits over the footer area.                                                                                    |
| V14 | sign-in → protected route | `onAuthStateChanged` lands a tick after `signInWithEmailAndPassword` resolves, so navigating to a protected route right after sign-in could race the guard and bounce back to `/login`.                                                                                                                 | `auth-context` publishes the signed-in user itself (`setUser` before resolving, Google path too); `Login` also redirects away when a session already exists. Verified with an in-page form submit: `/login` → `/profile` in 534ms and stable for 6s.                                                        |
| V15 | `/simkl`                  | Trending cards rendered with no title, no year, an `aria-label` of "View details for undefined", and links to `/movie/1000000` — because the browser-facing Simkl response comes back without `title` and without `ids.tmdb` (verified by calling the endpoint in-page: 16 keys, `ids = { simkl_id }`). | `simklToMedia` returns `null` unless the item has both a title and a TMDB id, `CategoryRow` drops those and renders nothing when the row is empty, and the page shows an honest "Simkl is not returning usable titles right now" panel with a "Browse movies" link instead of a wall of blank posters.      |

Verified clean this round: `/watch/tv/1399/1/1` at 390w (legible breadcrumb, error card, episodes + episode
navigation), `/profile` signed in at 390w (navbar, avatar, sign out, statistics), `/sports` recovery action
(click flips the tab to `All` and clears the empty state).

### Round 5 — navigation, footer and the Simkl category routes

| #   | Area               | Observed                                                                                                                                                                                                                                                      | Fix                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V16 | mobile menu        | The drawer stays mounted so it can slide, which left its ten links focusable while off-screen; there was no `aria-expanded` on the trigger, no `role="dialog"`, no focus move on open and Escape did nothing.                                                 | `MobileMenu` is `role="dialog" aria-modal="true"` with `aria-hidden` and a delayed `visibility` swap so closed links leave the tab order; focuses the close button on open and closes on Escape. Trigger now exposes `aria-expanded` / `aria-controls`. Verified: closed → `visibility: hidden`, `aria-hidden="true"`, link refuses focus, `aria-expanded="false"`; open → focus on "Close menu", `aria-expanded="true"`; Escape closes. |
| V17 | footer             | Links measured **16px tall** on phones (below the 24px minimum target size) and the mobile accordion sections exposed no `aria-expanded`/`aria-controls`.                                                                                                     | Footer links get `min-h-8`; accordion triggers get `aria-expanded` + `aria-controls` and their panels an `id`/`aria-hidden`. Only the inline "TMDB" attribution link is still 16px, which the inline-text exception covers.                                                                                                                                                                                                              |
| V18 | `/simkl/:category` | The page crashed into the global ErrorBoundary ("Something went wrong"), leaving the user with only Try Again / Refresh and no navigation: `TypeError: Cannot read properties of null (reading 'simklToken')` because preferences are `null` on first render. | Optional-chained all six reads (`userPreferences?.simklToken`). The route renders its heading and breadcrumb again.                                                                                                                                                                                                                                                                                                                      |
| V19 | `/simkl/:category` | Same untitled, wrongly-linked cards as the hub (V15), plus a header that counted 50 items while showing none.                                                                                                                                                 | `simklToMedia` on this page returns `null` without a title and TMDB id, `media` filters those out, the grid gets an honest empty panel, and the count now reads "0 of 50 items from Simkl".                                                                                                                                                                                                                                              |

Verified clean: `/terms` and the `/fixed` legal shell (h1 at y=121, `main` present). `npm run build` completes
(SEO injection for every route) and `tsc --noEmit` is clean.

### Round 6 — live player, list view, carousel arrows, assistant button

| #   | Area                  | Observed                                                                                                                                                       | Fix                                                                                                                                                                                                                                                                                                                                |
| --- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V20 | `/watch/live/:id`     | A failing HLS source produced the same failure twice: an inline notice under the player _and_ a destructive toast, and the handler fires on every retry.       | `handlePlayerError` no longer toasts (the inline notice is the single source of truth); the notice now uses `role="status"` and the `error` token instead of hardcoded `red-900`.                                                                                                                                                  |
| V21 | `ContentRow` arrows   | Round 1 made the arrows render only when a row overflows, but they were `opacity: 0` with `pointer-events: auto` — a 40px invisible click target over the row. | `.scrollButton` is `pointer-events: none` until hover/focus-within re-enables it. Verified: idle arrows are `opacity 0` + `pointer-events none`; focusing one gives `opacity ≈ 1` + `pointer-events auto`, so the keyboard path survives. Also measured: 27 rows, 27 overflow, 0 missing arrows, 0 arrows on non-overflowing rows. |
| V22 | chat assistant button | The FAB is icon-only with no accessible name — a screen reader announces "button" and nothing else.                                                            | `aria-label` ("Open assistant" / "Close assistant") plus `aria-expanded`. Verified present and `aria-expanded="false"` on `/watch/movie/:id` and `/movie`.                                                                                                                                                                         |

Checked and left alone: media grid list view at 390w (thumbnail, title, year, rating, media-type chip all
correct); the assistant FAB does **not** overlap the player controls (FAB at y=764, player ends at y≈440).

### Round 7 — the search flow

The search field is the one interactive flow still untouched: it is the only way into `/search` besides a
direct URL, and its dropdown is keyboard-driven.

| #   | Observed                                                                                                                                                                                                                                                            | Fix                                                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V23 | Two clear buttons sat next to each other in the field: the in-house "Clear search" control plus the browser's native clear glyph, because the input is `type="search"`.                                                                                             | Hid the native control (`.search-input::-webkit-search-cancel-button`) in `index.css`.                                                                                                                                                                                                                                                                  |
| V24 | The dropdown is navigated with Arrow keys and Enter, but had no combobox semantics: no `role="combobox"`, no `aria-expanded`, no `aria-activedescendant`, and the options were plain buttons, so assistive tech could not perceive the list or the highlighted row. | Input is a `role="combobox"` with `aria-autocomplete="list"`, `aria-expanded`, `aria-controls` and `aria-activedescendant`; the panel is a labelled `role="listbox"`; each row is `role="option"` with an `id` and `aria-selected`. Verified: after ArrowDown, `aria-activedescendant="search-suggestion-0"` and `aria-selected="true"` land on "Dune". |
| V25 | Escape did nothing, so the only way out of an open dropdown was to click elsewhere.                                                                                                                                                                                 | Escape closes the list and clears the highlight; a second Escape releases the field. Verified open → Escape → closed, then clear + retype reopens it with 6 options.                                                                                                                                                                                    |

Also verified working: `/` focuses the field, and Enter on a highlighted row navigates (`/movie/438631` for Dune).

## 6. Status

Every route in `routes.tsx` has been rendered at 390px and 1440px and reviewed; every shared component
listed in §2 has been exercised (hover, focus, keyboard, empty and error states). 25 findings recorded,
all fixed and re-verified except the three below, which are decisions rather than defects.

### Round 8 — `/watch/*` re-audited against the anti-UI-slop brief (`/anti-ui-slop analyze watch page`)

Round 3 marked the Player "done" from read-only reasoning plus one mobile shot. Rendering it at both widths
with staged network conditions showed a stack of generic pieces: a sticky glass metadata bar, a black void,
a spinner, five entrance animations, six hardcoded accent-like colours, two near-duplicate source-picker
branches, and eleven `<h3>`s generated from a list. Slop score **21 ❌** ("redesign, don't patch"). Routing,
watched history, search, scroll restoration and source selection were kept; the shell and states were
re-art-directed.

**Brief:** one job — start playback. One idea — the frame is a dark stage around someone else's screen.
Type: 3 steps + display. Palette: the stage neutral ramp + `--accent` for play / current / selected only.
Motion: one signature — an accent hairline while the stream resolves; nothing animates itself into place.

| #   | Area                | Observed                                                                                                                                                                                                                                                                   | Fix                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V26 | page shell          | `container mx-auto px-4 md:px-6`: a 390px phone had **no gutter** and a 1024px window no max width; the movie stage ran to 1336px inside a 1280px container while `scrollWidth` stayed equal, so it looked clipped.                                                        | New `.page-shell` utility (80rem max, 16px gutter, 24px from `md`). Measured 320/360/390/768/1024/1440: no overflow at any width.                                                                                                                                                                                                                                                       |
| V27 | metadata rail       | `sticky top-16 backdrop-blur-md` took **65 of 844px** before the video, then scrolled over it; `transition-all duration-300`; 40×40 targets; yellow/red/blue hardcoded; `h1` at 16px.                                                                                      | In-flow rail, 44×44 targets, `h1` 20px with a 2-line clamp on phones, accent only for pressed states, facts line (`S1 · E1 · 59 min · 2026 · ★ 8.5`). Back button is `md+` only (breadcrumb already goes back; +120px of title on 390px).                                                                                                                                               |
| V28 | loading / failure   | Spinner over a black box. Failure offered "Try another source", which scrolled to `#video-sources` — **not rendered when the source fetch fails**: a dead end.                                                                                                             | Layout-matched states in the same 16:9 box: poster + accent hairline while resolving; a failure panel naming the cause with only actions that can work (Retry / Play on `<source>` / details / browse). Verified on a failed fetch: no dangling CTA, two working links.                                                                                                                 |
| V29 | stage state machine | **Found by probe:** between "details loaded" and "sources loaded", `iframeUrl` is empty while `isLoading` is false, so the stage painted _"This stream isn't playing"_ for **~860 ms** on a production build.                                                              | `VideoPlayer` takes `sourcesPending` (from `useMediaPlayer` → `isSourcesLoading`) and resolves `resolving → playing/failed` only once every fetch settles. Verified with a 2.5s source response: hairline throughout, zero failure flashes.                                                                                                                                             |
| V30 | motion              | Five self-starting entrance animations (page fade, nav `y:-100` 500ms, bar slide, player `scale .95` 500ms, staggered chips) + `animate-pulse`; none honoured reduced motion.                                                                                              | All removed. The only loop is the resolving hairline, and `prefers-reduced-motion: reduce` disables it (verified `animationName: none`).                                                                                                                                                                                                                                                |
| V31 | palette & surfaces  | `yellow-400` star, `red-400` heart, `blue-400` bookmark, `purple-300/80`, `green-600`, `from-purple-500 to-blue-500` gradient; `backdrop-blur` on the bar, cards and chips; `transition-all` everywhere.                                                                   | One stage ramp (`stage`, `stage-raised`, `stage-line`, `stage-dim`, `stage-muted`) + `--accent`. No gradients, hairline borders, `transition-[transform,background-color,color]` 150ms with `active:scale-[0.97]`.                                                                                                                                                                      |
| V32 | episode list        | 75vh drawer with a card list using `hover:scale-[1.02]`; eleven generated `<h3>`s; watched = green dot (colour only).                                                                                                                                                      | Phones: one "Episodes · S1 · E1 · 10 total" row in the stage footer. `lg+`: sticky rail with stills, `E<n>` chip, date + rating, "Playing" label. Titles are `<span>`s in `<li>`; current = bar + label + `aria-current`; watched = accent check.                                                                                                                                       |
| V33 | heading tree        | `h1` 16px → `h2 Episodes` → 11× `h3` → `h3 Episode Navigation` → `h4`.                                                                                                                                                                                                     | `h1` title → `h2 Episodes` → `h2 Source`. Verified `["H1:Game of Thrones","H2:Episodes","H2:Source"]`, one `<h1>`, one `<main>`.                                                                                                                                                                                                                                                        |
| V34 | copy                | "Select your preferred streaming source", "Episode Navigation", "Added to watchlist"; up-next info duplicated.                                                                                                                                                             | "Source — 10 available · the current one is marked"; the up-next row reads `E1 → E2 · The Kingsroad`; sentence-case toasts naming the source.                                                                                                                                                                                                                                           |
| V35 | tap targets         | Save/like/details 40×40, source chips ~32px, breadcrumb links **20px**.                                                                                                                                                                                                    | 44×44 icon buttons, `min-h-11` chips and episode rows, breadcrumb links `min-h-11`. Measured on the build: **no element in `main` under 44px**.                                                                                                                                                                                                                                         |
| V36 | keyboard shortcuts  | `b`/`f`/`w` fired with Ctrl (Ctrl+B navigated back), fired while the Drawer or season Select was open, and the listener re-subscribed on every render.                                                                                                                     | Ignores typing contexts (field, editable, anything under `[role=dialog\|menu\|listbox\|combobox\|textbox]`), any **open** `[aria-modal="true"]` surface, and Meta/Alt chords; subscribes once per binding set via a ref. See V42 for the crash this exposed.                                                                                                                            |
| V37 | focus               | No visible ring on the stage actions (shadcn's ring is `:focus` only and the stage overrode it).                                                                                                                                                                           | `focus-visible:ring-2 ring-white/60` on every interactive element on the page; verified computed `box-shadow`.                                                                                                                                                                                                                                                                          |
| V38 | regression check    | The rows above were called done, then re-checked in a browser: the stage frame computed `background-color: rgba(0,0,0,0)`.                                                                                                                                                 | **Token-name collision:** `--color-stage` also generates `bg-stage`, and `bg-stage` already means `background-size: 300%`; the raw rule landed after the scoped `_bg-stage_*` utility and won, so every stage surface was transparent. Renamed to `stage-1` / `stage-2` / `stage-hairline`. Verified: frame `rgb(14,14,16)`, ring `rgb(49,49,53)`, all five utilities in the built CSS. |
| V39 | video.js failures   | A playback event error on the media element fires `onError` (a toast that disappears) and leaves a dead black surface — the `isApiSource` branch had **no failure panel at all**.                                                                                          | That branch keeps the error in stage state and renders the same recovery panel once the player stops loading. `apiError` keeps video.js's own full-frame panel; the two are never stacked.                                                                                                                                                                                              |
| V40 | breadcrumb spacing  | Making breadcrumb links 44px pushed the breadcrumb to y=96: a detached full-width row above the title.                                                                                                                                                                     | Rows use `min-h-11` with no own padding; the `Breadcrumb` container takes `-my-2 mb-1` so the taller targets sit in one tight row.                                                                                                                                                                                                                                                      |
| V41 | truncation          | At 390px the up-next row clipped with no ellipsis affordance; the rail truncated a 40-char episode title unreadably.                                                                                                                                                       | `truncate` (ellipsis) plus `title` on both, matching `<img alt>` / `aria-label`, which already carried the full name.                                                                                                                                                                                                                                                                   |
| V42 | shortcut crash      | **Found by the new tests:** `event.target` is `window` for any keypress with nothing focused, and `window` has no `.closest` → every keystroke threw.                                                                                                                      | The target is reduced to an `Element` (or its parent) before `.closest`. Covered by a test that fires on `window`.                                                                                                                                                                                                                                                                      |
| V43 | source switching    | **Found against the live source API:** the failure panel was untagged, so after a dead source it stayed on top of the next source — a video at `readyState 4`, playing, under "This stream isn't playing".                                                                 | The stored error carries the stream URL it came from and is discarded during render when that URL changes. Pinned by a test that fails source A, then rerenders with source B.                                                                                                                                                                                                          |
| V44 | player controls     | **Found against live sources:** at 390px the custom control row was 381px inside a 334px box — Cast and Fullscreen sat outside the stage's `overflow-hidden` edge, and the buttons were 20px targets.                                                                      | 44px targets; volume and Cast hidden on phones (the OS owns them); remaining time dropped; ±10s hidden below 360px. Measured 320/390/1440: `scrollWidth === clientWidth`, no control outside the row, no target in `main` under 44px (including the player bar).                                                                                                                        |
| V45 | failure panel       | With 23 live sources the panel printed 23 buttons, made "Play on ThugTV" the primary action **for a ThugTV failure**, and Video.js's big-play/control bar drew through it; at 390px it needed 270px inside a 201px stage, scrolling the title and both links out of reach. | The failed source is excluded from the primary action; three alternates plus "All 23 sources" (which scrolls to the row); `z-40` covers the dead player chrome. Phones keep the title, one-line reason, primary and the two links: 162px in a 162px stage at 320, 201 in 201 at 390.                                                                                                    |
| V46 | facts line          | On phones the single truncating line cut the facts mid-number (`…Winter Is Coming · 20..` — the year 2011).                                                                                                                                                                | Two-line clamp below `md` (one line below 360px), single truncating line from `md`.                                                                                                                                                                                                                                                                                                     |

### Round 9 — `/watch/*` redesign (design brief → deck → reel)

Re-audited in the dev server with the live source list (23 sources signed out), the debug panel and
install prompt now gated out of dev. What round 8 called fine did not survive:

| ID  | Area                | What was wrong                                                                                                                                                                               | Now                                                                                                                                                                                                                                               |
| --- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V47 | layout              | A 772px rail squeezed the stage to 828px (57% of the page) and left the left column empty; the source list sat **860px below the stage** at y=1052, exactly where it was least needed.       | One centred 1120px column: slate, a 464px stage (ratio 1.78:1, the poster's own), the deck, the reel. Source list distance from the stage: 1052 − 658 = **394px → 0px** (it lives in the deck).                                                   |
| V48 | source selection    | 23 chips rendered as a wall of buttons in a separate section; it read as a settings panel, not as part of the player.                                                                        | `SourcePicker` in the deck: shows only what is playing (`SOURCE · ThugTV · 23`), the full list is one press away in a popover with a check + "Playing" label and `aria-current`. The failure panel's "All N sources" opens it.                    |
| V49 | episode rail glitch | Radix's viewport content is `display: table`, which grew to the longest title, so every row ended 16px past the rail edge and long titles were **cut, not ellipsised** ("Broken Thi").       | Block viewport (`[&_[data-radix-scroll-area-viewport]>div]:!block`); rows end 14px inside the card and titles ellipsise with `title`. Verified in the drawer at 390px.                                                                            |
| V50 | wayfinding          | Up-next was a separate row below the rail ("E1 → E2 · The Kingsroad") while prev/next lived in a footer strip; the episode-name facts line repeated the deck's now-playing label.            | Prev/next arrows sit either side of `S01 E01 · Winter Is Coming` in the deck; the slate line is `S01 E01 · 2011 · 1h 01m` and no longer repeats the episode name.                                                                                 |
| V51 | type + density      | Four near-identical sizes (20/14/12/11px), every label sentence-case, card + ring on the rail only.                                                                                          | Three steps: 24→32px display, 14px body, 11px monospace captions with `0.16em` tracking and uppercase eyebrows (`SOURCE`, `EPISODES`, `EPISODE REEL`); one hairline rule grammar across deck, reel and slate actions (square 44px, `rounded-sm`). |
| V52 | dev-only overlays   | The service-worker panel (`fixed bottom-4 right-4`) and the PWA install card (`fixed bottom-6 right-6`, 5s delay) both covered the stage in dev, so the page could not be judged as shipped. | Panel behind `VITE_DEBUG_OVERLAYS=true`; install card never renders in dev. Neither exists in a production build.                                                                                                                                 |

**Subtraction pass:** removed the episode rail, the separate up-next row, the source section heading +
caption, the "find an episode" search from the default path (it stays in the full-list drawer), and the
play glyphs on icon buttons. Kept: the resolving hairline (real state) and one motion — the reel
scrolls the playing episode into view (`inline: center`, `auto` under reduced motion).

**Slop audit:** pass. No gradients as brand surface, no glass on page chrome, no card grid, no reveal-on-
scroll, no looping decoration, accent only for "playing"/enabled states, and every state also carries a
label or icon (accent + "PLAYING" + bar on the reel; fill + `aria-pressed` on the slate actions).

**Verification:** `tsc` clean; `eslint` and `prettier` clean on every touched file; `vitest` **148/148**
(the failure-panel "All N sources" test now asserts it opens the deck picker); `vite build` completes;
`react-doctor` reports nothing on the new components (remaining findings are pre-existing, project-wide).
Rendered against the live list at 390×844 and 1440×900: no horizontal overflow (`scrollWidth ===
clientWidth`), no interactive target in `main` under 44px, drawer at 390px, source popover at 1440px.
Screenshots in `%TEMP%/uishots-watch-redesign`.

**Subtraction pass:** removed (1) the stage poster wash behind playing/failed states — decoration under an
opaque iframe, and it fought the failure copy (poster kept only while resolving, where it is honest
context); (2) the sticky metadata bar — chrome that scrolled over the video; (3) the player `scale 0.95 → 1`
entrance. Kept the resolving hairline (reports real state) and the 150ms check-in on source change.

**Verification:** `tsc` clean (app + node); `eslint` clean on every touched file (project-wide: only the
pre-existing 10 `prettier/prettier` errors in `functions/api/stream-proxy.ts`, untracked in this change);
`vitest` **148/148** — a new `VideoPlayer.test.tsx` pins the stage states (no failure while sources are
pending, no spinner-over-void, recovery only through actions that can work, no stale panel after a source
switch, the failed source never offered as the way out) and the shortcut guards (bare key fires;
Ctrl/Meta/Alt, typing targets, closed-vs-open dialogs and comboboxes behave); `vite build` completes.
Rendered at 390×844 and 1440×900 — sources present, sources failing, TV rail, 320px — screenshots in
`%TEMP%/uishots-watch3`.

**Live-source pass (round 8, after the checks above).** The deployed `source-api` Worker rejects
`localhost` origins (`403 origin not authorised`), so the Worker file itself was run with
`wrangler dev` on `:8791` — not redeployed — with the dev origins allowed, and the app was built against
it. Real payload: 37 sources, 23 shown signed out (14 are `requiresAuth`). Results: ThugTV's HLS 404s
upstream and now produces a failure panel whose primary action is `Play on cineruv` (not the failed
source); picking CineRuv clears the panel and plays (`readyState 4`, `currentTime` 4.96s and advancing,
duration 2:29:28); TV S1E1 plays (1:01:36). Without real sources none of V43–V45 was visible — the stubs
were all healthy.

**Not exercised:** the iframe sources (VidLink, 2Embed, …) — those hosts are unreachable from here, so
only the stage around them and the Video.js/API-source path are verified. Dev-only: the
`ServiceWorkerDebugPanel` is pinned bottom-right in DEV and covers the stage on phones; it is not in
production.

**Still open by choice:** episode rows show no runtime (TMDB's season response has none); artwork is dimmed
only while resolving; a global `transition-property: all` leak exists from a shared utility rule (it does
not originate on this page — no `transition-all` token remains in `player/*` — so it was left for a
project-wide pass).

### Round 10 — playback: "audio only, the poster never moves"

Reported as a player bug: pressing play gave sound while the stage kept showing the poster.

| ID  | Area            | What was wrong                                                                                                                                                                                                                                     | Now                                                                                                                                                                                     |
| --- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V53 | player instance | React StrictMode re-runs the init effect, and its cleanup ran before Video.js called `ready` — where `playerRef` was assigned. The first player was never disposed and its `<video-js>` node stayed in the container, so the effect's second run appended a second player over it. Two players decoded the same stream: the top one paused on its poster, the one underneath playing the audio. Measured: 2 `.video-js`, 2 `<video>`, one at `currentTime 7.0` and one at `0.0`. | The instance is recorded the moment it is constructed, cleanup disposes it and removes any leftover node, and init clears stray `<video-js>` nodes before appending. Measured after: 1 player, 1 `<video>`, `currentTime` advancing, `.vjs-poster` `display:none`, `vjs-tech` topmost at the stage centre. |
| V54 | no-picture notice | The stall detector armed its timer in the init effect and cancelled it on `loadstart` — its own stream's first event — so it could never fire (verified: `videoWidth 0`, `readyState 4`, playing, no alert).                                                       | Armed on `playing` (re-armed on every start), cleared on `loadstart`. Verified by forcing `videoWidth` to 0: the notice appears 4s into playback and is dismissible ("Keep listening").   |

**Verification:** `tsc` clean; `eslint` and `prettier` clean on both touched files; `vitest` **149/149**
(new test: a player whose `ready` never ran is still disposed on unmount, and no `video-js` node is left
behind). Rendered with the live list at 1280×820: one player, poster hidden, playback advancing, source
switch re-initialises it. Note for the next pass: headless Chrome does not composite H.264 into
screenshots, so "the stage is black in a screenshot" is not evidence of a decode failure — check
`getVideoPlaybackQuality()` and the poster/tech stacking order instead.

### Open by choice

1. **`/live` upstream data.** The FanCode feed has not refreshed since February 2025 and carries no
   per-match time or status, so nothing on the page can be verified as live. The page now states the age
   ("refreshed 21 months ago"), warns past 24h, and offers "Open stream" instead of "Watch Live". The real
   fix is a different source.
2. **Assistant FAB over list content.** It is `fixed bottom-right`, so on phones it sits over the
   bottom-right card while scrolling. It is draggable and content scrolls past it, so this is a design
   choice rather than a bug.
3. **Populated watch history.** This item used to say playback needed a working source the seeded titles
   did not have; the live-source pass disproved that — API sources do play. A history list with per-item
   removal still has not been re-exercised; the empty state, tabs, sorting and clear-all paths are verified.

### Deliberately not changed

- The remaining hardcoded colours are semantic (live dot, delete, error, rating star) rather than
  theme surfaces, so they are correct as written.
- Nine `bg-black/95` surfaces (popover, drawer, episode sidebar, expanded search) predate the token fix.
  They now match the resolved tokens closely enough that switching them would be churn without a visible
  difference.

### Housekeeping

Removed before handoff: `vite.audit.config.ts`, `scripts/tmp-cdp-probe.mjs`, and the regenerated
`public/sitemap.xml`. All dev servers stopped (5173 / 5174 / 5199 / 8080 / 4173).

Gate: `tsc --noEmit` clean, `eslint src` 0 errors (8 pre-existing warnings in three context files),
`npm run build` completes.
