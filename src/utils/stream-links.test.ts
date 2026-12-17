import { describe, expect, it } from "vitest";
import {
  buildProxySourceUrl,
  getPreferredLinkIndex,
  isProxyableMedia,
} from "./stream-links";

describe("getPreferredLinkIndex", () => {
  it("returns 0 for an empty list", () => {
    expect(getPreferredLinkIndex([])).toBe(0);
  });

  it("returns the first 1080p link when present", () => {
    expect(
      getPreferredLinkIndex([
        { quality: "720p" },
        { quality: "1080p" },
        { quality: "1080p" },
      ])
    ).toBe(1);
  });

  it("falls back to the first link when no 1080p link exists", () => {
    expect(
      getPreferredLinkIndex([{ quality: "Auto" }, { quality: "720p" }])
    ).toBe(0);
  });
});

describe("isProxyableMedia", () => {
  it.each([
    "https://cdn.example/master.m3u8?token=1",
    "https://cdn.example/movie.mp4",
    "https://cdn.example/stream/index.m3u8",
  ])("treats %s as a proxied media file", url => {
    expect(isProxyableMedia(url)).toBe(true);
  });

  it("leaves embed pages and invalid URLs alone", () => {
    expect(isProxyableMedia("https://player.example/embed/123")).toBe(false);
    expect(isProxyableMedia("not a url")).toBe(false);
  });
});

describe("buildProxySourceUrl", () => {
  it("encodes the stream URL and headers", () => {
    const proxied = buildProxySourceUrl(
      "https://proxy.example/stream",
      "https://cdn.example/master.m3u8?token=a b",
      { Referer: "https://embed.example", "User-Agent": "Mozilla/5.0" }
    );
    const parsed = new URL(proxied);

    expect(parsed.origin + parsed.pathname).toBe(
      "https://proxy.example/stream"
    );
    expect(parsed.searchParams.get("url")).toBe(
      "https://cdn.example/master.m3u8?token=a b"
    );
    expect(
      JSON.parse(atob(parsed.searchParams.get("headers") ?? ""))
    ).toEqual({
      Referer: "https://embed.example",
      "User-Agent": "Mozilla/5.0",
    });
  });
});
