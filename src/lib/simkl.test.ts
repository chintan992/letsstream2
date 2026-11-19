import { afterEach, describe, expect, it, vi } from "vitest";
import { SimklApiError, SimklService, addToHistory } from "./simkl";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("SIMKL library writes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts watched movies and episodes with the required app params", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        added: { movies: 1, shows: 0, episodes: 2 },
        not_found: { movies: [], shows: [], episodes: [{}] },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      addToHistory("access-token", {
        movies: [
          {
            title: "Example Movie",
            year: 2024,
            watched_at: "2026-10-09T12:00:00.000Z",
            ids: { tmdb: 123 },
          },
        ],
        shows: [
          {
            title: "Example Show",
            ids: { tmdb: 456 },
            seasons: [
              {
                number: 1,
                episodes: [
                  { number: 1, watched_at: "2026-10-09T12:00:00.000Z" },
                  { number: 2, watched_at: "2026-10-09T12:30:00.000Z" },
                ],
              },
            ],
          },
        ],
      })
    ).resolves.toEqual({ added: 3, notFound: 1 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/sync/history");
    expect(String(url)).toContain("app-name=");
    expect(String(url)).toContain("app-version=");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer access-token");
    expect(JSON.parse(init.body)).toMatchObject({
      shows: [
        {
          seasons: [{ number: 1, episodes: [{ number: 1 }, { number: 2 }] }],
        },
      ],
    });
  });

  it("surfaces SIMKL errors with status and code", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse({ error: "user_token_failed", code: 401 }, 401)
        )
    );

    const error = await addToHistory("invalid-token", { movies: [] }).catch(
      reason => reason
    );

    expect(error).toBeInstanceOf(SimklApiError);
    expect(error.status).toBe(401);
    expect(error.code).toBe("user_token_failed");
    expect(error.isAuthError).toBe(true);
  });

  it("keeps the SimklService facade for existing call sites", () => {
    expect(typeof SimklService.startAuthorization).toBe("function");
    expect(typeof SimklService.exchangeCodeForToken).toBe("function");
    expect(typeof SimklService.getFullWatchHistory).toBe("function");
    expect(typeof SimklService.addToHistory).toBe("function");
  });
});
