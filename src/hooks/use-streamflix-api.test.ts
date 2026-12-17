import { createElement } from "react";
import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStreamFlixApi } from "./use-streamflix-api";

type HookResult = ReturnType<typeof useStreamFlixApi>;

function renderHook(url: string | null) {
  let latest: HookResult | null = null;
  const Harness = () => {
    latest = useStreamFlixApi(url);
    return null;
  };
  const utils = render(createElement(Harness));
  return { ...utils, result: () => latest as HookResult };
}

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("useStreamFlixApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parses StreamFlix links and labels duplicate qualities", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse({
        type: "movie",
        title: "Example",
        links: [
          {
            url: "https://cdn/1.m3u8",
            quality: "720p",
            tier: "HD",
            headers: { Referer: "https://embed.example" },
          },
          { url: "https://cdn/2.m3u8", quality: "720p", tier: "HD" },
        ],
      })
    );

    const { result } = renderHook("https://api.example/movie/1");

    await waitFor(() => expect(result().links).toHaveLength(2));
    expect(result().links.map(l => l.label)).toEqual(["720p (1)", "720p (2)"]);
    expect(result().links.map(l => l.url)).toEqual([
      "https://cdn/1.m3u8",
      "https://cdn/2.m3u8",
    ]);
    expect(result().links[0].headers).toEqual({
      Referer: "https://embed.example",
    });
    expect(result().error).toBeNull();
  });

  it("parses Watch32 servers and drops failed entries", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse({
        title: "Example",
        servers: [
          {
            name: "Server 1",
            url: "https://cdn/ok.m3u8",
            headers: { Referer: "https://watch32.example" },
            source: "HD",
            subtitles: [
              { label: "English", url: "https://cdn/en.vtt", default: true },
            ],
          },
          { name: "Server 2", source: "HD", error: "down" },
        ],
      })
    );

    const { result } = renderHook("https://api.example/tv/1/1/1");

    await waitFor(() => expect(result().links).toHaveLength(1));
    expect(result().links[0]).toMatchObject({
      url: "https://cdn/ok.m3u8",
      quality: "Auto",
      tier: "HD",
      label: "Server 1",
      headers: { Referer: "https://watch32.example" },
    });
    expect(result().links[0].subtitles).toHaveLength(1);
  });

  it("reports an unrecognized payload instead of crashing", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse({ source: { files: [] } })
    );

    const { result } = renderHook("https://api.example/movie/1");

    await waitFor(() =>
      expect(result().error).toMatch(/Unrecognized API response format/)
    );
    expect(result().links).toEqual([]);
  });

  it("does not fetch when no URL is given", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { result } = renderHook(null);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result().links).toEqual([]);
    expect(result().error).toBeNull();
  });
});
