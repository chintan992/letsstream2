/**
 * Session idle policy.
 *
 * `browserLocalPersistence` keeps a Firebase session until it is explicitly
 * ended, and refresh tokens do not expire, so a browser left signed in on a
 * shared or borrowed device stayed signed in forever. This module bounds that:
 * inactivity longer than the configured window ends the session.
 *
 * Deliberately an *idle* bound rather than an absolute one — an absolute cap
 * would log active users out mid-episode, which is the kind of security control
 * people route around (sticky notes, shared passwords).
 *
 * Configuration: `VITE_SESSION_IDLE_TIMEOUT_DAYS` (default 30, `0` disables).
 * The value is inert for guest browsing; it only applies once a user is signed in.
 */
export const SESSION_ACTIVITY_KEY = "auth_last_activity";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const DEFAULT_SESSION_IDLE_DAYS = 30;

/** Activity writes are throttled so a scrolling user does not hammer storage. */
export const ACTIVITY_WRITE_INTERVAL_MS = 60 * 1000;

/** How often an open tab re-checks for expiry. */
export const SESSION_CHECK_INTERVAL_MS = 60 * 1000;

/**
 * Parses the configured idle window.
 * Returns 0 (disabled) for 0/negative/non-numeric input rather than throwing:
 * a bad env var must not lock users out of a working app.
 */
export function parseIdleTimeoutDays(raw: unknown): number {
  if (typeof raw !== "string" && typeof raw !== "number") {
    return DEFAULT_SESSION_IDLE_DAYS;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return DEFAULT_SESSION_IDLE_DAYS;
  if (parsed <= 0) return 0;
  return parsed;
}

export function idleTimeoutMs(days: number): number {
  return Math.round(days * MS_PER_DAY);
}

/**
 * True only when there is a recorded activity time, the policy is enabled and
 * the window has elapsed. A missing marker (first run after this ships) is not
 * treated as expiry — the caller records one instead.
 */
export function isSessionExpired(
  lastActivity: number | null,
  now: number,
  timeoutMs: number
): boolean {
  if (timeoutMs <= 0) return false;
  if (lastActivity === null || !Number.isFinite(lastActivity)) return false;
  return now - lastActivity > timeoutMs;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readLastActivity(storage: StorageLike): number | null {
  try {
    const raw = storage.getItem(SESSION_ACTIVITY_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function writeLastActivity(now: number, storage: StorageLike): void {
  try {
    storage.setItem(SESSION_ACTIVITY_KEY, String(now));
  } catch {
    // Storage can be unavailable (private mode, quota). The session then keeps
    // the lifetime it had before this feature, which is the pre-existing
    // behaviour — not a reason to break sign-in.
  }
}

export function clearLastActivity(storage: StorageLike): void {
  try {
    storage.removeItem(SESSION_ACTIVITY_KEY);
  } catch {
    // See writeLastActivity.
  }
}
