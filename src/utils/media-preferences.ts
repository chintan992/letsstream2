import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../lib/firebase";

export interface MediaStats {
  total: number;
  favorited: number;
  watched: number;
  completed: number;
  avgWatchTime: number;
}

export interface MediaPreferenceStats {
  movies: MediaStats;
  tv: MediaStats;
}

export type ContentPreference = "movie" | "tv" | "balanced";

export type PreferenceTimePeriod = "all" | "week" | "month" | "year";

export interface MediaPreferencesResponse {
  stats: MediaPreferenceStats;
  preference: ContentPreference;
  moviePercentage: number;
  tvPercentage: number;
  favoriteStats: {
    movies: number;
    tv: number;
  };
  completionStats: {
    movies: {
      total: number;
      completed: number;
      rate: number;
    };
    tv: {
      total: number;
      completed: number;
      rate: number;
    };
  };
}

const PERIOD_DAYS: Record<Exclude<PreferenceTimePeriod, "all">, number> = {
  week: 7,
  month: 30,
  year: 365,
};

/** Epoch-ms cutoff for a period, or `null` when it covers everything. */
export function periodCutoff(period: PreferenceTimePeriod): number | null {
  if (period === "all") return null;
  return Date.now() - PERIOD_DAYS[period] * 86_400_000;
}

/**
 * Entries without a parseable `created_at` are kept: dropping them would make
 * the "week" view silently ignore records the other views count.
 */
export function isWithinPeriod(
  createdAt: unknown,
  cutoff: number | null
): boolean {
  if (cutoff === null) return true;
  if (typeof createdAt !== "string") return true;
  const time = Date.parse(createdAt);
  return Number.isNaN(time) || time >= cutoff;
}

export async function analyzeUserPreferences(
  userId: string,
  period: PreferenceTimePeriod = "all"
): Promise<MediaPreferenceStats> {
  const stats: MediaPreferenceStats = {
    movies: {
      total: 0,
      favorited: 0,
      watched: 0,
      completed: 0,
      avgWatchTime: 0,
    },
    tv: {
      total: 0,
      favorited: 0,
      watched: 0,
      completed: 0,
      avgWatchTime: 0,
    },
  };

  // The hook refetches when the time-range selector changes, so the period
  // has to actually filter: previously it was accepted and ignored.
  const cutoff = periodCutoff(period);

  try {
    // Get favorites
    const favoritesRef = collection(db, "favorites");
    const favoritesQuery = query(favoritesRef, where("user_id", "==", userId));
    const favoritesSnapshot = await getDocs(favoritesQuery);

    favoritesSnapshot.forEach(doc => {
      const item = doc.data();
      if (!isWithinPeriod(item.created_at, cutoff)) return;
      if (item.media_type === "movie") {
        stats.movies.favorited++;
      } else if (item.media_type === "tv") {
        stats.tv.favorited++;
      }
    });

    // Get watch history
    const historyRef = collection(db, "watchHistory");
    const historyQuery = query(historyRef, where("user_id", "==", userId));
    const historySnapshot = await getDocs(historyQuery);

    let movieWatchTime = 0;
    let tvWatchTime = 0;
    let movieCount = 0;
    let tvCount = 0;

    historySnapshot.forEach(doc => {
      const item = doc.data();
      if (!isWithinPeriod(item.created_at, cutoff)) return;
      if (item.media_type === "movie") {
        stats.movies.watched++;
        if (item.watch_position / item.duration >= 0.9) {
          stats.movies.completed++;
        }
        movieWatchTime += item.watch_position;
        movieCount++;
      } else if (item.media_type === "tv") {
        stats.tv.watched++;
        if (item.watch_position / item.duration >= 0.9) {
          stats.tv.completed++;
        }
        tvWatchTime += item.watch_position;
        tvCount++;
      }
    });

    // Calculate averages
    stats.movies.avgWatchTime =
      movieCount > 0 ? movieWatchTime / movieCount : 0;
    stats.tv.avgWatchTime = tvCount > 0 ? tvWatchTime / tvCount : 0;

    // Get total counts
    stats.movies.total = movieCount;
    stats.tv.total = tvCount;

    return stats;
  } catch (error) {
    console.error("Error analyzing user preferences:", error);
    throw error;
  }
}

export function calculatePreferenceScore(
  stats: MediaPreferenceStats
): ContentPreference {
  // With no data both scores would be 0/0 = NaN, and the comparison below
  // would quietly report "tv" for a brand-new account.
  if (stats.movies.total <= 0 && stats.tv.total <= 0) return "balanced";

  // Calculate preference scores
  const movieScore =
    stats.movies.total > 0
      ? (stats.movies.favorited * 2 + // Favorites are weighted more heavily
          stats.movies.completed * 1.5 + // Completed views are also important
          stats.movies.watched * 1) / // Regular views have base weight
        stats.movies.total
      : 0;

  const tvScore =
    stats.tv.total > 0
      ? (stats.tv.favorited * 2 +
          stats.tv.completed * 1.5 +
          stats.tv.watched * 1) /
        stats.tv.total
      : 0;

  // Compare scores with a threshold for "balanced"
  const threshold = 0.2; // 20% difference threshold
  const scoreDiff = Math.abs(movieScore - tvScore);

  if (scoreDiff < threshold) {
    return "balanced";
  }
  return movieScore > tvScore ? "movie" : "tv";
}

export function calculateMediaStats(
  stats: MediaPreferenceStats
): MediaPreferencesResponse {
  const total = stats.movies.total + stats.tv.total;
  const moviePercentage = total > 0 ? (stats.movies.total / total) * 100 : 0;
  const tvPercentage = total > 0 ? (stats.tv.total / total) * 100 : 0;

  return {
    stats,
    preference: calculatePreferenceScore(stats),
    moviePercentage,
    tvPercentage,
    favoriteStats: {
      movies: stats.movies.favorited,
      tv: stats.tv.favorited,
    },
    completionStats: {
      movies: {
        total: stats.movies.watched,
        completed: stats.movies.completed,
        rate:
          stats.movies.watched > 0
            ? (stats.movies.completed / stats.movies.watched) * 100
            : 0,
      },
      tv: {
        total: stats.tv.watched,
        completed: stats.tv.completed,
        rate:
          stats.tv.watched > 0
            ? (stats.tv.completed / stats.tv.watched) * 100
            : 0,
      },
    },
  };
}
