/**
 * SIMKL <-> Firebase watch history sync.
 *
 * Implements the documented two-phase model:
 *   Phase 1 (first sync) — one full pull, then save the `/sync/activities`
 *     snapshot that was read *before* the pull.
 *   Phase 2 (every later sync) — read `/sync/activities`; if `all` has not
 *     moved, stop. Otherwise pull only the `date_from` delta.
 *
 * Calling `/sync/all-items` on a timer without this gate gets a `client_id`
 * suspended, so the gate is not optional:
 * https://api.simkl.org/api-reference/simkl/get-all-items.md
 * https://api.simkl.org/guides/sync.md
 */

import { db } from "@/lib/firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import {
  addToHistory,
  getActivities,
  getLastWatchedEpisode,
  getLibrary,
  getWatchedEpisodes,
  isMaxItemsError,
  libraryItemIds,
  libraryMediaObject,
  readCachedAnimeTmdbId,
  mediaKey,
  normalizeSimklIds,
  simklPosterUrl,
  SIMKL_LIBRARY_STATUSES,
  type SimklActivities,
  type SimklHistoryIds,
  type SimklHistoryPayload,
  type SimklLibraryItem,
  type SimklLibraryType,
} from "@/lib/simkl";
import { WatchHistoryItem } from "@/contexts/types/watch-history";
import { getMovieDetails, getTVDetails } from "@/utils/api";

/** Auto-sync runs at most this often per device, on top of the activities gate. */
const SYNC_COOLDOWN_MS = 6 * 60 * 60 * 1000;
const TYPE_FALLBACK_ORDER: SimklLibraryType[] = ["shows", "movies", "anime"];
const DEFAULT_MOVIE_DURATION = 7200;
const DEFAULT_EPISODE_DURATION = 2700;
/** A watch counts as finished for export at this fraction of its runtime. */
const COMPLETED_PROGRESS = 0.9;
const MAX_ERRORS = 25;

export interface SyncResult {
  imported: number;
  exported: number;
  merged: number;
  /** True when nothing was fetched because there were no changes. */
  skipped: boolean;
  errors: string[];
}

export interface SyncState {
  activities?: SimklActivities | null;
  lastSyncAt?: string | null;
  isSyncing?: boolean;
  lastResult?: SyncResult | null;
}

export interface SyncOptions {
  /** Bypass the per-device cooldown and the "nothing changed" short-circuit. */
  force?: boolean;
  /** Ignore the saved snapshot and perform a full pull. */
  fullPull?: boolean;
}

interface PartialSyncResult {
  imported?: number;
  exported?: number;
  merged?: number;
  errors: string[];
}

function emptyResult(): SyncResult {
  return { imported: 0, exported: 0, merged: 0, skipped: false, errors: [] };
}

function describeError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message)
    return `${fallback}: ${error.message}`;
  return fallback;
}

function pushError(errors: string[], message: string): void {
  if (errors.length < MAX_ERRORS) {
    errors.push(message);
  } else if (errors.length === MAX_ERRORS) {
    errors.push("…more SIMKL sync warnings were truncated.");
  }
}

function absorb(target: SyncResult, source: PartialSyncResult): void {
  target.imported += source.imported ?? 0;
  target.exported += source.exported ?? 0;
  target.merged += source.merged ?? 0;
  for (const error of source.errors) pushError(target.errors, error);
}

function timestamp(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function readSyncState(userId: string): Promise<SyncState> {
  try {
    const snapshot = await getDoc(doc(db, "simklSync", userId));
    return snapshot.exists() ? (snapshot.data() as SyncState) : {};
  } catch {
    return {};
  }
}

export async function updateSyncState(
  userId: string,
  updates: Partial<SyncState>
): Promise<void> {
  try {
    await setDoc(
      doc(db, "simklSync", userId),
      { ...updates, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch {
    // Sync-state tracking is best-effort; never fail the sync because of it.
    console.debug("Could not persist SIMKL sync state.");
  }
}

/**
 * Bidirectional sync between Firebase watch history and SIMKL.
 * Returns quickly with `skipped: true` when SIMKL reports no changes.
 */
export async function performBidirectionalSync(
  userId: string,
  simklToken: string,
  options: SyncOptions = {}
): Promise<SyncResult> {
  const result = emptyResult();
  const state = await readSyncState(userId);
  const lastSync = timestamp(state.lastSyncAt);

  if (
    !options.force &&
    lastSync > 0 &&
    Date.now() - lastSync < SYNC_COOLDOWN_MS
  ) {
    result.skipped = true;
    return result;
  }

  let activities: SimklActivities;
  try {
    // The snapshot must be read *before* the pull so anything the user changes
    // while it runs is still newer than what we save.
    activities = await getActivities(simklToken);
  } catch (error) {
    result.skipped = true;
    pushError(
      result.errors,
      describeError(error, "Could not read SIMKL activities")
    );
    await updateSyncState(userId, { isSyncing: false, lastResult: result });
    return result;
  }

  const previous = state.activities ?? null;
  const neverHadActivity =
    Boolean(previous) && !previous?.all && !activities?.all;
  const unchanged =
    neverHadActivity ||
    Boolean(
      previous?.all && activities?.all && previous.all === activities.all
    );

  if (!options.force && unchanged) {
    result.skipped = true;
    await updateSyncState(userId, {
      activities,
      lastSyncAt: new Date().toISOString(),
      isSyncing: false,
      lastResult: result,
    });
    return result;
  }

  const dateFrom = options.fullPull ? undefined : (previous?.all ?? undefined);

  try {
    const library = await pullLibrary(simklToken, dateFrom, result.errors);
    const firebaseHistory = await fetchFirebaseWatchHistory(userId);

    absorb(result, await importFromSimkl(userId, library, firebaseHistory));
    absorb(
      result,
      await exportToSimkl(
        simklToken,
        firebaseHistory,
        library,
        Boolean(dateFrom)
      )
    );
  } catch (error) {
    // Do not save the snapshot — the next run must re-fetch the same window.
    pushError(result.errors, describeError(error, "SIMKL sync failed"));
    await updateSyncState(userId, { isSyncing: false, lastResult: result });
    return result;
  }

  await updateSyncState(userId, {
    activities,
    lastSyncAt: new Date().toISOString(),
    isSyncing: false,
    lastResult: result,
  });

  return result;
}

/**
 * Pulls the library, degrading the request size the way the docs describe when
 * a response is refused for exceeding `max_items`.
 */
async function pullLibrary(
  token: string,
  dateFrom: string | undefined,
  errors: string[]
): Promise<SimklLibraryItem[]> {
  const base = dateFrom
    ? { token, dateFrom, includeEpisodes: true, episodeWatchedAt: true }
    : {
        token,
        includeEpisodes: true,
        includeAllEpisodes: true,
        episodeWatchedAt: true,
      };

  try {
    return await getLibrary(base);
  } catch (error) {
    if (!isMaxItemsError(error)) throw error;
  }

  const items: SimklLibraryItem[] = [];
  for (const type of TYPE_FALLBACK_ORDER) {
    try {
      items.push(...(await getLibrary({ ...base, type })));
      continue;
    } catch (error) {
      if (!isMaxItemsError(error)) throw error;
    }

    for (const status of SIMKL_LIBRARY_STATUSES) {
      try {
        items.push(...(await getLibrary({ ...base, type, status })));
      } catch (error) {
        if (!isMaxItemsError(error)) throw error;
        pushError(
          errors,
          `SIMKL refused the ${type}/${status} chunk (too large)`
        );
      }
    }
  }

  return items;
}

async function fetchFirebaseWatchHistory(
  userId: string
): Promise<WatchHistoryItem[]> {
  const snapshot = await getDocs(
    query(collection(db, "watchHistory"), where("user_id", "==", userId))
  );

  return snapshot.docs.map(
    entry => ({ id: entry.id, ...entry.data() }) as WatchHistoryItem
  );
}

function buildHistoryIndex(
  items: WatchHistoryItem[]
): Map<string, WatchHistoryItem[]> {
  const index = new Map<string, WatchHistoryItem[]>();

  for (const item of items) {
    const key = mediaKey(item.media_type, item.media_id);
    if (!key) continue;
    const bucket = index.get(key) ?? [];
    bucket.push(item);
    index.set(key, bucket);
  }

  return index;
}

function pickCanonical(items: WatchHistoryItem[]): WatchHistoryItem {
  return [...items].sort(
    (a, b) =>
      timestamp(b.last_watched_at ?? b.created_at) -
      timestamp(a.last_watched_at ?? a.created_at)
  )[0];
}

async function importFromSimkl(
  userId: string,
  simklItems: SimklLibraryItem[],
  firebaseHistory: WatchHistoryItem[]
): Promise<PartialSyncResult> {
  const result: PartialSyncResult = { imported: 0, merged: 0, errors: [] };
  const index = buildHistoryIndex(firebaseHistory);

  for (const simklItem of simklItems) {
    const media = libraryMediaObject(simklItem);
    if (!media) continue;

    const mediaType = simklItem.kind === "movie" ? "movie" : "tv";
    const tmdbId = normalizeSimklIds(media.ids).tmdb;

    if (!tmdbId) {
      pushError(
        result.errors,
        `Could not match "${media.title ?? "Unknown"}" (SIMKL ${simklItem.kind}) to a TMDB id — skipped.`
      );
      continue;
    }

    const key = mediaKey(mediaType, tmdbId);
    if (!key) continue;

    try {
      const matches = index.get(key);
      if (matches?.length) {
        const canonical = pickCanonical(matches);
        if (shouldSimklOverwrite(simklItem, canonical)) {
          await mergeSimklToFirebase(simklItem, canonical);
          result.merged = (result.merged ?? 0) + 1;
        }
        if (matches.length > 1) {
          pushError(
            result.errors,
            `Duplicate watch-history rows found for "${canonical.title}" — merged into the most recent one.`
          );
        }
        continue;
      }

      await createFirebaseItemFromSimkl(userId, simklItem, tmdbId, mediaType);
      result.imported = (result.imported ?? 0) + 1;

      // Prevent a second row for the same media later in this same payload.
      index.set(key, [
        {
          id: `${userId}_${mediaType}_${tmdbId}`,
          user_id: userId,
          media_id: tmdbId,
          media_type: mediaType,
          title: media.title ?? "",
          poster_path: "",
          backdrop_path: "",
          watch_position: 0,
          duration: 0,
          created_at: simklItem.last_watched_at ?? new Date().toISOString(),
          preferred_source: "",
        } as WatchHistoryItem,
      ]);
    } catch (error) {
      pushError(
        result.errors,
        describeError(error, `Failed to import "${media.title ?? "Unknown"}"`)
      );
    }
  }

  return result;
}

function watchedFraction(item: WatchHistoryItem): number {
  const position = Number(item.watch_position) || 0;
  const duration = Number(item.duration) || 0;
  return duration > 0 ? position / duration : 0;
}

function shouldSimklOverwrite(
  simklItem: SimklLibraryItem,
  firebaseItem: WatchHistoryItem
): boolean {
  if (simklItem.kind === "movie") {
    if (simklItem.status !== "completed") return false;
    return watchedFraction(firebaseItem) < COMPLETED_PROGRESS;
  }

  const simklEpisodes = simklItem.watched_episodes_count ?? 0;
  const firebaseEpisodes = Math.max(
    firebaseItem.episodes_watched?.length ?? 0,
    firebaseItem.episode ?? 0
  );

  if (simklEpisodes > firebaseEpisodes) return true;

  // Equal progress: let the more recent activity move the "continue watching"
  // pointer, which is what the user expects after watching on another device.
  return (
    timestamp(simklItem.last_watched_at) >
    timestamp(firebaseItem.last_watched_at ?? firebaseItem.created_at)
  );
}

function mergeEpisodeProgress(
  base: WatchHistoryItem,
  incoming: Array<{ season: number; episode: number; watched_at?: string }>
): NonNullable<WatchHistoryItem["episodes_watched"]> {
  const existing = new Map(
    (base.episodes_watched ?? []).map(episode => [
      `${episode.season}:${episode.episode}`,
      episode,
    ])
  );
  const duration =
    Number(base.duration) > 0
      ? Number(base.duration)
      : DEFAULT_EPISODE_DURATION;

  for (const episode of incoming) {
    const key = `${episode.season}:${episode.episode}`;
    if (existing.has(key)) continue;
    existing.set(key, {
      season: episode.season,
      episode: episode.episode,
      // SIMKL already knows the episode is watched; these values only feed the
      // app's own completion heuristic and export filter.
      watch_position: duration,
      duration,
      watched_at:
        episode.watched_at ??
        base.last_watched_at ??
        base.created_at ??
        new Date().toISOString(),
    });
  }

  return Array.from(existing.values()).sort(
    (a, b) => a.season - b.season || a.episode - b.episode
  );
}

async function mergeSimklToFirebase(
  simklItem: SimklLibraryItem,
  firebaseItem: WatchHistoryItem
): Promise<void> {
  const patch: Record<string, unknown> = {
    last_watched_at: simklItem.last_watched_at ?? new Date().toISOString(),
  };

  if (simklItem.kind === "movie") {
    if (simklItem.status === "completed") {
      const duration =
        Number(firebaseItem.duration) > 0
          ? Number(firebaseItem.duration)
          : DEFAULT_MOVIE_DURATION;
      patch.duration = duration;
      patch.watch_position = duration;
    }
  } else {
    const lastEpisode = getLastWatchedEpisode(simklItem);
    if (lastEpisode) {
      patch.season = lastEpisode.season;
      patch.episode = lastEpisode.episode;
    }

    const incomingEpisodes = getWatchedEpisodes(simklItem);
    if (incomingEpisodes.length > 0) {
      patch.episodes_watched = mergeEpisodeProgress(
        firebaseItem,
        incomingEpisodes
      );
    }
  }

  await setDoc(doc(db, "watchHistory", firebaseItem.id), patch, {
    merge: true,
  });
}

async function createFirebaseItemFromSimkl(
  userId: string,
  simklItem: SimklLibraryItem,
  tmdbId: number,
  mediaType: "movie" | "tv"
): Promise<void> {
  const simklMedia = libraryMediaObject(simklItem);
  let title = simklMedia?.title ?? "Unknown";
  let posterPath = "";
  let backdropPath = "";
  let overview = "";
  let rating = 0;
  let runtimeMinutes = Number(simklMedia?.runtime) || 0;

  try {
    if (mediaType === "movie") {
      const details = await getMovieDetails(tmdbId);
      if (details) {
        title = details.title || title;
        posterPath = details.poster_path || "";
        backdropPath = details.backdrop_path || "";
        overview = details.overview || "";
        rating = details.vote_average || 0;
        runtimeMinutes = Number(details.runtime) || runtimeMinutes;
      }
    } else {
      const details = await getTVDetails(tmdbId);
      if (details) {
        title = details.name || title;
        posterPath = details.poster_path || "";
        backdropPath = details.backdrop_path || "";
        overview = details.overview || "";
        rating = details.vote_average || 0;
        const episodeRuntime = Array.isArray(details.episode_run_time)
          ? details.episode_run_time[0]
          : undefined;
        runtimeMinutes = Number(episodeRuntime) || runtimeMinutes;
      }
    }
  } catch (error) {
    console.warn(
      `Could not fetch TMDB details for SIMKL item "${title}" (${mediaType} ${tmdbId}); importing SIMKL metadata instead.`,
      error
    );
  }

  const isMovie = mediaType === "movie";
  const isCompletedMovie = isMovie && simklItem.status === "completed";
  const lastEpisode = isMovie ? null : getLastWatchedEpisode(simklItem);
  const wiredEpisodes = isMovie ? [] : getWatchedEpisodes(simklItem);

  const episodeDuration =
    runtimeMinutes > 0 ? runtimeMinutes * 60 : DEFAULT_EPISODE_DURATION;
  const movieDuration =
    runtimeMinutes > 0 ? runtimeMinutes * 60 : DEFAULT_MOVIE_DURATION;
  const duration = isMovie ? movieDuration : episodeDuration;

  const watchedAt = simklItem.last_watched_at ?? new Date().toISOString();
  const docId = `${userId}_${mediaType}_${tmdbId}`;

  const item: Record<string, unknown> = {
    id: docId,
    user_id: userId,
    media_id: tmdbId,
    media_type: mediaType,
    title: title || "Unknown",
    poster_path: posterPath || "",
    custom_poster_url: simklPosterUrl(simklMedia?.poster, "_m") ?? "",
    backdrop_path: backdropPath || "",
    overview: overview || "",
    rating: rating || 0,
    watch_position: isCompletedMovie ? movieDuration : 0,
    duration,
    created_at: watchedAt,
    last_watched_at: watchedAt,
    preferred_source: "",
    episodes_watched: wiredEpisodes.map(episode => ({
      season: episode.season,
      episode: episode.episode,
      watch_position: episodeDuration,
      duration: episodeDuration,
      watched_at: episode.watched_at ?? watchedAt,
    })),
  };

  if (lastEpisode) {
    item.season = lastEpisode.season;
    item.episode = lastEpisode.episode;
  }

  await setDoc(doc(db, "watchHistory", docId), item);
}

function resolveReleaseYear(item: WatchHistoryItem): number | undefined {
  const withDates = item as WatchHistoryItem & {
    release_year?: string | number;
    release_date?: string;
  };

  const year = withDates.release_year;
  if (typeof year === "number" && year > 1900 && year < 2100) return year;
  if (typeof year === "string") {
    const parsed = parseInt(year, 10);
    if (parsed > 1900 && parsed < 2100) return parsed;
  }

  if (typeof withDates.release_date === "string" && withDates.release_date) {
    const match = withDates.release_date.match(/^\d{4}/);
    if (match) {
      const parsed = parseInt(match[0], 10);
      if (parsed > 1900 && parsed < 2100) return parsed;
    }
  }

  return undefined;
}

function completedEpisodeProgress(item: {
  watch_position: number;
  duration: number;
}): boolean {
  return (
    Number(item.duration) > 0 &&
    Number(item.watch_position) / Number(item.duration) >= COMPLETED_PROGRESS
  );
}

async function exportToSimkl(
  simklToken: string,
  firebaseHistory: WatchHistoryItem[],
  simklItems: SimklLibraryItem[],
  isDelta: boolean
): Promise<PartialSyncResult> {
  const result: PartialSyncResult = { exported: 0, errors: [] };
  const payload: SimklHistoryPayload = { movies: [], shows: [] };

  // A delta only contains the items that moved, so it cannot tell us what the
  // user already has. Fall back to the documented ID-only snapshot, which is the
  // cheapest full-library read.
  let knownSource = simklItems;
  if (isDelta && firebaseHistory.length > 0) {
    try {
      knownSource = await getLibrary({ token: simklToken, idsOnly: true });
    } catch (error) {
      pushError(
        result.errors,
        describeError(error, "Could not read the SIMKL library before export")
      );
      return result;
    }
  }

  const known = new Set<string>();
  for (const item of knownSource) {
    const ids = normalizeSimklIds(libraryItemIds(item));
    // Reduced snapshots carry TMDB ids for movies/shows but usually not for
    // anime; fall back to the cache so a library is never re-exported once the
    // ids have been resolved.
    const tmdb =
      ids.tmdb ??
      (item.kind === "anime" && ids.simkl
        ? readCachedAnimeTmdbId(ids.simkl)
        : undefined);
    const key = mediaKey(item.kind === "movie" ? "movie" : "tv", tmdb);
    if (key) known.add(key);
  }

  for (const item of firebaseHistory) {
    const key = mediaKey(item.media_type, item.media_id);
    if (!key || known.has(key)) continue;

    const tmdb = Number(item.media_id);
    if (!Number.isFinite(tmdb) || tmdb <= 0) continue;

    try {
      const ids: SimklHistoryIds = { tmdb };
      const year = resolveReleaseYear(item);
      const watchedAt = item.last_watched_at ?? item.created_at;

      if (item.media_type === "movie") {
        if (!completedEpisodeProgress(item)) continue;
        payload.movies!.push({
          title: item.title,
          ...(year ? { year } : {}),
          ...(watchedAt ? { watched_at: watchedAt } : {}),
          ids,
        });
        continue;
      }

      const episodes = new Map<
        number,
        Array<{ number: number; watched_at?: string }>
      >();

      for (const episode of item.episodes_watched ?? []) {
        if (!Number.isInteger(episode.season)) continue;
        if (!Number.isInteger(episode.episode)) continue;
        if (!completedEpisodeProgress(episode)) continue;
        const bucket = episodes.get(episode.season) ?? [];
        bucket.push({
          number: episode.episode,
          watched_at: episode.watched_at ?? watchedAt,
        });
        episodes.set(episode.season, bucket);
      }

      if (
        episodes.size === 0 &&
        typeof item.season === "number" &&
        typeof item.episode === "number" &&
        completedEpisodeProgress(item)
      ) {
        episodes.set(item.season, [
          { number: item.episode, watched_at: watchedAt },
        ]);
      }

      if (episodes.size === 0) continue;

      payload.shows!.push({
        title: item.title,
        ...(year ? { year } : {}),
        ids,
        seasons: Array.from(episodes, ([season, seasonEpisodes]) => ({
          number: season,
          episodes: seasonEpisodes,
        })),
      });
    } catch (error) {
      pushError(
        result.errors,
        describeError(error, `Failed to export "${item.title}"`)
      );
    }
  }

  if (
    (payload.movies?.length ?? 0) === 0 &&
    (payload.shows?.length ?? 0) === 0
  ) {
    return result;
  }

  try {
    const syncResult = await addToHistory(simklToken, payload);
    result.exported = syncResult.added;
    if (syncResult.notFound > 0) {
      pushError(
        result.errors,
        `SIMKL could not match ${syncResult.notFound} exported watch-history item(s).`
      );
    }
  } catch (error) {
    pushError(
      result.errors,
      describeError(error, "Failed to export watch history to SIMKL")
    );
  }

  return result;
}
