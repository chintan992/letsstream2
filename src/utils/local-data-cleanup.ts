/**
 * Device-local data that belongs to the signed-in user.
 *
 * Signing out only clears the Firebase session. Everything else this app keyed
 * by device rather than by user stayed behind: the mirrored watch history,
 * a legacy Simkl token blob, the search history and queued analytics events
 * (which can carry event parameters). On a shared or second-hand device that is
 * readable by the next person, so logout now purges it.
 *
 * Everything here is a *cache or mirror* of cloud data except the search
 * history; nothing in this list is the only copy of anything the user would
 * expect back after signing in again.
 */

/** Keys removed on sign-out. Keep in sync with the writers of each key. */
export const USER_SCOPED_LOCAL_KEYS = [
  // watch-history-context mirrors the signed-in user's history here.
  "fdf_watch_history",
  // Pre-Firestore Simkl preference blob; only ever read as a fallback.
  "simkl_prefs",
  // Search.tsx: device-level browsing history.
  "searchHistory",
] as const;

type RemovableStorage = Pick<Storage, "removeItem">;

export function clearUserScopedLocalData(
  storage: RemovableStorage | null = typeof window === "undefined"
    ? null
    : window.localStorage
): string[] {
  if (!storage) return [];
  const removed: string[] = [];
  for (const key of USER_SCOPED_LOCAL_KEYS) {
    try {
      storage.removeItem(key);
      removed.push(key);
    } catch {
      // A storage failure must not block sign-out.
    }
  }
  return removed;
}
