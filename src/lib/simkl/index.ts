/**
 * SIMKL integration entry point.
 *
 * Layout:
 *  - `client`   HTTP + rate-limit queue + typed errors
 *  - `ids`      response id normalisation and image/link helpers
 *  - `auth`     AUTH V1 OAuth through the Pages function
 *  - `library`  `/sync/*` reads and writes
 *  - `playback` `/scrobble/*`
 *  - `trending` data.simkl.in trending + genre files
 *
 * `SimklService` is kept as a small facade for existing call sites.
 */

export {
  SIMKL_API_BASE,
  SIMKL_APP_NAME,
  SIMKL_APP_VERSION,
  SIMKL_CLIENT_ID,
  SIMKL_DATA_BASE,
  SimklApiError,
  simklFetch,
} from "./client";

export {
  mediaKey,
  normalizeSimklIds,
  simklFanartUrl,
  simklPosterUrl,
  simklWebUrl,
  toRecordId,
  SIMKL_MOST_WATCHED_URL,
  type NormalizedSimklIds,
  type SimklMediaType,
  type SimklRawIds,
  type SimklWebKind,
} from "./ids";

export {
  exchangeCodeForToken,
  isSimklConfigured,
  simklRedirectUri,
  startAuthorization,
  SIMKL_REDIRECT_PATH,
} from "./auth";

export {
  addToHistory,
  getActivities,
  getLastWatchedEpisode,
  getLibrary,
  getWatchHistoryByType,
  getWatchedEpisodes,
  isMaxItemsError,
  libraryItemIds,
  libraryMediaObject,
  readCachedAnimeTmdbId,
  resolveAnimeTmdbId,
  type GetLibraryOptions,
  type SimklHistoryIds,
  type SimklHistoryMovieInput,
  type SimklHistoryPayload,
  type SimklHistoryShowInput,
} from "./library";

export {
  buildScrobbleBody,
  scrobble,
  scrobblePause,
  scrobbleStart,
  scrobbleStop,
  SIMKL_WATCHED_PROGRESS,
  type SimklPlaybackAction,
  type SimklPlaybackTarget,
} from "./playback";

export {
  getGenre,
  getGenreIndex,
  getTrending,
  releaseDateIso,
  trendingItemToMedia,
  trendingToMediaList,
  SIMKL_TRENDING_RANGES,
  SIMKL_TRENDING_TYPES,
  type SimklTrendingRange,
  type SimklTrendingSize,
  type SimklTrendingType,
} from "./trending";

export type {
  SimklActivities,
  SimklActivityBucket,
  SimklEpisodeRef,
  SimklGenreEntry,
  SimklLibraryItem,
  SimklLibraryKind,
  SimklLibraryStatus,
  SimklLibraryType,
  SimklListItem,
  SimklMediaObject,
  SimklSeasonRef,
  SimklTokenResponse,
  SimklTrendingItem,
  SimklWatchHistoryResponse,
} from "./types";

export { SIMKL_LIBRARY_STATUSES, SIMKL_LIBRARY_TYPES } from "./types";

import { exchangeCodeForToken, startAuthorization } from "./auth";
import { addToHistory, getWatchHistoryByType } from "./library";

/** Thin facade kept for the pages that were written against the old service. */
export const SimklService = {
  startAuthorization,
  exchangeCodeForToken,
  addToHistory,
  getFullWatchHistory: getWatchHistoryByType,
};
