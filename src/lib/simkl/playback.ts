import { SimklApiError, simklFetch } from "./client";
import type { SimklHistoryIds } from "./library";

/**
 * Playback reporting (`/scrobble/start|pause|stop`).
 *
 * These replace the old `/checkin` usage. Check-in is fire-and-forget: SIMKL
 * extrapolates progress from the runtime and marks the item watched even if
 * playback stopped after a minute. `stop` at >= 80 % is what should mark
 * something watched.
 * https://api.simkl.org/api-reference/scrobble.md
 */

export type SimklPlaybackAction = "start" | "pause" | "stop";

export interface SimklPlaybackTarget {
  mediaType: "movie" | "tv" | "anime";
  title?: string;
  year?: number;
  ids: SimklHistoryIds;
  season?: number;
  episode?: number;
}

export const SIMKL_WATCHED_PROGRESS = 80;

function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  const clamped = Math.min(100, Math.max(0, progress));
  return Math.round(clamped * 100) / 100;
}

function hasPlayableId(ids: SimklHistoryIds): boolean {
  return Boolean(ids.tmdb || ids.simkl || ids.imdb || ids.tvdb);
}

export function buildScrobbleBody(
  target: SimklPlaybackTarget,
  progress: number
): Record<string, unknown> | null {
  if (!hasPlayableId(target.ids)) return null;

  const media: Record<string, unknown> = { ids: target.ids };
  if (target.title) media.title = target.title;
  if (typeof target.year === "number") media.year = target.year;

  const body: Record<string, unknown> = { progress: clampProgress(progress) };

  if (target.mediaType === "movie") {
    body.movie = media;
    return body;
  }

  const hasEpisode =
    typeof target.season === "number" && typeof target.episode === "number";
  // TV and anime need an episode; scrobbling a whole show is not supported.
  if (!hasEpisode) return null;

  body[target.mediaType === "anime" ? "anime" : "show"] = media;
  body.episode = { season: target.season, number: target.episode };
  return body;
}

function isIgnorable(error: unknown): boolean {
  if (!(error instanceof SimklApiError)) return false;
  // 409: already finalised within the last hour — the watch is recorded.
  if (error.status === 409) return true;
  // 400 RATE_LIMIT: a second in-flight call hit the 20s per-user lock.
  if (error.status === 400 && error.code === "RATE_LIMIT") return true;
  return false;
}

/**
 * Reports a playback event. Returns `false` when the target is incomplete
 * (for example a TV row with no episode numbers), which is not an error.
 */
export async function scrobble(
  action: SimklPlaybackAction,
  token: string,
  target: SimklPlaybackTarget,
  progress: number
): Promise<boolean> {
  const body = buildScrobbleBody(target, progress);
  if (!body) return false;

  try {
    await simklFetch(`/scrobble/${action}`, {
      method: "POST",
      token,
      body,
    });
    return true;
  } catch (error) {
    if (isIgnorable(error)) return true;
    throw error;
  }
}

export function scrobbleStart(
  token: string,
  target: SimklPlaybackTarget,
  progress: number
): Promise<boolean> {
  return scrobble("start", token, target, progress);
}

export function scrobblePause(
  token: string,
  target: SimklPlaybackTarget,
  progress: number
): Promise<boolean> {
  return scrobble("pause", token, target, progress);
}

export function scrobbleStop(
  token: string,
  target: SimklPlaybackTarget,
  progress: number
): Promise<boolean> {
  return scrobble("stop", token, target, progress);
}
