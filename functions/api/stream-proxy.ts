/**
 * Stream proxy for API sources whose links require request headers the browser
 * cannot send (Referer, User-Agent, Origin).
 *
 *   GET /api/stream-proxy?url=<encoded stream url>&headers=<base64 JSON object>
 *
 * Used two ways by Video.js (see the LETSS_PROXY middleware in
 * src/components/player/VideoJsPlayer.tsx):
 * - as the media source (HLS/MP4). For playlists the proxy rewrites segment
 *   and key URIs back through itself, because HLS resource URLs are signed
 *   against the original request context.
 * - as the `key` link tag for encrypted HLS, which expects 16 raw bytes. In
 *   that mode (`binary=1`) the key body is returned untouched, since a
 *   rewritten playlist's key URI would otherwise land on the playlist branch.
 *
 * Security: the player is a public client, so this endpoint is reachable by
 * anyone. It only accepts http(s) media URLs, blocks loopback/private/
 * link-local hosts, forwards a small header allow-list, and does not pass
 * cookies through from the client. Deploy it behind the platform's own abuse
 * controls; it is not a general-purpose fetcher.
 */

type Context = {
  request: Request;
  env: Record<string, string | undefined>;
};

const MEDIA_EXTENSIONS = [
  ".m3u8",
  ".mp4",
  ".webm",
  ".mkv",
  ".mpd",
  ".ts",
  ".m4s",
  ".vtt",
  ".key",
];

const ALLOWED_HEADER_NAMES = new Set([
  "referer",
  "origin",
  "user-agent",
  "cookie",
  "authorization",
  "accept",
  "accept-language",
]);

const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function decodeBase64(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}

function decodeHeaders(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(
      new TextDecoder().decode(decodeBase64(raw))
    );
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([name, value]) =>
          ALLOWED_HEADER_NAMES.has(name.toLowerCase()) &&
          typeof value === "string"
      )
    );
  } catch {
    return {};
  }
}

/**
 * Block obvious SSRF targets. Hostname-based checks only: Workers cannot
 * resolve DNS, so this is a guard rail rather than a complete SSRF defense.
 */
function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    host.endsWith(".local")
  ) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return host === "[::1]" || host.startsWith("[fc") || host.startsWith("[fd");
}

function isAllowedUrl(candidate: URL): boolean {
  if (candidate.protocol !== "https:" && candidate.protocol !== "http:") {
    return false;
  }
  if (isBlockedHost(candidate.hostname)) return false;
  const pathname = candidate.pathname.toLowerCase();
  return MEDIA_EXTENSIONS.some(ext => pathname.endsWith(ext));
}

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Range, Content-Type",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range",
  };
}

function jsonError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json", ...corsHeaders() },
  });
}

function buildProxyHref(
  proxyPath: string,
  target: string,
  headersParam: string | null,
  extra?: Record<string, string>
): string {
  const params = new URLSearchParams({ url: target });
  if (headersParam) params.set("headers", headersParam);
  for (const [key, value] of Object.entries(extra ?? {})) {
    params.set(key, value);
  }
  return `${proxyPath}?${params.toString()}`;
}

/**
 * Rewrite every URI in an HLS playlist to point back at this proxy, so
 * segments, init sections, and encryption keys are fetched with the headers
 * that made the playlist work in the first place.
 */
function rewritePlaylist(
  playlist: string,
  baseUrl: URL,
  rewriteUri: (absoluteUrl: URL, isKey: boolean) => string
): string {
  const toAbsolute = (uri: string): URL | null => {
    try {
      return new URL(uri, baseUrl);
    } catch {
      return null;
    }
  };

  return playlist
    .split(/\r?\n/)
    .map(line => {
      const trimmed = line.trim();
      if (trimmed.length === 0) return line;
      if (!trimmed.startsWith("#")) {
        const absolute = toAbsolute(trimmed);
        return absolute ? rewriteUri(absolute, false) : trimmed;
      }
      // Tag attributes that carry URIs; only EXT-X-KEY needs the raw-bytes flag.
      if (/^#EXT-X-(KEY|MEDIA|MAP|I-FRAME-STREAM-INF|PRELOAD-HINT)/.test(
        trimmed
      )) {
        const isKey = /^#EXT-X-KEY/.test(trimmed);
        return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => {
          const absolute = toAbsolute(uri);
          return absolute
            ? `URI="${rewriteUri(absolute, isKey)}"`
            : `URI="${uri}"`;
        });
      }
      return line;
    })
    .join("\n");
}

async function handle(context: Context): Promise<Response> {
  const { request } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonError(405, "Method not allowed");
  }

  const requestUrl = new URL(request.url);
  const target = requestUrl.searchParams.get("url");
  if (!target) return jsonError(400, "Missing url parameter");

  let targetUrl: URL;
  try {
    targetUrl = new URL(target);
  } catch {
    return jsonError(400, "Invalid url parameter");
  }

  const isKeyRequest = requestUrl.searchParams.get("binary") === "1";
  // Segments, init sections, and keys found inside a playlist frequently have
  // extension-less CDN paths, so playlist-discovered resources only need an
  // http(s), non-private host. Top-level media requests must be real media.
  const fromPlaylist = requestUrl.searchParams.get("from") === "playlist";
  const allowed = isKeyRequest
    ? isHttp(targetUrl)
    : fromPlaylist
      ? isHttp(targetUrl)
      : isAllowedUrl(targetUrl);
  if (!allowed) {
    return jsonError(403, "URL not allowed");
  }

  const headers: Record<string, string> = {
    "User-Agent": DEFAULT_USER_AGENT,
    ...decodeHeaders(requestUrl.searchParams.get("headers")),
  };
  const range = request.headers.get("Range");
  if (range) headers["Range"] = range;

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl.href, {
      method: request.method,
      headers,
      redirect: "follow",
    });
  } catch {
    return jsonError(502, "Upstream fetch failed");
  }

  if (!upstream.ok && upstream.status !== 206) {
    return jsonError(upstream.status, `Upstream responded ${upstream.status}`);
  }

  if (isKeyRequest) {
    return new Response(request.method === "HEAD" ? null : await upstream.arrayBuffer(), {
      status: 200,
      headers: {
        "content-type": "application/octet-stream",
        "cache-control": "no-store",
        ...corsHeaders(),
      },
    });
  }

  const isPlaylist = /mpegurl/i.test(
    upstream.headers.get("content-type") ?? ""
  );
  if (isPlaylist) {
    const finalBase = new URL(upstream.url || targetUrl.href);
    const headersParam = requestUrl.searchParams.get("headers");
    const body = await upstream.text();
    const rewritten = rewritePlaylist(body, finalBase, (absolute, isKey) =>
      absolute.origin === finalBase.origin || isHttp(absolute)
        ? buildProxyHref(
            requestUrl.pathname,
            absolute.href,
            headersParam,
            isKey ? { from: "playlist", binary: "1" } : { from: "playlist" }
          )
        : absolute.href
    );
    return new Response(request.method === "HEAD" ? null : rewritten, {
      status: 200,
      headers: {
        "content-type": "application/vnd.apple.mpegurl",
        "cache-control": "no-store",
        ...corsHeaders(),
      },
    });
  }

  const passthroughHeaders = new Headers(corsHeaders());
  for (const name of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
  ]) {
    const value = upstream.headers.get(name);
    if (value) passthroughHeaders.set(name, value);
  }

  return new Response(request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    headers: passthroughHeaders,
  });
}

function isHttp(candidate: URL): boolean {
  return (
    (candidate.protocol === "https:" || candidate.protocol === "http:") &&
    !isBlockedHost(candidate.hostname)
  );
}

export const onRequest = handle;
