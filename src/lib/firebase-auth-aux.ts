import {
  deleteApp,
  getApps,
  initializeApp,
  type FirebaseApp,
} from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import { applyAppCheck } from "@/lib/app-check";
import { firebaseConfig } from "@/lib/firebase";
import { VerificationEmailFailedError } from "@/utils/auth-errors";
import { retryWithBackoff } from "@/utils/firebase-retry";

/**
 * Auxiliary Firebase app for the two flows that must not touch the current
 * session: creating an account and re-sending a verification email.
 *
 * `createUserWithEmailAndPassword` signs the new user in immediately, so the
 * old `signUp` briefly authenticated an *unverified* account: AuthProvider
 * published the user, `UserPreferencesProvider` created a preferences document,
 * watch-history/Simkl effects ran, and only then was `signOut` called. If that
 * sign-out failed the network error was swallowed and the unverified user stayed
 * signed in. Creating the account on a second, in-memory-persistence app means
 * the main `auth` instance never sees the user at all.
 *
 * Non-default Firebase apps default to in-memory persistence, so nothing is
 * written to IndexedDB for these one-shot sessions.
 */
const AUX_APP_NAME = "auth-aux";

async function withAuxAuth<T>(run: (auxAuth: Auth) => Promise<T>): Promise<T> {
  // A previous run that was interrupted must not block this one.
  for (const stale of getApps().filter(app => app.name === AUX_APP_NAME)) {
    await deleteApp(stale).catch(() => undefined);
  }

  const app: FirebaseApp = initializeApp(firebaseConfig, AUX_APP_NAME);
  applyAppCheck(app);

  try {
    return await run(getAuth(app));
  } finally {
    await deleteApp(app).catch(() => undefined);
  }
}

/**
 * Creates the account and requests the verification email without signing the
 * main session in.
 *
 * Account creation is deliberately *not* retried: if the first request reached
 * the server and the response was lost, a retry returns
 * `auth/email-already-in-use` and the user is told the address is taken while
 * the verification mail never arrives. Sending the mail is retried, since a
 * duplicate verification email is harmless.
 */
export async function createUnverifiedAccount(
  email: string,
  password: string
): Promise<string> {
  return withAuxAuth(async auxAuth => {
    const credential = await createUserWithEmailAndPassword(
      auxAuth,
      email,
      password
    );

    try {
      await retryWithBackoff(() => sendEmailVerification(credential.user));
    } catch {
      // The account exists now but has no verification mail. Surface a specific
      // error so the caller does not report a generic sign-up failure; the login
      // page can re-send the link once the user knows to do it.
      throw new VerificationEmailFailedError();
    } finally {
      await signOut(auxAuth).catch(() => undefined);
    }

    return credential.user.uid;
  });
}

export type VerificationResendResult = "sent" | "already-verified";

/**
 * Signs in on the auxiliary app with the credentials the user just typed and
 * re-sends the verification email. This is what makes a lost or expired
 * verification mail recoverable: the account cannot be signed in to on the main
 * app until it is verified, so there was previously no way to ask for another
 * link.
 */
export async function sendVerificationEmailFor(
  email: string,
  password: string
): Promise<VerificationResendResult> {
  return withAuxAuth(async auxAuth => {
    const credential = await retryWithBackoff(() =>
      signInWithEmailAndPassword(auxAuth, email, password)
    );

    const user: User = credential.user;

    try {
      if (user.emailVerified) return "already-verified";
      await retryWithBackoff(() => sendEmailVerification(user));
      return "sent";
    } finally {
      await signOut(auxAuth).catch(() => undefined);
    }
  });
}
