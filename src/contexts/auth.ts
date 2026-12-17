import { createContext } from "react";
import { User } from "firebase/auth";
import type { VerificationResendResult } from "@/lib/firebase-auth-aux";

/**
 * Popup sign-in can finish in three ways: the credentials resolved (a user is
 * signed in now), the browser blocked the popup and the flow fell back to a
 * full-page redirect, or a duplicate popup request superseded this one. The
 * caller must not toast "signed in" or navigate in the latter two cases — in the
 * redirect case the page is about to be handed to Google.
 */
export type GoogleSignInOutcome = "signed-in" | "redirecting" | "cancelled";

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  /**
   * Signs in with email and password.
   * @throws EmailNotVerifiedError when the credentials are valid but the
   * address has not been verified; the session is ended before it is thrown.
   */
  signIn: (email: string, password: string) => Promise<void>;
  /**
   * Creates the account and sends the verification email without signing in.
   * The account is created on a secondary Firebase app, so no unverified
   * session ever reaches this app's auth state.
   */
  signUp: (email: string, password: string) => Promise<void>;
  /**
   * @returns `"redirecting"` when the popup was blocked and the flow handed off
   * to a full-page redirect — completion is then reported by `getRedirectResult`.
   */
  signInWithGoogle: () => Promise<GoogleSignInOutcome>;
  /**
   * Ends the session and clears device-local data that belonged to the user.
   * Firebase refresh tokens are not revoked: that would sign the user out of
   * every other device as well, which is a different (and destructive) action.
   */
  logout: () => Promise<void>;
  /**
   * Sends a password reset email to the specified address.
   * Note: For privacy, no email address is logged in error messages.
   * @param email - The email address to send the reset link to
   */
  resetPassword: (email: string) => Promise<void>;
  /**
   * Re-sends the verification email for an account that cannot sign in yet.
   * @param email - The account's email
   * @param password - The password just typed on the sign-in form; required by
   * Firebase to prove the caller owns the account
   * @throws Error if the credentials are wrong or the mail could not be sent
   */
  resendVerificationEmail: (
    email: string,
    password: string
  ) => Promise<VerificationResendResult>;
}

export const AuthContext = createContext<AuthContextType | undefined>(
  undefined
);
