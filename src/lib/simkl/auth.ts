import { SIMKL_CLIENT_ID } from "./client";
import type { SimklTokenResponse } from "./types";

/**
 * SIMKL OAuth (AUTH V1).
 *
 * The secret-bearing token exchange happens in the Cloudflare Pages function at
 * `/api/simkl/token`; the browser only ever sees the access token. The `state`
 * value is minted and verified by that function via an HttpOnly cookie.
 *
 * AUTH V1 is scheduled for retirement around April 2027 — when that lands, only
 * this module and `functions/_lib/simkl-token.ts` need to change.
 * https://api.simkl.org/api-reference/auth-v1.md
 */

const AUTHORIZE_ENDPOINT =
  import.meta.env.VITE_SIMKL_AUTHORIZATION_START_ENDPOINT ||
  "/api/simkl/authorize";
const TOKEN_ENDPOINT =
  import.meta.env.VITE_SIMKL_TOKEN_ENDPOINT || "/api/simkl/token";

const CODE_VERIFIER_KEY = "simkl_code_verifier";
const OAUTH_STATE_KEY = "simkl_oauth_state";

export const SIMKL_REDIRECT_PATH = "/simkl-callback";

export function isSimklConfigured(): boolean {
  return SIMKL_CLIENT_ID.length > 0;
}

export function simklRedirectUri(): string {
  return `${window.location.origin}${SIMKL_REDIRECT_PATH}`;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** RFC 7636 verifier: 32 random bytes -> 43 base64url characters. */
export async function createPkcePair(): Promise<{
  verifier: string;
  challenge: string;
}> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const verifier = base64UrlEncode(bytes);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier)
  );
  return {
    verifier,
    challenge: base64UrlEncode(new Uint8Array(digest)),
  };
}

async function readError(
  response: Response,
  fallback: string
): Promise<string> {
  const payload = await response.json().catch(() => null);
  const message =
    payload && typeof payload === "object" && "error" in payload
      ? (payload as { error?: unknown }).error
      : undefined;
  return typeof message === "string" && message ? message : fallback;
}

export async function startAuthorization(redirectUri: string): Promise<string> {
  if (!isSimklConfigured()) {
    throw new Error(
      "SIMKL is not configured for this deployment (missing client id)."
    );
  }

  const { verifier, challenge } = await createPkcePair();

  const response = await fetch(AUTHORIZE_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      redirect_uri: redirectUri,
      code_challenge: challenge,
    }),
  });

  if (!response.ok) {
    throw new Error(
      await readError(response, "Failed to start SIMKL authorization")
    );
  }

  const data = (await response.json()) as {
    authorization_url?: string;
    state?: string;
  };

  if (!data.authorization_url || !data.state) {
    throw new Error("SIMKL authorization response was incomplete");
  }

  sessionStorage.setItem(CODE_VERIFIER_KEY, verifier);
  sessionStorage.setItem(OAUTH_STATE_KEY, data.state);
  return data.authorization_url;
}

export async function exchangeCodeForToken(
  code: string,
  redirectUri: string,
  state: string
): Promise<SimklTokenResponse> {
  const codeVerifier = sessionStorage.getItem(CODE_VERIFIER_KEY);
  if (!codeVerifier) {
    throw new Error(
      "Missing PKCE verifier — restart the SIMKL connection flow."
    );
  }

  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      code,
      redirect_uri: redirectUri,
      state,
      code_verifier: codeVerifier,
    }),
  });

  if (!response.ok) {
    throw new Error(
      await readError(response, "Failed to exchange SIMKL authorization code")
    );
  }

  const data = (await response.json()) as SimklTokenResponse;
  sessionStorage.removeItem(CODE_VERIFIER_KEY);
  sessionStorage.removeItem(OAUTH_STATE_KEY);
  return data;
}
