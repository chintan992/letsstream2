import React, { useCallback, useEffect, useState } from "react";
import {
  User,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  sendPasswordResetEmail,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { auth } from "@/lib/firebase";
import {
  createUnverifiedAccount,
  sendVerificationEmailFor,
} from "@/lib/firebase-auth-aux";
import { useToast } from "@/hooks/use-toast";
import {
  AuthContext,
  type AuthContextType,
  type GoogleSignInOutcome,
} from "@/contexts/auth";
import {
  AuthFlowError,
  EmailNotVerifiedError,
  VerificationEmailFailedError,
  formatAuthError,
} from "@/utils/auth-errors";
import { normalizeEmail } from "@/utils/auth-input";
import {
  ACTIVITY_WRITE_INTERVAL_MS,
  SESSION_CHECK_INTERVAL_MS,
  clearLastActivity,
  idleTimeoutMs,
  isSessionExpired,
  parseIdleTimeoutDays,
  readLastActivity,
  writeLastActivity,
} from "@/utils/auth-session";
import { clearUserScopedLocalData } from "@/utils/local-data-cleanup";
import { retryWithBackoff } from "@/utils/firebase-retry";
import { offlineQueue } from "@/lib/analytics-offline";

/**
 * How long the app waits for Firebase to report an auth state before rendering
 * without one. A missing/corrupt IndexedDB (private mode, storage pressure) or a
 * blocked listener used to leave the whole app blank forever.
 */
const AUTH_LOADING_TIMEOUT_MS = 10_000;

const IDLE_TIMEOUT_MS = idleTimeoutMs(
  parseIdleTimeoutDays(import.meta.env.VITE_SESSION_IDLE_TIMEOUT_DAYS)
);

/** Device-local copies of user data are worthless once the session is gone. */
function purgeDeviceData() {
  if (typeof window === "undefined") return;
  clearLastActivity(window.localStorage);
  clearUserScopedLocalData(window.localStorage);
  offlineQueue.clear();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  /** Toast a mapped auth error exactly once. */
  const showAuthError = useCallback(
    (code: string) => {
      const errorConfig = formatAuthError(code);
      toast({
        title: errorConfig.title,
        description: errorConfig.suggestion
          ? `${errorConfig.description} ${errorConfig.suggestion}`
          : errorConfig.description,
        variant: "destructive",
      });
    },
    [toast]
  );

  /**
   * Reports an error and returns it so the caller can `throw reportAuthError(…)`.
   *
   * `AuthFlowError` instances have already been surfaced with their own, more
   * specific message (the old code toasted "Email Not Verified" and then let the
   * error fall through to a generic "Login Failed – an unexpected error
   * occurred", which read like a bug to the user).
   */
  const reportAuthError = useCallback(
    (
      error: unknown,
      fallback: { title: string; description: string }
    ): unknown => {
      if (error instanceof AuthFlowError) return error;

      if (error instanceof FirebaseError) {
        showAuthError(error.code);
        return error;
      }

      toast({
        title: fallback.title,
        description: fallback.description,
        variant: "destructive",
      });
      return error;
    },
    [showAuthError, toast]
  );

  useEffect(() => {
    let cancelled = false;

    // Handle redirect result for mobile browsers that blocked the popup.
    void getRedirectResult(auth)
      .then(result => {
        if (cancelled || !result?.user) return;
        if (typeof window !== "undefined") {
          writeLastActivity(Date.now(), window.localStorage);
        }
        toast({
          title: "Welcome!",
          description: "You have successfully signed in with Google.",
        });
      })
      .catch(error => {
        if (cancelled) return;
        if (error instanceof FirebaseError) showAuthError(error.code);
      });

    const unsubscribe = onAuthStateChanged(auth, currentUser => {
      // The email-verification gate used to live only inside `signIn()`, so any
      // other way of obtaining a session skipped it: a persisted session, a
      // redirect result, a failed `signOut` during sign-up, or the public Auth
      // REST API (which mints a token for an unverified account). Enforce it
      // wherever a session can appear. Firestore rules assert the same claim
      // server-side (see firestore.rules).
      if (currentUser && !currentUser.emailVerified) {
        void signOut(auth).catch(() => undefined);
        purgeDeviceData();
        setUser(null);
        setLoading(false);
        return;
      }

      setUser(currentUser);
      setLoading(false);
    });

    // Never leave the app rendered-empty because auth state did not resolve.
    const loadingGuard = window.setTimeout(() => {
      setLoading(current => {
        if (current) {
          console.warn(
            "Firebase auth state did not resolve within " +
              `${AUTH_LOADING_TIMEOUT_MS}ms; rendering without a session.`
          );
        }
        return false;
      });
    }, AUTH_LOADING_TIMEOUT_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(loadingGuard);
      unsubscribe();
    };
  }, [toast, showAuthError]);

  /**
   * Idle session bound. Keyed on the uid (not the `user` object) so an hourly
   * token refresh does not look like user activity and silently extend the
   * window forever.
   */
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!uid || typeof window === "undefined" || IDLE_TIMEOUT_MS <= 0) return;

    // A brand-new session starts with a full window; an existing one keeps the
    // timestamp it already has.
    if (readLastActivity(window.localStorage) === null) {
      writeLastActivity(Date.now(), window.localStorage);
    }

    let lastWrite = Date.now();
    const touch = () => {
      const now = Date.now();
      if (now - lastWrite < ACTIVITY_WRITE_INTERVAL_MS) return;
      lastWrite = now;
      writeLastActivity(now, window.localStorage);
    };

    const expireIfIdle = () => {
      const lastActivity = readLastActivity(window.localStorage);
      if (!isSessionExpired(lastActivity, Date.now(), IDLE_TIMEOUT_MS)) return;

      purgeDeviceData();
      void signOut(auth).catch(() => undefined);
      setUser(null);
      toast({
        title: "Signed out",
        description:
          "This session was idle for too long, so you have been signed out. Sign in again to continue.",
        variant: "destructive",
      });
    };

    // Check immediately (a tab restored after weeks must not show cached user
    // data) and then periodically while the tab stays open.
    expireIfIdle();
    const interval = window.setInterval(
      expireIfIdle,
      SESSION_CHECK_INTERVAL_MS
    );

    window.addEventListener("pointerdown", touch, { passive: true });
    window.addEventListener("keydown", touch);
    window.addEventListener("visibilitychange", touch);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      window.removeEventListener("visibilitychange", touch);
    };
  }, [uid, toast]);

  const signIn = async (rawEmail: string, password: string) => {
    const email = normalizeEmail(rawEmail);

    try {
      const userCredential = await retryWithBackoff(async () => {
        return await signInWithEmailAndPassword(auth, email, password);
      });

      if (!userCredential.user.emailVerified) {
        // End the credential-check session before reporting: an unverified
        // account must not hold a session even briefly.
        await signOut(auth).catch(() => undefined);
        purgeDeviceData();
        const notVerified = new EmailNotVerifiedError(email);
        toast({
          title: "Email Not Verified",
          description:
            "Please verify your email before signing in. Check your inbox, or send a new verification link below.",
          variant: "destructive",
        });
        throw notVerified;
      }

      // onAuthStateChanged lands on a later tick, and callers navigate as soon as
      // this resolves. Publishing the user here keeps a protected route from
      // seeing "no user" and bouncing straight back to /login.
      setUser(userCredential.user);
      if (typeof window !== "undefined") {
        writeLastActivity(Date.now(), window.localStorage);
      }

      toast({
        title: "Welcome back!",
        description: "You have successfully signed in.",
      });
    } catch (error) {
      throw reportAuthError(error, {
        title: "Login Failed",
        description: "An unexpected error occurred. Please try again.",
      });
    }
  };

  const signUp = async (rawEmail: string, password: string) => {
    const email = normalizeEmail(rawEmail);

    try {
      // Created on a secondary Firebase app: the main session never sees an
      // unverified user, so no provider runs for an account that is about to be
      // told to go and verify.
      await createUnverifiedAccount(email, password);

      toast({
        title: "Account Created",
        description:
          "Please check your email to verify your account before signing in.",
      });
    } catch (error) {
      if (error instanceof VerificationEmailFailedError) {
        toast({
          title: "Account Created – Verification Failed",
          description:
            'Your account was created but we couldn\'t send the verification email. Try signing in, then use "Resend verification email".',
          variant: "destructive",
        });
        throw error;
      }

      throw reportAuthError(error, {
        title: "Sign Up Failed",
        description: "An unexpected error occurred. Please try again.",
      });
    }
  };

  // Note: To fully resolve COOP/COEP issues with popup authentication,
  // ensure your server sets these headers:
  // Cross-Origin-Opener-Policy: same-origin
  // Cross-Origin-Embedder-Policy: require-corp
  // This is required for secure popup window handling in modern browsers.

  const signInWithGoogle = async (): Promise<GoogleSignInOutcome> => {
    const provider = new GoogleAuthProvider();
    try {
      const credential = await retryWithBackoff(async () => {
        return await signInWithPopup(auth, provider);
      });
      if (credential?.user) {
        setUser(credential.user);
      }
      if (typeof window !== "undefined") {
        writeLastActivity(Date.now(), window.localStorage);
      }
      toast({
        title: "Welcome!",
        description: "You have successfully signed in with Google.",
      });
      return "signed-in";
    } catch (error) {
      if (error instanceof FirebaseError) {
        // Silently ignore cancelled popup (user opened multiple)
        if (error.code === "auth/cancelled-popup-request") {
          return "cancelled";
        }

        // Mobile popup-blocking fallback: use redirect for popup-blocked errors.
        // The caller must not report success here — the page is about to be
        // handed to Google and `getRedirectResult` finishes the flow.
        if (
          error.code === "auth/popup-blocked" ||
          error.code === "auth/operation-not-supported-in-this-environment"
        ) {
          try {
            await signInWithRedirect(auth, provider);
            return "redirecting";
          } catch (redirectError) {
            showAuthError(
              redirectError instanceof FirebaseError
                ? redirectError.code
                : error.code
            );
            throw redirectError;
          }
        }

        showAuthError(error.code);
        throw error;
      }

      throw reportAuthError(error, {
        title: "Sign In Failed",
        description:
          "An unexpected error occurred during Google sign-in. Please try again.",
      });
    }
  };

  const resetPassword = async (rawEmail: string) => {
    const email = normalizeEmail(rawEmail);

    try {
      await retryWithBackoff(async () => {
        return await sendPasswordResetEmail(auth, email);
      });
      toast({
        title: "Password Reset Email Sent",
        description:
          "Check your email for instructions to reset your password.",
      });
    } catch (error) {
      throw reportAuthError(error, {
        title: "Reset Failed",
        description: "An unexpected error occurred. Please try again.",
      });
    }
  };

  /**
   * Re-sends the verification email for an account that cannot sign in yet.
   * This is the recovery path for a lost or expired verification link — without
   * it, the account was unreachable: sign-in refuses unverified users, and the
   * old `sendVerificationEmail()` required a session that they could not get.
   */
  const resendVerificationEmail = async (
    rawEmail: string,
    password: string
  ) => {
    const email = normalizeEmail(rawEmail);

    try {
      const result = await sendVerificationEmailFor(email, password);

      if (result === "already-verified") {
        toast({
          title: "Already Verified",
          description: "This address is already verified. Sign in to continue.",
        });
      } else {
        toast({
          title: "Verification Email Sent",
          description: "Check your inbox for a new verification link.",
        });
      }

      return result;
    } catch (error) {
      throw reportAuthError(error, {
        title: "Verification Failed",
        description: "An unexpected error occurred. Please try again.",
      });
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      purgeDeviceData();
      setUser(null);
      toast({
        title: "Signed out",
        description: "You have been signed out successfully.",
      });
    } catch (error) {
      // Reported once, here. Callers must not toast again.
      throw reportAuthError(error, {
        title: "Sign Out Failed",
        description: "Please check your connection and try again.",
      });
    }
  };

  const value: AuthContextType = {
    user,
    loading,
    signIn,
    signUp,
    signInWithGoogle,
    logout,
    resetPassword,
    resendVerificationEmail,
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
}
