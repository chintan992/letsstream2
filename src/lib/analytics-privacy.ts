/**
 * Analytics payload sanitisation.
 *
 * `Login`/`Signup` used to send the user's email address as a parameter of the
 * `user_login` / `user_signup` events. GA4's terms forbid personally
 * identifiable information in event parameters, and the offline queue serialised
 * the same payload into `localStorage`, where it outlived the session.
 *
 * The guard lives here — at the single point every event passes through — rather
 * than at the call sites, so a future `trackEvent({ email })` cannot re-introduce
 * the leak.
 */
type Params = Record<string, unknown> | undefined;

const SENSITIVE_FRAGMENTS = [
  "email",
  "password",
  "passwd",
  "token",
  "secret",
  "authorization",
  "apikey",
  "phonenumber",
  "phone",
  "address",
];

// Deliberately broad: it only has to be good enough to catch a value that is
// obviously an address, not to validate one.
const EMAIL_VALUE_PATTERN = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/;

function isSensitiveKey(key: string): boolean {
  const normalised = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  return SENSITIVE_FRAGMENTS.some(fragment => normalised.includes(fragment));
}

function hasSensitiveValue(value: unknown): boolean {
  return typeof value === "string" && EMAIL_VALUE_PATTERN.test(value);
}

/** Returns a copy with every PII-bearing key/value removed. */
export function sanitizeAnalyticsParams<T extends Params>(params: T): T {
  if (!params) return params;

  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) {
    if (isSensitiveKey(key)) continue;
    if (hasSensitiveValue(value)) continue;
    clean[key] = value;
  }
  return clean as T;
}

/** True when a stored/queued payload predates sanitisation and must be dropped. */
export function hasSensitiveAnalyticsData(event: {
  params?: unknown;
}): boolean {
  const params = event?.params;
  if (!params || typeof params !== "object") return false;
  return Object.entries(params as Record<string, unknown>).some(
    ([key, value]) => isSensitiveKey(key) || hasSensitiveValue(value)
  );
}
