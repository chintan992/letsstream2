# Video Sources

This document describes the playback source system in Let's Stream: the two source types the app supports, where the source list comes from, how a source becomes a player, and where each piece lives in the codebase.

> **The authoritative source list is remote.** It is fetched at runtime from `VITE_VIDEO_SOURCE_API`; the repository no longer contains a bundled source list. See [Where to inspect the live list](#where-to-inspect-the-live-list).

## 1. The two source types

Every entry is one of two playback types, selected by the optional `isApiSource` flag.

| | **Embed / iframe source** (default) | **API source** |
|---|---|---|
| `isApiSource` | `false` or omitted | `true` |
| What `movieUrlPattern` / `tvUrlPattern` point to | An embeddable web page | A JSON API endpoint |
| Resolution | Placeholders are filled in and the URL is loaded directly | Placeholders are filled in, the endpoint is fetched, and the returned link is played |
| Player | `<iframe src="…">` in `src/components/player/VideoPlayer.tsx` | Video.js in `src/components/player/VideoJsPlayer.tsx` |
| Typical URL | `https://vidlink.pro/movie/{id}?autoplay=true` | `https://your-api.example/movie/{id}` |
| Can carry subtitles | Whatever the embedded page provides | Yes, from the API response (Watch32 format) |
| Handles quality switching | Inside the third-party embed | Built-in quality menu in `VideoJsPlayer` |

There is no third type. `requiresAuth` is an access filter, not a playback type (see [How a source is chosen](#how-a-source-is-chosen)).

## 2. Where the list comes from

The app reads the remote list from the build-time environment variable `VITE_VIDEO_SOURCE_API`:

```text
React Query                                 queryKey: ["videoSources"]
        │
        ▼
fetchVideoSources()                         src/utils/video-source-loader.ts
        │
        ├── localStorage hit (< 1 hour, same endpoint) → return cached list
        │
        └── miss → GET VITE_VIDEO_SOURCE_API (JSON)
                     → validate every entry
                     → write localStorage cache
        │
        ▼
useSourceSelection()                        src/hooks/player/use-source-selection.ts
        │  filter requiresAuth → pick source → fill placeholders
        ▼
VideoPlayer                                 iframe or Video.js
```

Key points:

- `.env.example` documents the variable; the real value is configured in the hosting dashboard (Cloudflare Pages → Settings → Environment variables) or a local `.env.local` for development.
- Because Vite inlines `import.meta.env` at build time, changing the endpoint or the value requires a **rebuild/redeploy**, not just a restart.
- If the variable is missing, `fetchVideoSources()` logs an error and returns `[]`; there is no hardcoded fallback.
- Fetch failures, non-OK responses, or invalid JSON also return `[]`. The player then shows its "No playable source" state and the "Video Sources" section is hidden.

### Caching

- Cache key: `localStorage["video_sources_cache"]`.
- Stored shape: `{ sources, timestamp, endpoint }`.
- TTL: **1 hour** (`CACHE_TTL`).
- The cache is discarded and refetched when it is expired, has a future timestamp, is malformed, contains an invalid entry, or was written for a different endpoint.
- `clearVideoSourcesCache()` exists for programmatic invalidation; `preloadVideoSources()` is used only in tests today.

## 3. Remote source schema

The endpoint must return a JSON object with a top-level `sources` array:

```json
{
  "sources": [
    {
      "key": "vidlink",
      "name": "VidLink",
      "movieUrlPattern": "https://vidlink.pro/movie/{id}?autoplay=true&title=true",
      "tvUrlPattern": "https://vidlink.pro/tv/{id}/{season}/{episode}?autoplay=true&title=true"
    },
    {
      "key": "my-api",
      "name": "My API",
      "movieUrlPattern": "https://api.example.com/movie/{id}",
      "tvUrlPattern": "https://api.example.com/tv/{id}/season/{season}/episode/{episode}",
      "isApiSource": true,
      "requiresAuth": true
    }
  ]
}
```

### Fields

| Field | Required | Description |
|---|---|---|
| `key` | yes | Stable identifier used for selection and persistence (`preferred_source`). Should be unique. |
| `name` | yes | Label shown in the source selector and toast. |
| `movieUrlPattern` | yes | Movie URL or API URL containing `{id}`. |
| `tvUrlPattern` | yes | TV URL or API URL containing `{id}`, `{season}`, `{episode}`. |
| `isApiSource` | no | `true` = fetch this URL as a JSON API and play with Video.js. Defaults to `false` (iframe). |
| `requiresAuth` | no | `true` = hide the source from signed-out users. Defaults to `false`. |

### Validation rules

`isValidSource()` requires all four core fields to be non-empty strings. Validation is **all-or-nothing**: if any entry in `sources` is invalid, `fetchVideoSources()` returns `[]` and the whole list disappears rather than dropping one bad entry.

Placeholder replacement uses `String.replace()`, which replaces only the **first** occurrence; each placeholder should appear once per pattern. There is no uniqueness check on `key`, so duplicate keys will produce ambiguous selection behavior.

The legacy bundled file used a `videoSources` top-level key; the current loader expects **`sources`**.

## 4. How a source is chosen

`useSourceSelection()` resolves the selected source in this order:

1. **Manual override** — the user picked a source in the playback deck's source menu (`SourcePicker`) during this page visit.
2. **Saved preference** — `userPreferences.preferred_source` from Firestore.
3. **First source** — the first entry returned by the API (after filtering).

Before selection, sources with `requiresAuth: true` are removed when no Firebase user is signed in. This filter is **client-side only** — it hides the option, it does not protect the endpoint.

Changing the source calls `updatePreferences({ preferred_source })` when signed in. The preference is stored at:

```text
Firestore → userPreferences/{uid} → preferred_source
```

`preferred_source` is also recorded on watch-history entries when playback starts. If a saved preference no longer exists in the current list, selection silently falls back to the first available source.

## 5. Type A — iframe / embed sources

For a normal source, `useSourceSelection` computes `iframeUrl` by filling `{id}`, `{season}`, and `{episode}` into the movie or TV pattern. `VideoPlayer` then renders:

```tsx
<iframe src={iframeUrl} allowFullScreen allow="autoplay; encrypted-media; picture-in-picture" />
```

Behavior:

- No iframe is mounted while `iframeUrl` is empty; the failure overlay is shown instead of an empty black box.
- The iframe is lazy-loaded and uses `referrerPolicy="no-referrer"`.
- If the iframe errors, the user gets "Playback failed to load" with a retry action and "Try another source".
- The third-party embed owns autoplay, quality, subtitles, and ads.

## 6. Type B — API sources

When `isApiSource` is `true`, the URL built from the pattern is treated as an API endpoint:

1. `useStreamFlixApi(apiUrl)` fetches it with `Accept: application/json`.
2. The response format is auto-detected:
   - **Watch32** — an object with a `servers` array.
   - **StreamFlix** — an object with a `links` array.
3. Entries without a `url`, or marked with `error`, are discarded.
4. The normalized `LabeledStreamLink[]` is passed to `VideoJsPlayer`.

### StreamFlix response

```json
{
  "type": "movie",
  "title": "Example",
  "links": [
    {
      "url": "https://cdn.example/master.m3u8",
      "quality": "1080p",
      "tier": "HD",
      "headers": { "Referer": "https://embed.example" }
    }
  ]
}
```

Duplicate qualities are disambiguated as `720p (1)`, `720p (2)`, and so on.

### Watch32 response

```json
{
  "title": "Example",
  "servers": [
    {
      "name": "Server 1",
      "url": "https://cdn.example/master.m3u8",
      "source": "HD",
      "headers": { "Referer": "https://embed.example" },
      "subtitles": [{ "label": "English", "url": "https://cdn.example/en.vtt", "default": false }]
    }
  ]
}
```

Watch32 servers get `quality: "Auto"`, `tier` from `source`, and `label` from `name`. Their subtitles are attached to the link and rendered as Video.js text tracks.

If neither `servers` nor `links` is present, the hook reports "Unrecognized API response format". If all servers/links fail validation, the error is surfaced in the player's "Streaming Error" state.

### Playback details

- The first `1080p` link is selected by default, otherwise the first link.
- `VideoJsPlayer` detects `.mp4`, `.webm`, `.ogg/.ogv`, `.m3u8`, and `.mpd`; unknown types (for example `.mkv`) are left for native browser playback.
- It provides quality, audio-track, and subtitle menus, plus Chromecast support.
- Links may include a `headers` object for upstream request headers. Header-bearing media links with supported file extensions are loaded through `/api/stream-proxy`, which also rewrites HLS playlist resources through the proxy. Links without headers are loaded directly.
- The player fetches the API from the browser, so the API endpoint must allow CORS. Direct media links must allow CORS; proxied media is fetched by the serverless function instead.

## 7. Where everything lives

| Concern | File |
|---|---|
| Environment variable template | `.env.example` (`VITE_VIDEO_SOURCE_API`) |
| Source fetching, validation, cache | `src/utils/video-source-loader.ts` |
| `VideoSource` / API response types | `src/utils/types.ts` |
| Selection, preference fallback, URL building | `src/hooks/player/use-source-selection.ts` |
| API fetch + response-format detection | `src/hooks/use-streamflix-api.ts` |
| Player page orchestration | `src/hooks/use-media-player.tsx`, `src/pages/Player.tsx` |
| Source picker UI | `src/components/player/SourcePicker.tsx` (in the playback deck) |
| iframe player + failure overlay | `src/components/player/VideoPlayer.tsx` |
| Video.js player (API sources) | `src/components/player/VideoJsPlayer.tsx` |
| Preference persistence | `src/contexts/user-preferences.tsx` → Firestore `userPreferences/{uid}` |
| Watch-history `preferred_source` | `src/contexts/watch-history.tsx`, `src/utils/watch-history-utils.ts` |
| Loader tests | `src/utils/video-source-loader.test.ts` |
| Historical bundled list | `git show 7835e10^:src/utils/video-sources.json` |

## 8. Where to inspect the live list

Because the list is remote, use one of these to see what production is actually serving:

- **Browser storage** — DevTools → Application → Local Storage → `video_sources_cache`; the `sources` array is the cached list.
- **Network** — DevTools → Network, reload the player page, and inspect the request to the `VITE_VIDEO_SOURCE_API` URL.
- **Console** — `JSON.parse(localStorage.getItem("video_sources_cache")).sources`.
- **Hosting dashboard** — Cloudflare Pages → Settings → Environment variables → `VITE_VIDEO_SOURCE_API` gives the endpoint URL.

The cache lives for one hour; clear site data (or wait for expiry) to force a refetch after editing the remote list.

## 9. Adding or changing a source

1. Edit the JSON served by the `VITE_VIDEO_SOURCE_API` endpoint (not this repository).
2. Add `key`, `name`, `movieUrlPattern`, and `tvUrlPattern` for both movies and TV.
3. Set `isApiSource: true` only if the patterns point at an endpoint returning `links` or `servers` JSON.
4. Set `requiresAuth: true` only if the option should be hidden from signed-out users.
5. Make sure the endpoint allows the app origin (CORS) and serves JSON.
6. Deploy the JSON. Clients pick it up after their one-hour cache expires; bumping the endpoint URL invalidates caches immediately because the endpoint is part of the cached record.

To change the endpoint itself, update `VITE_VIDEO_SOURCE_API` in the hosting dashboard/local env and redeploy.

## 10. Failure and security notes

- Missing env var, network failure, or invalid payload → empty source list, console error, no player source.
- One invalid entry → entire list rejected (all-or-nothing validation).
- `requiresAuth` is a UX filter only; anyone can read the endpoint and its URLs. Do not put secrets in the source list.
- The API endpoint is called directly from the browser. The optional `/api/stream-proxy` function is only for supported media URLs that require custom request headers; its deployment and host restrictions should be reviewed before enabling it.
- No source list is bundled into the app, so a remote outage means no playback options.

## 11. Tests

| File | Covers |
|---|---|
| `src/utils/video-source-loader.test.ts` | Exported API, cache clearing, a successful preload, an empty `sources` response |
| `src/utils/stream-links.test.ts` | Preferred-link selection (first 1080p, else first link) |
| `src/hooks/use-streamflix-api.test.ts` | StreamFlix `links` parsing, Watch32 `servers` parsing, unrecognized payloads, no-op when no URL |
| `src/components/player/VideoJsPlayer.test.tsx` | Starting on the 1080p link; rebuilding the player after a source/episode change clears `links` |

Not covered: invalid entries in the source list, cache expiry, URL placeholder expansion.

## Appendix A — Last bundled source snapshot (historical)

Before commit `7835e10` (Feb 22, 2026), the list was bundled in `src/utils/video-sources.json`. That file was deleted when the list moved to the remote endpoint. The last snapshot contained **28 iframe sources** (no `isApiSource` entries):

| Key | Name | Embed host |
|---|---|---|
| `vidnest` | VidNest | vidnest.fun |
| `fmovies4u` | FMovies4U | fmovies4u.com |
| `cinezo` | Cinezo | api.cinezo.net |
| `flixer` | Flixer | letsstream-flixer.chintanr21.workers.dev |
| `xprime` | XPrime | letsstream-xprime.chintanr21.workers.dev |
| `mappletv` | mappletv | mappletv.uk |
| `spencerdevs` | SpencerDevs | spencerdevs.xyz |
| `vidlink` | VidLink | vidlink.pro |
| `2embed` | 2Embed | 2embed.cc |
| `autoembed-co` | AutoEmbed.co | autoembed.co |
| `vidsrc-xyz` | VidSrc.xyz | vidsrc.xyz |
| `moviesapi` | MoviesAPI | moviesapi.club |
| `nontongo` | NontonGo | nontongo.win |
| `111movies` | 111Movies | 111movies.com |
| `flicky` | Flicky | flicky.host |
| `embed-su` | Embed.su | embed.su |
| `primewire` | PrimeWire | primewire.tf |
| `smashystream` | SmashyStream | embed.smashystream.com |
| `videasy` | Videasy | player.videasy.net |
| `vidsrc-wtf-2` | VidSrc.wtf (API 2) | vidsrc.wtf |
| `vidsrc-wtf-3` | VidSrc.wtf (API 3) | vidsrc.wtf |
| `vidfast` | VidFast | vidfast.pro |
| `embed-api` | Embed API | player.embed-api.stream |
| `vidsrc-me` | VidSrc.me | vidsrc.me |
| `multiembed` | MultiEmbed | multiembed.mov |
| `vidsrc-pro` | VidSrc.pro | vidsrc.pro |
| `vidsrc-to` | VidSrc.to | vidsrc.to |
| `vidfast-to` | VidFast.to | vidfast.to |

This is a historical reference only; the live list is whatever the remote endpoint currently returns. View the exact patterns with:

```bash
git show 7835e10^:src/utils/video-sources.json
```

## Appendix B — Related documentation

- `src/DOCS/CUSTOM-API.md` — the TMDB Embed API response shape (`source.files`). Note: the current parser accepts only `links` or `servers`; an API returning `source.files` needs an adapter or parser extension before it can be used as an `isApiSource` source.
- `src/DOCS/VIDEOPLAYER.md` — exploratory Vidstack notes. The current API-source player is Video.js (`VideoJsPlayer.tsx`), not Vidstack.

