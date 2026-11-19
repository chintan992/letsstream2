/**
 * ID helpers for SIMKL responses.
 *
 * SIMKL returns every external id as a quoted string and only `simkl` /
 * `simkl_id` as an integer:
 * https://api.simkl.org/conventions/standard-media-objects.md
 *
 * The rest of this app keys watch history on numeric TMDB ids, so ids are
 * normalised once, at the boundary, and never compared in their raw form.
 */

export type SimklMediaType = "movie" | "tv";

export interface SimklRawIds {
  simkl?: number | string | null;
  simkl_id?: number | string | null;
  slug?: string | null;
  imdb?: string | null;
  tmdb?: number | string | null;
  tvdb?: number | string | null;
  mal?: number | string | null;
  anidb?: number | string | null;
  [key: string]: unknown;
}

export interface NormalizedSimklIds {
  simkl?: number;
  tmdb?: number;
  tvdb?: number;
  imdb?: string;
  slug?: string;
}

/** Trimmed positive integer, or undefined. Accepts `"1771"` and `1771`. */
export function toRecordId(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isInteger(value) && value > 0 ? value : undefined;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return undefined;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
}

export function normalizeSimklIds(
  ids: SimklRawIds | null | undefined
): NormalizedSimklIds {
  if (!ids) return {};

  const imdb =
    typeof ids.imdb === "string" && ids.imdb.trim()
      ? ids.imdb.trim()
      : undefined;
  const slug =
    typeof ids.slug === "string" && ids.slug.trim()
      ? ids.slug.trim()
      : undefined;

  return {
    simkl: toRecordId(ids.simkl) ?? toRecordId(ids.simkl_id),
    tmdb: toRecordId(ids.tmdb),
    tvdb: toRecordId(ids.tvdb),
    imdb,
    slug,
  };
}

/** Stable map key. Always normalises, so "1771" and 1771 cannot diverge. */
export function mediaKey(
  mediaType: SimklMediaType,
  mediaId: number | string | null | undefined
): string | null {
  const id = toRecordId(mediaId);
  return id ? `${mediaType}_${id}` : null;
}

export function simklPosterUrl(
  posterPath: string | null | undefined,
  size: "_c" | "_m" | "_w" = "_m"
): string | undefined {
  if (!posterPath) return undefined;
  return `https://wsrv.nl/?url=https://simkl.in/posters/${posterPath}${size}.webp&q=90`;
}

export function simklFanartUrl(
  fanartPath: string | null | undefined,
  size: "_w" | "_medium" | "_mobile" = "_w"
): string | undefined {
  if (!fanartPath) return undefined;
  return `https://wsrv.nl/?url=https://simkl.in/fanart/${fanartPath}${size}.webp&q=90`;
}

export type SimklWebKind = "movie" | "tv" | "anime";

const SIMKL_WEB_SECTION: Record<SimklWebKind, string> = {
  movie: "movies",
  tv: "tv",
  anime: "anime",
};

/** `https://simkl.com/{section}/{simkl_id}/{slug}` — the required link-back. */
export function simklWebUrl(
  kind: SimklWebKind,
  simklId: number | string | null | undefined,
  slug?: string | null
): string | undefined {
  const id = toRecordId(simklId);
  if (!id) return undefined;
  const suffix = slug ? `/${slug}` : "";
  return `https://simkl.com/${SIMKL_WEB_SECTION[kind]}/${id}${suffix}`;
}

/** "Most Watched" landing pages, used for trending attribution. */
export const SIMKL_MOST_WATCHED_URL: Record<SimklWebKind, string> = {
  movie: "https://simkl.com/movies/best-movies/most-watched/",
  tv: "https://simkl.com/tv/best-shows/most-watched/",
  anime: "https://simkl.com/anime/best-anime/most-watched/",
};
