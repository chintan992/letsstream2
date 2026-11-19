/**
 * Shared SIMKL HTTP client.
 *
 * Everything that talks to api.simkl.com goes through here so that:
 *  - the required `client_id`, `app-name` and `app-version` params are always
 *    present (https://api.simkl.org/conventions/headers.md)
 *  - requests are serialised. SIMKL caps apps at 10 GET/sec and 1 POST/sec and
 *    explicitly asks clients not to parallelise uncached endpoints
 *    (https://api.simkl.org/resources/rate-limits.md)
 *  - failures surface as typed errors instead of silently degrading to []
 */

export const SIMKL_API_BASE = "https://api.simkl.com";
export const SIMKL_DATA_BASE = "https://data.simkl.in";

const DEFAULT_APP_NAME = "lets-stream";
const DEFAULT_APP_VERSION = "2.0";

/** Public client id. The secret never reaches the browser. */
export const SIMKL_CLIENT_ID: string =
  (import.meta.env.VITE_SIMKL_CLIENT_ID as string | undefined)?.trim() ?? "";

export const SIMKL_APP_NAME: string =
  (import.meta.env.VITE_SIMKL_APP_NAME as string | undefined)?.trim() ||
  DEFAULT_APP_NAME;

export const SIMKL_APP_VERSION: string =
  (import.meta.env.VITE_SIMKL_APP_VERSION as string | undefined)?.trim() ||
  DEFAULT_APP_VERSION;

export class SimklApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    code?: string,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "SimklApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  get isAuthError(): boolean {
    return this.status === 401;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }
}

type QueryValue = string | number | boolean | null | undefined;

export interface SimklRequestOptions {
  method?: "GET" | "POST";
  /** User access token, sent as `Authorization: Bearer`. */
  token?: string;
  body?: unknown;
  params?: Record<string, QueryValue>;
  base?: string;
  /**
   * `false` skips the serialisation queue. Only safe for Cloudflare-cached
   * endpoints (data.simkl.in files, title summaries, episode lists).
   */
  queued?: boolean;
  signal?: AbortSignal;
  extraHeaders?: Record<string, string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function buildUrl(
  path: string,
  base: string,
  params: Record<string, QueryValue> | undefined
): string {
  const url = new URL(path, base);
  url.searchParams.set("client_id", SIMKL_CLIENT_ID);
  url.searchParams.set("app-name", SIMKL_APP_NAME);
  url.searchParams.set("app-version", SIMKL_APP_VERSION);

  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }

  return url.toString();
}

/** Serialises every queued request. Failures never break the chain. */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(
    () => task(),
    () => task()
  );
  queue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

export async function simklFetch<T>(
  path: string,
  options: SimklRequestOptions = {}
): Promise<T> {
  const {
    method = "GET",
    token,
    body,
    params,
    base = SIMKL_API_BASE,
    queued = true,
    signal,
    extraHeaders,
  } = options;

  const run = async (): Promise<T> => {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...extraHeaders,
    };

    // `simkl-api-key` is only accepted by api.simkl.com. The data.simkl.in CDN
    // allows just a handful of safelisted headers in its CORS preflight, so
    // sending it there makes the browser reject the request entirely.
    // https://api.simkl.org/api-reference/trending.md
    if (base.startsWith(SIMKL_API_BASE) && SIMKL_CLIENT_ID) {
      headers["simkl-api-key"] = SIMKL_CLIENT_ID;
    }

    if (token) headers.Authorization = `Bearer ${token}`;
    // Only send Content-Type when there is a body: setting it on a GET turns a
    // simple request into a preflighted one for no benefit.
    if (body !== undefined) headers["Content-Type"] = "application/json";

    const response = await fetch(buildUrl(path, base, params), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });

    const text = await response.text();
    let payload: unknown;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = text;
      }
    }

    if (!response.ok) {
      const record = isRecord(payload) ? payload : {};
      const code = typeof record.error === "string" ? record.error : undefined;
      const message =
        typeof record.message === "string"
          ? record.message
          : code
            ? `SIMKL request failed: ${code}`
            : `SIMKL request failed (${response.status})`;

      throw new SimklApiError(
        message,
        response.status,
        code,
        parseRetryAfter(response.headers.get("Retry-After"))
      );
    }

    return payload as T;
  };

  return queued ? enqueue(run) : run();
}

/** Convenience helper for the Cloudflare-cached catalog endpoints. */
export function simklCatalog<T>(
  path: string,
  params?: Record<string, QueryValue>,
  signal?: AbortSignal
): Promise<T> {
  return simklFetch<T>(path, {
    params,
    base: SIMKL_API_BASE,
    queued: false,
    signal,
  });
}
