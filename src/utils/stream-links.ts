/**
 * Choose which link playback should start on: the first 1080p link when one is
 * available, otherwise the first link. Kept pure so it can be tested without
 * mounting Video.js.
 */
export function getPreferredLinkIndex(
  links: Array<{ quality: string }>
): number {
  if (links.length === 0) return 0;
  const hdIndex = links.findIndex(link => link.quality === "1080p");
  return hdIndex >= 0 ? hdIndex : 0;
}

/**
 * HLS/MP4 files play through the browser unless they need request headers the
 * browser cannot send. Unplayable links get routed through the stream proxy
 * that injects them through the stream-proxy function.
 */
const PROXIED_MEDIA_EXTENSIONS = [
  ".m3u8",
  ".mp4",
  ".webm",
  ".mkv",
  ".mpd",
  ".ts",
];

export function isProxyableMedia(url: string): boolean {
  try {
    const { pathname } = new URL(url);
    const lower = pathname.toLowerCase();
    return PROXIED_MEDIA_EXTENSIONS.some(ext => lower.endsWith(ext));
  } catch {
    return false;
  }
}

/**
 * Build the stream-proxy URL for a link that needs server-side headers.
 *
 *   {proxyBaseUrl}?url={encodeURIComponent(streamUrl)}&headers={base64(JSON)}
 */
export function buildProxySourceUrl(
  proxyBaseUrl: string,
  streamUrl: string,
  headers: Record<string, string>
): string {
  const encodedHeaders = btoa(JSON.stringify(headers));
  return `${proxyBaseUrl}?url=${encodeURIComponent(streamUrl)}&headers=${encodeURIComponent(encodedHeaders)}`;
}

export function getPlayableSourceUrl(
  link: { url: string; headers?: Record<string, string> },
  proxyBaseUrl: string
): string {
  if (!link.headers || !isProxyableMedia(link.url)) return link.url;
  return buildProxySourceUrl(proxyBaseUrl, link.url, link.headers);
}
