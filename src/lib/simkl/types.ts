import type { SimklRawIds } from "./ids";

export interface SimklTokenResponse {
  access_token: string;
  token_type: string;
  scope: string;
  expires_in?: number;
}

export type SimklLibraryKind = "movie" | "show" | "anime";

export type SimklLibraryStatus =
  "watching" | "plantowatch" | "completed" | "hold" | "dropped";

export const SIMKL_LIBRARY_TYPES = ["movies", "shows", "anime"] as const;
export type SimklLibraryType = (typeof SIMKL_LIBRARY_TYPES)[number];

export const SIMKL_LIBRARY_STATUSES = [
  "watching",
  "plantowatch",
  "completed",
  "hold",
  "dropped",
] as const;

/** The `movie` / `show` / `anime` block on a library or catalog record. */
export interface SimklMediaObject {
  title?: string;
  year?: number;
  poster?: string | null;
  fanart?: string | null;
  runtime?: number | null;
  ids?: SimklRawIds;
}

export interface SimklEpisodeRef {
  number: number;
  watched_at?: string | null;
}

export interface SimklSeasonRef {
  number: number;
  episodes?: SimklEpisodeRef[];
}

/** Raw `/sync/all-items` row, exactly as SIMKL returns it. */
export interface SimklListItem {
  added_to_watchlist_at?: string | null;
  last_watched_at?: string | null;
  user_rated_at?: string | null;
  user_rating?: number | null;
  status?: SimklLibraryStatus | string | null;
  last_watched?: string | null;
  next_to_watch?: string | null;
  watched_episodes_count?: number | null;
  total_episodes_count?: number | null;
  not_aired_episodes_count?: number | null;
  anime_type?: string | null;
  movie?: SimklMediaObject;
  show?: SimklMediaObject;
  anime?: SimklMediaObject;
  seasons?: SimklSeasonRef[];
  episodes?: SimklEpisodeRef[];
}

/**
 * A library row tagged with the bucket it came from. SIMKL does not include
 * this in the payload, but `/sync/all-items` groups rows by type and anime rows
 * reuse the `show` key, so callers cannot infer it reliably.
 */
export interface SimklLibraryItem extends SimklListItem {
  kind: SimklLibraryKind;
}

/** `/sync/activities` — the snapshot that gates every sync. */
export interface SimklActivityBucket {
  all?: string | null;
  rated_at?: string | null;
  playback?: string | null;
  plantowatch?: string | null;
  watching?: string | null;
  completed?: string | null;
  hold?: string | null;
  dropped?: string | null;
  removed_from_list?: string | null;
}

export interface SimklActivities {
  all?: string | null;
  settings?: SimklActivityBucket;
  tv_shows?: SimklActivityBucket;
  anime?: SimklActivityBucket;
  movies?: SimklActivityBucket;
  custom_lists?: { lists?: Record<string, string | null> };
}

export interface SimklHistorySyncResponse {
  added?: {
    movies?: number;
    shows?: number;
    episodes?: number;
  };
  not_found?: {
    movies?: unknown[];
    shows?: unknown[];
    episodes?: unknown[];
  };
  error?: string;
}

export interface SimklWatchHistoryResponse {
  movies: SimklListItem[];
  shows: SimklListItem[];
  anime: SimklListItem[];
}

/** A trending / genre data-file row from data.simkl.in. */
export interface SimklTrendingItem {
  title?: string;
  title_romaji?: string;
  year?: number;
  url?: string;
  poster?: string | null;
  fanart?: string | null;
  logo?: string | null;
  ids?: SimklRawIds;
  release_date?: string;
  rank?: number | null;
  drop_rate?: string | null;
  watched?: number;
  plan_to_watch?: number;
  watching?: number;
  completed?: number;
  ratings?: {
    simkl?: { rating: number; votes: number } | null;
    imdb?: { rating: number; votes: number } | null;
    mal?: { rating: number; votes: number } | null;
  };
  overview?: string;
  genres?: string[];
  runtime?: string | number | null;
  status?: string;
  network?: string | null;
  country?: string | null;
  certification?: string | null;
  anime_type?: string;
  total_episodes?: number | null;
  ep_count?: number | null;
  metadata?: string;
}

export interface SimklGenreEntry {
  name: string;
  slug: string;
  count: number;
}
