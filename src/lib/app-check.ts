import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import type { FirebaseApp } from "firebase/app";

/**
 * Firebase App Check wiring.
 *
 * The Firebase web API key is public by design, so without App Check nothing
 * distinguishes this app's own bundle from `curl`: accounts can be created
 * straight against the Identity Toolkit REST API (which bypasses every
 * client-side control, including the email-verification gate) and Firestore
 * reads/writes can be scripted at will.
 *
 * Opt-in, not mandatory: `initializeAppCheck` with a placeholder key would break
 * every request, so this only runs when a real reCAPTCHA v3 site key is present.
 * Enforcement is switched on in the Firebase console (`App Check → Firestore →
 * Enforce`), which is deliberately left as an owner action — turning it on
 * before the web app is registered would take the site down.
 */
const SITE_KEY: string =
  (import.meta.env.VITE_RECAPTCHA_SITE_KEY as string | undefined)?.trim() ?? "";

/** Apps that already have an App Check provider attached. */
const initialisedApps = new Set<string>();

export function isAppCheckConfigured(): boolean {
  return SITE_KEY.length > 0;
}

export function applyAppCheck(app: FirebaseApp): void {
  if (!SITE_KEY || initialisedApps.has(app.name)) return;

  try {
    if (import.meta.env.DEV) {
      // Prints a debug token in the browser console; register it under
      // App Check → Apps → Manage debug tokens, otherwise local dev is refused
      // once enforcement is on.
      (
        globalThis as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }
      ).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }

    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
    initialisedApps.add(app.name);
  } catch (error) {
    // A failed App Check must degrade to the previous behaviour rather than
    // leaving the app unable to talk to Firebase at all.
    console.warn("Firebase App Check could not be initialised:", error);
  }
}
