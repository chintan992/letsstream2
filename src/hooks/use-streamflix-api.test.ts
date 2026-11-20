import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useStreamFlixApi } from "@/hooks/use-streamflix-api";

interface Deferred {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}

const pending = new Map<string, Deferred>();

function jsonResponse(body: unknown) {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    headers: { get: () => "application/json" },
    json: async () => body,
  };
}

function installFetch() {
  const fetchMock = vi.fn(
    (url: string, init?: { signal?: AbortSignal }) =>
      new Promise((resolve, reject) => {
        pending.set(url, {
          resolve: value => resolve(jsonResponse(value)),
          reject,
        });
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      })
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  pending.clear();
  vi.unstubAllGlobals();
});

describe("useStreamFlixApi", () => {
  it("keeps the spinner while a newer request is in flight", async () => {
    installFetch();

    const { result, rerender } = renderHook(
      ({ url }: { url: string | null }) => useStreamFlixApi(url),
      { initialProps: { url: "https://api.test/a" } }
    );

    await waitFor(() => expect(result.current.isLoading).toBe(true));

    // Switching the source aborts the first request; its `finally` must not
    // clear the spinner that belongs to the replacement request.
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
    installFetch();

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
