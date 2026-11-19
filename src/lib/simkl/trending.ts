import { SIMKL_DATA_BASE, simklFetch } from "./client";
import { simklFanartUrl, simklPosterUrl, toRecordId } from "./ids";
import type { SimklGenreEntry, SimklTrendingItem } from "./types";
import type { Media } from "@/utils/types";

/**
 * Trending and genre browsing.
 *
 * SIMKL's live `/tv/trending` response does not include TMDB ids, so it cannot
 * drive this app. The documented source is the pre-built JSON on
 * data.simkl.in, which is Cloudflare-cached, needs no token, and does not count
 * against any rate limit:
 * https://api.simkl.org/api-reference/trending.md
 */

export const SIMKL_TRENDING_TYPES = ["movies", "tv", "anime"] as const;
export type SimklTrendingType = (typeof SIMKL_TRENDING_TYPES)[number];

export const SIMKL_TRENDING_RANGES = ["today", "week", "month"] as const;
export type SimklTrendingRange = (typeof SIMKL_TRENDING_RANGES)[number];

export type SimklTrendingSize = 100 | 500;

/** Adult genres and gameplay dumps are excluded from general-audience UI. */
const EXCLUDED_GENRE_SLUGS = new Set(["erotica", "hentai", "video-game-play"]);

const CACHE_TTL_MS: Record<SimklTrendingRange, number> = {
  today: 3_600_000,
  week: 86_400_000,
  month: 86_400_000,
};

const SESSION_PREFIX = "simkl:trending:";
const memoryCache = new Map<
  string,
  { items: SimklTrendingItem[]; expiresAt: number }
>();

function readSessionCache(key: string): SimklTrendingItem[] | null {
  try {
    const raw = sessionStorage.getItem(SESSION_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      items?: unknown;
      expiresAt?: unknown;
    };
    if (!Array.isArray(parsed.items)) return null;
    if (typeof parsed.expiresAt !== "number" || parsed.expiresAt < Date.now()) {
      sessionStorage.removeItem(SESSION_PREFIX + key);
      return null;
    }
    return parsed.items as SimklTrendingItem[];
  } catch {
    return null;
  }
}

function writeSessionCache(
  key: string,
  items: SimklTrendingItem[],
  expiresAt: number
): void {
  try {
    sessionStorage.setItem(
      SESSION_PREFIX + key,
      JSON.stringify({ items, expiresAt })
    );
  } catch {
    // Quota or privacy mode: the in-memory cache still applies for this page.
  }
}

async function fetchDataFile<T>(
  path: string,
  signal?: AbortSignal
): Promise<T> {
  return simklFetch<T>(path, {
    base: SIMKL_DATA_BASE,
    queued: false,
    signal,
  });
}

export async function getTrending(
  type: SimklTrendingType,
  options: {
    range?: SimklTrendingRange;
    size?: SimklTrendingSize;
    signal?: AbortSignal;
  } = {}
): Promise<SimklTrendingItem[]> {
  const { range = "today", size = 100, signal } = options;
  const key = `${type}:${range}:${size}`;
  const now = Date.now();

  const cached = memoryCache.get(key);
  if (cached && cached.expiresAt > now) return cached.items;

  const fromSession = readSessionCache(key);
  if (fromSession) {
    memoryCache.set(key, {
      items: fromSession,
      expiresAt: now + CACHE_TTL_MS[range],
    });
    return fromSession;
  }

  const payload = await fetchDataFile<SimklTrendingItem[] | null>(
    `/discover/trending/${type}/${range}_${size}.json`,
    signal
  );
  const items = Array.isArray(payload) ? payload : [];
  const expiresAt = now + CACHE_TTL_MS[range];

  memoryCache.set(key, { items, expiresAt });
  writeSessionCache(key, items, expiresAt);
  return items;
}

export async function getGenreIndex(
  type: SimklTrendingType,
  signal?: AbortSignal
): Promise<SimklGenreEntry[]> {
  const payload = await fetchDataFile<SimklGenreEntry[] | null>(
    `/discover/trending/${type}/genre/index.json`,
    signal
  );
  if (!Array.isArray(payload)) return [];

  return payload.filter(
    entry =>
      typeof entry?.slug === "string" &&
      typeof entry?.name === "string" &&
      !EXCLUDED_GENRE_SLUGS.has(entry.slug)
  );
}

export async function getGenre(
  type: SimklTrendingType,
  slug: string,
  signal?: AbortSignal
): Promise<SimklTrendingItem[]> {
  if (!/^[a-z0-9-]+$/.test(slug)) return [];

  const payload = await fetchDataFile<SimklTrendingItem[] | null>(
    `/discover/trending/${type}/genre/${slug}_month_500.json`,
    signal
  );
  return Array.isArray(payload) ? payload : [];
}

/** `MM/DD/YYYY` (SIMKL) -> `YYYY-MM-DD`; already-ISO values pass through. */
export function releaseDateIso(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();

  const usFormat = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (usFormat) {
    const [, month, day, year] = usFormat;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  return undefined;
}

function rating(item: SimklTrendingItem): number {
  return (
    item.ratings?.simkl?.rating ??
    item.ratings?.imdb?.rating ??
    item.ratings?.mal?.rating ??
    0
  );
}

/**
 * Maps a trending row to the app's `Media` shape.
 * Returns `null` when the row cannot be opened honestly (no title or no TMDB id).
 */
export function trendingItemToMedia(
  item: SimklTrendingItem,
  mediaType: "movie" | "tv"
): (Media & { media_id: number }) | null {
  const title = (item.title ?? item.title_romaji ?? "").trim();
  const tmdbId = toRecordId(item.ids?.tmdb);
  if (!title || !tmdbId) return null;

  const released = releaseDateIso(item.release_date);

  return {
    id: tmdbId,
    media_id: tmdbId,
    title,
    name: title,
    media_type: mediaType,
    poster_path: null,
    backdrop_path: simklFanartUrl(item.fanart, "_w") ?? null,
    overview: item.overview ?? "",
    vote_average: rating(item),
    release_date: released,
    first_air_date: released,
    custom_poster_url: simklPosterUrl(item.poster, "_m") ?? null,
    genre_ids: [],
  };
}

export function trendingToMediaList(
  items: SimklTrendingItem[],
  mediaType: "movie" | "tv"
): Array<Media & { media_id: number }> {
  const seen = new Set<number>();
  const media: Array<Media & { media_id: number }> = [];

  for (const item of items) {
    const mapped = trendingItemToMedia(item, mediaType);
    if (!mapped || seen.has(mapped.id)) continue;
    seen.add(mapped.id);
    media.push(mapped);
  }

  return media;
}
