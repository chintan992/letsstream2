/**
 * One-off cleanup for duplicate watch-history rows.
 *
 * The old SIMKL importer wrote `media_id` as a string (SIMKL returns external
 * ids as quoted strings) while the rest of the app writes numbers. `"1771"` and
 * `1771` never compared equal, so a title could end up with two Firestore
 * documents. `isSameMedia` in `watch-history-utils.ts` has the same blind spot,
 * so both rows render as separate cards.
 *
 * Safety rules for this module:
 *  - only rows with the *same* `media_type` and the *same* normalised
 *    `media_id` are ever grouped together
 *  - the group is merged into one canonical document first, then the extras are
 *    deleted, so no field is lost
 *  - rows whose id cannot be normalised are left completely untouched
 *  - at least one document per title always survives
 *  - a lone row whose `media_id` is a string is renumbered in place (no delete),
 *    otherwise `isSameMedia`'s `===` check would create the duplicate again
 */

import { db } from "@/lib/firebase";
import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { toRecordId } from "@/lib/simkl/ids";
import type { WatchHistoryItem } from "@/contexts/types/watch-history";

/** Firestore hard-caps a batch at 500 writes; leave headroom. */
const MAX_BATCH_OPS = 400;
const FLAG_PREFIX = "watch-history-dedupe:v1:";

export interface DuplicateGroup {
  /** `${media_type}_${numericMediaId}` */
  key: string;
  canonical: WatchHistoryItem;
  duplicates: WatchHistoryItem[];
  /** Only the fields that should be written; the batch merges them. */
  merged: Partial<WatchHistoryItem> & Pick<WatchHistoryItem, "media_id">;
}

export interface DedupeResult {
  groups: number;
  merged: number;
  deleted: number;
}

function timestamp(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function recency(item: WatchHistoryItem): number {
  return timestamp(item.last_watched_at ?? item.created_at);
}

interface ProgressLike {
  watch_position?: number;
  duration?: number;
}

function fraction(item: ProgressLike): number {
  const position = Number(item.watch_position) || 0;
  const duration = Number(item.duration) || 0;
  return duration > 0 ? position / duration : 0;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

/**
 * Picks the row to keep. Most recent activity wins; a numeric `media_id` breaks
 * ties because that is the shape the rest of the app expects.
 */
function pickCanonical(group: WatchHistoryItem[]): WatchHistoryItem {
  return [...group].sort((a, b) => {
    const byRecency = recency(b) - recency(a);
    if (byRecency !== 0) return byRecency;

    const aNumeric = typeof a.media_id === "number" ? 1 : 0;
    const bNumeric = typeof b.media_id === "number" ? 1 : 0;
    if (aNumeric !== bNumeric) return bNumeric - aNumeric;

    return (
      (b.episodes_watched?.length ?? 0) - (a.episodes_watched?.length ?? 0)
    );
  })[0];
}

function unionEpisodes(
  group: WatchHistoryItem[]
): NonNullable<WatchHistoryItem["episodes_watched"]> {
  const byEpisode = new Map<
    string,
    NonNullable<WatchHistoryItem["episodes_watched"]>[number]
  >();

  for (const item of group) {
    for (const episode of item.episodes_watched ?? []) {
      if (!Number.isInteger(episode.season)) continue;
      if (!Number.isInteger(episode.episode)) continue;

      const key = `${episode.season}:${episode.episode}`;
      const existing = byEpisode.get(key);
      if (
        !existing ||
        timestamp(episode.watched_at) > timestamp(existing.watched_at) ||
        (timestamp(episode.watched_at) === timestamp(existing.watched_at) &&
          fraction(episode) > fraction(existing))
      ) {
        byEpisode.set(key, episode);
      }
    }
  }

  return Array.from(byEpisode.values()).sort(
    (a, b) => a.season - b.season || a.episode - b.episode
  );
}

function mergeGroup(key: string, group: WatchHistoryItem[]): DuplicateGroup {
  const canonical = pickCanonical(group);

  // Single row: renumber it in place and touch nothing else.
  if (group.length === 1) {
    return {
      key,
      canonical,
      duplicates: [],
      merged: {
        media_id: toRecordId(canonical.media_id) ?? canonical.media_id,
      },
    };
  }

  const latest = [...group].sort((a, b) => recency(b) - recency(a))[0];
  const earliestCreated = group
    .map(item => timestamp(item.created_at))
    .filter(value => value > 0)
    .sort((a, b) => a - b)[0];

  const merged: WatchHistoryItem = {
    ...canonical,
    media_id: toRecordId(canonical.media_id) ?? canonical.media_id,
    media_type: canonical.media_type,
    title:
      nonEmptyString(canonical.title) ??
      nonEmptyString(latest.title) ??
      "Unknown",
    poster_path:
      nonEmptyString(canonical.poster_path) ??
      nonEmptyString(latest.poster_path) ??
      "",
    backdrop_path:
      nonEmptyString(canonical.backdrop_path) ??
      nonEmptyString(latest.backdrop_path) ??
      "",
    created_at: earliestCreated
      ? new Date(earliestCreated).toISOString()
      : canonical.created_at,
    last_watched_at:
      latest.last_watched_at ?? latest.created_at ?? canonical.last_watched_at,
  };

  const overview =
    nonEmptyString(canonical.overview) ??
    group.map(item => nonEmptyString(item.overview)).find(Boolean);
  if (overview) merged.overview = overview;

  const customPoster =
    nonEmptyString(canonical.custom_poster_url) ??
    group.map(item => nonEmptyString(item.custom_poster_url)).find(Boolean);
  if (customPoster) merged.custom_poster_url = customPoster;

  const preferredSource =
    nonEmptyString(canonical.preferred_source) ??
    group.map(item => nonEmptyString(item.preferred_source)).find(Boolean);
  if (preferredSource) merged.preferred_source = preferredSource;

  const rating = Math.max(...group.map(item => Number(item.rating) || 0), 0);
  if (rating > 0) merged.rating = rating;

  if (canonical.media_type === "tv") {
    if (typeof latest.season === "number") merged.season = latest.season;
    if (typeof latest.episode === "number") merged.episode = latest.episode;

    const latestDuration = Number(latest.duration) || 0;
    merged.watch_position = Number(latest.watch_position) || 0;
    merged.duration =
      latestDuration > 0
        ? latestDuration
        : Math.max(...group.map(item => Number(item.duration) || 0), 0);

    const episodes = unionEpisodes(group);
    if (episodes.length > 0) merged.episodes_watched = episodes;
    else delete merged.episodes_watched;
  } else {
    // Movies: keep the furthest playback and the longest known runtime.
    const best = [...group].sort((a, b) => fraction(b) - fraction(a))[0];
    merged.watch_position = Number(best.watch_position) || 0;
    merged.duration = Math.max(
      ...group.map(item => Number(item.duration) || 0),
      Number(best.duration) || 0,
      0
    );
  }

  return {
    key,
    canonical,
    duplicates: group.filter(item => item.id !== canonical.id),
    merged,
  };
}

/**
 * Pure planner: given every watch-history row of one user, returns the groups
 * that hold more than one document for the same title, plus single rows whose
 * `media_id` still needs to be renumbered.
 */
export function planWatchHistoryDedupe(
  items: WatchHistoryItem[]
): DuplicateGroup[] {
  const groups = new Map<string, WatchHistoryItem[]>();

  for (const item of items) {
    const mediaId = toRecordId(item.media_id);
    if (!mediaId) continue;
    if (item.media_type !== "movie" && item.media_type !== "tv") continue;

    const key = `${item.media_type}_${mediaId}`;
    const bucket = groups.get(key);
    if (bucket) bucket.push(item);
    else groups.set(key, [item]);
  }

  return Array.from(groups.entries())
    .filter(
      ([, group]) => group.length > 1 || typeof group[0].media_id !== "number"
    )
    .map(([key, group]) => mergeGroup(key, group));
}

/**
 * Merges and deletes duplicate rows for one user.
 *
 * Runs entirely with the user's own credentials; `firestore.rules` allows an
 * owner to update and delete their `watchHistory` documents.
 */
export async function dedupeWatchHistory(
  userId: string
): Promise<DedupeResult> {
  const snapshot = await getDocs(
    query(collection(db, "watchHistory"), where("user_id", "==", userId))
  );

  const items = snapshot.docs.map(
    entry => ({ id: entry.id, ...entry.data() }) as WatchHistoryItem
  );

  const plan = planWatchHistoryDedupe(items);
  if (plan.length === 0) {
    return { groups: 0, merged: 0, deleted: 0 };
  }

  let batch = writeBatch(db);
  let pending = 0;
  let merged = 0;
  let deleted = 0;

  const flush = async () => {
    if (pending === 0) return;
    await batch.commit();
    batch = writeBatch(db);
    pending = 0;
  };

  for (const group of plan) {
    // Keep a group's writes inside one commit so the merge always lands with
    // its deletions; only split when the group alone cannot fit a batch.
    const groupOps = 1 + group.duplicates.length;
    if (pending > 0 && pending + groupOps > MAX_BATCH_OPS) {
      await flush();
    }

    // Write the merged document before queueing deletions so a failed batch
    // never leaves the user with fewer rows and stale data.
    batch.set(doc(db, "watchHistory", group.canonical.id), group.merged, {
      merge: true,
    });
    pending += 1;
    merged += 1;

    for (const duplicate of group.duplicates) {
      batch.delete(doc(db, "watchHistory", duplicate.id));
      pending += 1;
      deleted += 1;
    }

    if (pending >= MAX_BATCH_OPS) {
      await flush();
    }
  }

  await flush();

  return { groups: plan.length, merged, deleted };
}

const ranThisSession = new Set<string>();

export function shouldRunHistoryDedupe(userId: string): boolean {
  if (ranThisSession.has(userId)) return false;
  try {
    return localStorage.getItem(`${FLAG_PREFIX}${userId}`) !== "done";
  } catch {
    return true;
  }
}

export function markHistoryDedupeComplete(userId: string): void {
  ranThisSession.add(userId);
  try {
    localStorage.setItem(`${FLAG_PREFIX}${userId}`, "done");
  } catch {
    // The in-memory guard still stops a re-run within this session.
  }
}
