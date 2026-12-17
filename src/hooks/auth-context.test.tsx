import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, waitFor } from "@testing-library/react";
import React from "react";
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { useAuth } from "@/hooks/useAuth";
import type { AuthContextType } from "@/contexts/auth";
import {
  EmailNotVerifiedError,
  VerificationEmailFailedError,
} from "@/utils/auth-errors";
import { SESSION_ACTIVITY_KEY } from "@/utils/auth-session";
import { USER_SCOPED_LOCAL_KEYS } from "@/utils/local-data-cleanup";

/**
 * The only tests that exercise the real AuthProvider. Everything else mocks
 * `@/hooks/auth-context` wholesale (see src/test/setup.ts), which is exactly how
 * the verification gate and the error-handling paths went untested.
 */
const { toastSpy, createAccount, resendVerification, clearQueue } = vi.hoisted(
  () => ({
    toastSpy: vi.fn(),
    createAccount: vi.fn(),
    resendVerification: vi.fn(),
    clearQueue: vi.fn(),
  })
);

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: toastSpy }),
}));

vi.mock("@/lib/firebase", () => ({
  auth: { currentUser: null },
  db: {},
  storage: {},
}));

vi.mock("@/lib/firebase-auth-aux", () => ({
  createUnverifiedAccount: createAccount,
  sendVerificationEmailFor: resendVerification,
}));

vi.mock("@/lib/analytics-offline", () => ({
  offlineQueue: { clear: clearQueue },
}));

const mockSignIn = vi.mocked(signInWithEmailAndPassword);
const mockPopup = vi.mocked(signInWithPopup);
const mockRedirect = vi.mocked(signInWithRedirect);
const mockSignOut = vi.mocked(signOut);
const mockOnAuthStateChanged = vi.mocked(onAuthStateChanged);
const mockGetRedirectResult = vi.mocked(getRedirectResult);

const verifiedUser = {
  uid: "uid-1",
  email: "someone@example.com",
  emailVerified: true,
};
const unverifiedUser = { ...verifiedUser, emailVerified: false };

let AuthProvider: React.ComponentType<{ children: React.ReactNode }>;
const probe: { current: AuthContextType | null } = { current: null };

function Probe() {
  probe.current = useAuth();
  return null;
}

function renderAuth() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
}

/** Emits an auth-state value from the captured onAuthStateChanged callback. */
function captureAuthState(initial: unknown = null) {
  let emit: (user: unknown) => void = () => undefined;
  mockOnAuthStateChanged.mockImplementation(((_auth, callback) => {
    emit = callback as unknown as (user: unknown) => void;
    (callback as unknown as (user: unknown) => void)(initial);
    return () => undefined;
  }) as never);
  return (user: unknown) => emit(user);
}

beforeEach(async () => {
  vi.clearAllMocks();
  probe.current = null;
  mockGetRedirectResult.mockResolvedValue(null);
  mockSignOut.mockResolvedValue(undefined as never);
  mockRedirect.mockResolvedValue(undefined as never);
  captureAuthState(null);

  ({ AuthProvider } = await vi.importActual<
    typeof import("@/hooks/auth-context")
  >("@/hooks/auth-context"));
});

describe("email verification gate", () => {
  it("ends the session and reports once when the address is unverified", async () => {
    mockSignIn.mockResolvedValue({ user: unverifiedUser } as never);
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    await act(async () => {
      await expect(
        probe.current!.signIn(" Someone@Example.com ", "pw")
      ).rejects.toBeInstanceOf(EmailNotVerifiedError);
    });

    // The address is normalised before it reaches Firebase.
    expect(mockSignIn).toHaveBeenCalledWith(
      expect.anything(),
      "someone@example.com",
      "pw"
    );
    expect(mockSignOut).toHaveBeenCalled();

    // One toast, and it is the specific one — not "Login Failed" as well.
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(toastSpy.mock.calls[0][0]).toMatchObject({
      title: "Email Not Verified",
    });
  });

  it("signs out a session that appears unverified, whatever created it", async () => {
    const emit = captureAuthState(null);
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    await act(async () => {
      emit(unverifiedUser);
    });

    expect(mockSignOut).toHaveBeenCalled();
    expect(probe.current!.user).toBeNull();
  });

  it("publishes a verified user and clears device data on sign-out", async () => {
    mockSignIn.mockResolvedValue({ user: verifiedUser } as never);
    const emit = captureAuthState(null);
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    await act(async () => {
      await probe.current!.signIn("someone@example.com", "pw");
    });

    expect(probe.current!.user).toMatchObject({ uid: "uid-1" });
    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Welcome back!" })
    );

    // Device-local copies of the previous user's data must not survive.
    emit(null);
    localStorage.setItem(USER_SCOPED_LOCAL_KEYS[0], "[]");
    await act(async () => {
      await probe.current!.logout();
    });

    expect(mockSignOut).toHaveBeenCalled();
    expect(clearQueue).toHaveBeenCalled();
    expect(localStorage.getItem(USER_SCOPED_LOCAL_KEYS[0])).toBeNull();
    expect(localStorage.getItem(SESSION_ACTIVITY_KEY)).toBeNull();
  });
});

describe("sign-up", () => {
  it("creates the account off the main session and normalises the address", async () => {
    createAccount.mockResolvedValue("uid-2");
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    await act(async () => {
      await probe.current!.signUp(" New@Example.com ", "Str0ng!Passw0rd");
    });

    expect(createAccount).toHaveBeenCalledWith(
      "new@example.com",
      "Str0ng!Passw0rd"
    );
    // Nothing signed the main app in — that was the pre-E54 bug.
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(probe.current!.user).toBeNull();
    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Account Created" })
    );
  });

  it("reports a created-but-unverifiable account exactly once", async () => {
    createAccount.mockRejectedValue(new VerificationEmailFailedError());
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    await act(async () => {
      await expect(
        probe.current!.signUp("new@example.com", "Str0ng!Passw0rd")
      ).rejects.toBeInstanceOf(VerificationEmailFailedError);
    });

    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(toastSpy.mock.calls[0][0]).toMatchObject({
      title: "Account Created – Verification Failed",
    });
  });
});

describe("recovery paths", () => {
  it("re-sends a verification email with the credentials from the form", async () => {
    resendVerification.mockResolvedValue("sent");
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    await act(async () => {
      await probe.current!.resendVerificationEmail("someone@example.com", "pw");
    });

    expect(resendVerification).toHaveBeenCalledWith(
      "someone@example.com",
      "pw"
    );
    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Verification Email Sent" })
    );
  });

  it("reports an unmapped failure once, using the Fallback copy", async () => {
    mockSignIn.mockRejectedValue(new Error("boom"));
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    await act(async () => {
      await expect(
        probe.current!.signIn("someone@example.com", "pw")
      ).rejects.toThrow("boom");
    });

    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(toastSpy.mock.calls[0][0]).toMatchObject({ title: "Login Failed" });
  });

  it("maps a Firebase rate-limit error and does not double-report it", async () => {
    mockSignIn.mockRejectedValue(
      new FirebaseError("auth/too-many-requests", "Too many requests")
    );
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    await act(async () => {
      await expect(
        probe.current!.signIn("someone@example.com", "pw")
      ).rejects.toBeInstanceOf(FirebaseError);
    });

    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(toastSpy.mock.calls[0][0]).toMatchObject({
      title: "Too Many Attempts",
    });
  });
});

describe("Google sign-in", () => {
  it("hands off to a redirect without claiming success", async () => {
    mockPopup.mockRejectedValue(
      new FirebaseError("auth/popup-blocked", "blocked")
    );
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    let outcome: string | undefined;
    await act(async () => {
      outcome = await probe.current!.signInWithGoogle();
    });

    expect(outcome).toBe("redirecting");
    expect(mockRedirect).toHaveBeenCalled();
    expect(toastSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ title: "Welcome!" })
    );
  });

  it("treats a superseded popup request as a no-op", async () => {
    mockPopup.mockRejectedValue(
      new FirebaseError("auth/cancelled-popup-request", "cancelled")
    );
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    let outcome: string | undefined;
    await act(async () => {
      outcome = await probe.current!.signInWithGoogle();
    });

    expect(outcome).toBe("cancelled");
    expect(toastSpy).not.toHaveBeenCalled();
  });
});

describe("idle session bound", () => {
  it("ends a session whose activity marker is older than the window", async () => {
    const fortyDaysAgo = Date.now() - 40 * 24 * 60 * 60 * 1000;
    localStorage.setItem(SESSION_ACTIVITY_KEY, String(fortyDaysAgo));

    const emit = captureAuthState(null);
    renderAuth();
    await waitFor(() => expect(probe.current).not.toBeNull());

    await act(async () => {
      emit(verifiedUser);
    });

    await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Signed out" })
    );
    expect(localStorage.getItem(SESSION_ACTIVITY_KEY)).toBeNull();
  });
});
