import { SimklApiError, simklCatalog, simklFetch } from "./client";
import { normalizeSimklIds, toRecordId, type SimklRawIds } from "./ids";
import type {
  SimklActivities,
  SimklHistorySyncResponse,
  SimklLibraryItem,
  SimklLibraryKind,
  SimklLibraryStatus,
  SimklLibraryType,
  SimklListItem,
  SimklMediaObject,
  SimklWatchHistoryResponse,
} from "./types";

const ANIME_TMDB_CACHE_PREFIX = "simkl:anime-tmdb:";
const ANIME_TMDB_CACHE_DAYS = 30;

/** Upper bound on catalog lookups per sync/tab read. Cached calls, no quota. */
const MAX_TMDB_RESOLUTIONS = 60;
const TMDB_RESOLUTION_CONCURRENCY = 4;

export interface GetLibraryOptions {
  token: string;
  type?: SimklLibraryType;
  status?: SimklLibraryStatus;
  /** Only return rows changed strictly after this ISO timestamp. */
  dateFrom?: string;
  /** Pull `seasons[].episodes[]`. */
  includeEpisodes?: boolean;
  /** Include episode rows for `completed` / `dropped` buckets too. */
  includeAllEpisodes?: boolean;
  /** Add per-episode `watched_at`. Requires `includeEpisodes`. */
  episodeWatchedAt?: boolean;
  /** Cheap ID snapshot with every external id (`extended=ids_only`). */
  idsOnly?: boolean;
  signal?: AbortSignal;
}

export function isMaxItemsError(error: unknown): boolean {
  return (
    error instanceof SimklApiError &&
    error.status === 400 &&
    /max_items|too many items/i.test(error.message)
  );
}

function libraryPath(
  type?: SimklLibraryType,
  status?: SimklLibraryStatus
): string {
  if (type && status) return `/sync/all-items/${type}/${status}`;
  if (type) return `/sync/all-items/${type}`;
  return "/sync/all-items";
}

function flattenLibrary(
  payload: Record<string, SimklListItem[] | null> | SimklListItem[] | null
): SimklLibraryItem[] {
  if (!payload) return [];
  if (Array.isArray(payload)) {
    // Defensive: single-bucket responses have always been wrapped, but a bare
    // array would otherwise crash callers.
    return payload.map(item => ({ ...item, kind: "show" as const }));
  }

  const items: SimklLibraryItem[] = [];
  const buckets: Array<[SimklLibraryType, "movie" | "show" | "anime"]> = [
    ["movies", "movie"],
    ["shows", "show"],
    ["anime", "anime"],
  ];

  for (const [key, kind] of buckets) {
    const rows = payload[key];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      items.push({ ...row, kind });
    }
  }

  return items;
}

export async function getActivities(
  token: string,
  signal?: AbortSignal
): Promise<SimklActivities> {
  return simklFetch<SimklActivities>("/sync/activities", { token, signal });
}

/**
 * Reads the user's library.
 *
 * Continuous sync must pass `dateFrom` — see
 * https://api.simkl.org/api-reference/simkl/get-all-items.md
 */
export async function getLibrary(
  options: GetLibraryOptions
): Promise<SimklLibraryItem[]> {
  const {
    token,
    type,
    status,
    dateFrom,
    includeEpisodes,
    includeAllEpisodes,
    episodeWatchedAt,
    idsOnly,
    signal,
  } = options;

  const params: Record<string, string | undefined> = {
    date_from: dateFrom,
    extended: idsOnly ? "ids_only" : includeEpisodes ? "full" : undefined,
    include_all_episodes: includeAllEpisodes ? "yes" : undefined,
    episode_watched_at: episodeWatchedAt ? "yes" : undefined,
  };

  const payload = await simklFetch<
    Record<string, SimklListItem[] | null> | SimklListItem[] | null
  >(libraryPath(type, status), { token, params, signal });

  const items = flattenLibrary(payload);
  if (!idsOnly) {
    await enrichMissingTmdbIds(
      items.map(item => ({ item, kind: item.kind })),
      signal
    );
  }
  return items;
}

/** Item-level library snapshot, used by the read-only Simkl tab. */
export async function getWatchHistoryByType(
  token: string,
  signal?: AbortSignal
): Promise<SimklWatchHistoryResponse> {
  const payload = await simklFetch<Record<
    string,
    SimklListItem[] | null
  > | null>("/sync/all-items", { token, signal });

  const movies = payload?.movies ?? [];
  const shows = payload?.shows ?? [];
  const anime = payload?.anime ?? [];

  await enrichMissingTmdbIds(
    [
      ...movies.map(item => ({ item, kind: "movie" as const })),
      ...shows.map(item => ({ item, kind: "show" as const })),
      ...anime.map(item => ({ item, kind: "anime" as const })),
    ],
    signal
  );

  return { movies, shows, anime };
}

/**
 * Writes a resolved TMDB id back onto rows whose `ids` block lacks one.
 *
 * Anime library rows usually only carry `simkl` / `mal` / `anidb`, but this app
 * is TMDB-driven. The catalog summary used to resolve them is Cloudflare-cached,
 * needs no token and does not count against the rate limit.
 */
export async function enrichMissingTmdbIds(
  rows: Array<{ item: SimklListItem; kind: SimklLibraryKind }>,
  signal?: AbortSignal
): Promise<{ resolved: number; unresolved: number }> {
  const pending: SimklRawIds[] = [];

  for (const { item, kind } of rows) {
    if (pending.length >= MAX_TMDB_RESOLUTIONS) break;
    const ids = libraryMediaObject(item)?.ids;
    if (!ids) continue;
    const normalized = normalizeSimklIds(ids);
    if (normalized.tmdb || !normalized.simkl) continue;
    // Only anime hides the TMDB id; everything else is matched by TMDB already.
    if (kind !== "anime") continue;
    pending.push(ids);
  }

  let resolved = 0;
  for (let i = 0; i < pending.length; i += TMDB_RESOLUTION_CONCURRENCY) {
    const batch = pending.slice(i, i + TMDB_RESOLUTION_CONCURRENCY);
    await Promise.all(
      batch.map(async ids => {
        const simklId = normalizeSimklIds(ids).simkl;
        if (!simklId) return;
        const tmdb = await resolveAnimeTmdbId(simklId, signal);
        if (!tmdb) return;
        ids.tmdb = String(tmdb);
        resolved += 1;
      })
    );
  }

  return { resolved, unresolved: pending.length - resolved };
}

export interface SimklHistoryIds {
  tmdb?: number;
  imdb?: string;
  simkl?: number;
  tvdb?: number;
}

export interface SimklHistoryMovieInput {
  title: string;
  year?: number;
  watched_at?: string;
  ids: SimklHistoryIds;
}

export interface SimklHistoryShowInput {
  title: string;
  year?: number;
  status?: SimklLibraryStatus;
  ids: SimklHistoryIds;
  seasons?: Array<{
    number: number;
    episodes: Array<{ number: number; watched_at?: string }>;
  }>;
}

export interface SimklHistoryPayload {
  movies?: SimklHistoryMovieInput[];
  shows?: SimklHistoryShowInput[];
}

export async function addToHistory(
  token: string,
  items: SimklHistoryPayload
): Promise<{ added: number; notFound: number }> {
  const data = await simklFetch<SimklHistorySyncResponse>("/sync/history", {
    method: "POST",
    token,
    body: items,
  });

  return {
    added:
      (data.added?.movies ?? 0) +
      (data.added?.shows ?? 0) +
      (data.added?.episodes ?? 0),
    notFound:
      (data.not_found?.movies?.length ?? 0) +
      (data.not_found?.shows?.length ?? 0) +
      (data.not_found?.episodes?.length ?? 0),
  };
}

/**
 * Anime rows from `/sync/all-items` usually carry only `simkl` / `mal` / `anidb`
 * ids. The catalog summary is Cloudflare-cached, needs no token, and does not
 * count against the quota, so it is a cheap way to recover a TMDB id.
 */
export async function resolveAnimeTmdbId(
  simklId: number | string,
  signal?: AbortSignal
): Promise<number | undefined> {
  const id = toRecordId(simklId);
  if (!id) return undefined;

  const cached = readAnimeTmdbCache(id);
  if (cached !== undefined) return cached;

  try {
    const summary = await simklCatalog<{ ids?: SimklRawIds }>(
      `/anime/${id}`,
      undefined,
      signal
    );
    const tmdb = normalizeSimklIds(summary?.ids).tmdb;
    if (tmdb) writeAnimeTmdbCache(id, tmdb);
    return tmdb;
  } catch {
    return undefined;
  }
}

function readAnimeTmdbCache(simklId: number): number | undefined {
  try {
    const raw = localStorage.getItem(`${ANIME_TMDB_CACHE_PREFIX}${simklId}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { tmdb?: unknown; at?: unknown };
    const at = typeof parsed.at === "number" ? parsed.at : 0;
    const agesOut = Date.now() - at > ANIME_TMDB_CACHE_DAYS * 86_400_000;
    if (agesOut) {
      localStorage.removeItem(`${ANIME_TMDB_CACHE_PREFIX}${simklId}`);
      return undefined;
    }
    return toRecordId(parsed.tmdb);
  } catch {
    return undefined;
  }
}

function writeAnimeTmdbCache(simklId: number, tmdb: number): void {
  try {
    localStorage.setItem(
      `${ANIME_TMDB_CACHE_PREFIX}${simklId}`,
      JSON.stringify({ tmdb, at: Date.now() })
    );
  } catch {
    // Storage is optional; a failed write only costs an extra lookup.
  }
}

export function libraryMediaObject(
  item: Pick<SimklListItem, "movie" | "show" | "anime">
): SimklMediaObject | undefined {
  return item.movie ?? item.show ?? item.anime;
}

/**
 * The `ids` block of a library row.
 *
 * Rich responses nest it under `movie` / `show` / `anime`; the reduced
 * `extended=ids_only` snapshot puts it at the top level instead.
 */
export function libraryItemIds(item: SimklListItem): SimklRawIds | undefined {
  const media = libraryMediaObject(item);
  if (media?.ids) return media.ids;
  return (item as { ids?: SimklRawIds }).ids;
}

/** Cache-only anime TMDB lookup — never performs a network request. */
export function readCachedAnimeTmdbId(
  simklId: number | string
): number | undefined {
  const id = toRecordId(simklId);
  return id ? readAnimeTmdbCache(id) : undefined;
}

/**
 * Last watched episode of a show/anime.
 * `last_watched` is `"S01E01"` for TV and `"E6"` for season-less anime.
 */
export function getLastWatchedEpisode(
  item: SimklListItem
): { season: number; episode: number } | null {
  if (item.last_watched) {
    const showMatch = item.last_watched.match(/S(\d+)E(\d+)/i);
    if (showMatch) {
      return {
        season: parseInt(showMatch[1], 10),
        episode: parseInt(showMatch[2], 10),
      };
    }

    const animeMatch = item.last_watched.match(/E(\d+)/i);
    if (animeMatch) {
      return { season: 1, episode: parseInt(animeMatch[1], 10) };
    }
  }

  let lastWatched: { season: number; episode: number; date: number } | null =
    null;

  for (const season of item.seasons ?? []) {
    for (const episode of season.episodes ?? []) {
      if (!episode.watched_at) continue;
      const date = new Date(episode.watched_at).getTime();
      if (Number.isNaN(date)) continue;
      if (!lastWatched || date > lastWatched.date) {
        lastWatched = {
          season: season.number,
          episode: episode.number,
          date,
        };
      }
    }
  }

  if (lastWatched) {
    return { season: lastWatched.season, episode: lastWatched.episode };
  }

  return null;
}

/** Every `watched_at` episode recorded in a library row. */
export function getWatchedEpisodes(
  item: SimklListItem
): Array<{ season: number; episode: number; watched_at?: string }> {
  const episodes: Array<{
    season: number;
    episode: number;
    watched_at?: string;
  }> = [];

  for (const season of item.seasons ?? []) {
    for (const episode of season.episodes ?? []) {
      episodes.push({
        season: season.number,
        episode: episode.number,
        watched_at: episode.watched_at ?? undefined,
      });
    }
  }

  return episodes;
}
