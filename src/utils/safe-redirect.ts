/**
 * Post-login redirect sanitisation.
 *
 * `ProtectedRoute` remembers where the user was heading and `Login` replays it
 * after a successful sign-in. That value arrives through router state, so it
 * must never be able to point off-origin.
 *
 * The original check was the regex `/^\/(?!\/|\\)/`, which rejects `//evil.com`
 * and `/\evil.com` but not C0 control characters. WHATWG URL parsing strips
 * tabs/newlines, so `"/\t/evil.com"` passed the regex and resolved to
 * `https://evil.com/`. `location.pathname` is percent-encoded, which is why this
 * was not exploitable in practice — but a regex is the wrong tool for the job.
 * Resolve the candidate and compare origins instead.
 */
const FALLBACK_PATH = "/";

export function sanitizeRedirectPath(
  requested: unknown,
  origin: string
): string {
  if (typeof requested !== "string" || requested.length === 0) {
    return FALLBACK_PATH;
  }

  // Reject anything that is not a same-origin absolute path before parsing:
  // `javascript:`, `data:`, protocol-relative URLs and bare hosts all fail here.
  if (!requested.startsWith("/")) {
    return FALLBACK_PATH;
  }

  try {
    const resolved = new URL(requested, origin);
    if (resolved.origin !== origin) return FALLBACK_PATH;

    const path = `${resolved.pathname}${resolved.search}${resolved.hash}`;
    // `new URL("/", origin).pathname` is "/", so an empty result is impossible,
    // but keep the guard in case of future parsing changes.
    return path.startsWith("/") ? path : FALLBACK_PATH;
  } catch {
    return FALLBACK_PATH;
  }
}
