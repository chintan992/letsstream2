import { createElement } from "react";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useStreamFlixApi } from "@/hooks/use-streamflix-api";

type HookResult = ReturnType<typeof useStreamFlixApi>;

function renderHookHarness(url: string | null) {
  let latest: HookResult | null = null;
  const Harness = () => {
    latest = useStreamFlixApi(url);
    return null;
  };
  const utils = render(createElement(Harness));
  return { ...utils, result: () => latest as HookResult };
}

interface Deferred {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}

const pending = new Map<string, Deferred>();

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

function installDeferredFetch() {
  const fetchMock = vi.fn(
    (input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        const url = String(input);
        pending.set(url, {
          resolve: body => resolve(jsonResponse(body)),
          reject,
        });
        init?.signal?.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      })
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  pending.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useStreamFlixApi", () => {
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

    const { result } = renderHookHarness("https://api.example/movie/1");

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

    const { result } = renderHookHarness("https://api.example/tv/1/1/1");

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

    const { result } = renderHookHarness("https://api.example/movie/1");

    await waitFor(() =>
      expect(result().error).toMatch(/Unrecognized API response format/)
    );
    expect(result().links).toEqual([]);
  });

  it("does not fetch when no URL is given", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { result } = renderHookHarness(null);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result().links).toEqual([]);
    expect(result().error).toBeNull();
  });

  it("keeps the spinner while a newer request is in flight", async () => {
    installDeferredFetch();

    const { result, rerender } = renderHook(
      ({ url }: { url: string | null }) => useStreamFlixApi(url),
      { initialProps: { url: "https://api.test/a" } }
    );

    await waitFor(() => expect(result.current.isLoading).toBe(true));
    rerender({ url: "https://api.test/b" });
    await waitFor(() => expect(pending.has("https://api.test/b")).toBe(true));

    expect(result.current.isLoading).toBe(true);

    await act(async () => {
      pending.get("https://api.test/b")?.resolve({
        links: [{ url: "https://cdn.test/movie.mp4", quality: "1080p" }],
      });
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.links).toHaveLength(1);
    expect(result.current.links[0].label).toBe("1080p");
  });

  it("clears results when the source becomes null", async () => {
    installDeferredFetch();

    const { result, rerender } = renderHook(
      ({ url }: { url: string | null }) => useStreamFlixApi(url),
      { initialProps: { url: "https://api.test/c" } }
    );

    await waitFor(() => expect(result.current.isLoading).toBe(true));
    await act(async () => {
      pending.get("https://api.test/c")?.resolve({
        servers: [
          {
            name: "Server 1",
            url: "https://cdn.test/stream",
            source: "Watch32",
          },
        ],
      });
    });
    await waitFor(() => expect(result.current.links).toHaveLength(1));

    rerender({ url: null });

    expect(result.current.links).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });
});
