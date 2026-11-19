import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { doc, getDoc, getDocs, setDoc } from "firebase/firestore";

vi.mock("@/utils/api", () => ({
  getMovieDetails: vi.fn().mockResolvedValue(null),
  getTVDetails: vi.fn().mockResolvedValue(null),
}));

import { performBidirectionalSync } from "./simkl-sync";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const getDocMock = getDoc as unknown as ReturnType<typeof vi.fn>;
const getDocsMock = getDocs as unknown as ReturnType<typeof vi.fn>;
const setDocMock = setDoc as unknown as ReturnType<typeof vi.fn>;
const docMock = doc as unknown as ReturnType<typeof vi.fn>;

const COMPLETED_MOVIE = {
  status: "completed",
  last_watched_at: "2026-05-01T10:00:00Z",
  watched_episodes_count: 0,
  movie: {
    title: "Example Movie",
    year: 2020,
    ids: { simkl: 55328, tmdb: "603" },
  },
};

function installFetch(
  activities: () => Response,
  library: () => Response
): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/sync/activities")) return activities();
    if (url.includes("/sync/all-items")) return library();
    return jsonResponse({ error: "url_failed" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("SIMKL bidirectional sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    docMock.mockImplementation((_db: unknown, ...parts: unknown[]) =>
      parts.join("/")
    );
    setDocMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does one full pull on the first sync and stores numeric media ids", async () => {
    getDocMock.mockResolvedValue({ exists: () => false, data: () => ({}) });
    getDocsMock.mockResolvedValue({ docs: [] });

    const fetchMock = installFetch(
      () => jsonResponse({ all: "2026-05-02T00:00:00Z" }),
      () =>
        jsonResponse({
          movies: [COMPLETED_MOVIE],
          shows: [],
          anime: [],
        })
    );

    const result = await performBidirectionalSync("user-1", "token-1");

    expect(result.skipped).toBe(false);
    expect(result.imported).toBe(1);
    expect(result.exported).toBe(0);

    const libraryUrl = fetchMock.mock.calls
      .map(call => String(call[0]))
      .find(url => url.includes("/sync/all-items"));

    expect(libraryUrl).toBeDefined();
    expect(libraryUrl).toContain("include_all_episodes=yes");
    expect(libraryUrl).not.toContain("date_from=");

    const writtenItem = setDocMock.mock.calls
      .map(call => call[1])
      .find(
        payload =>
          payload && typeof payload === "object" && "media_id" in payload
      );

    expect(writtenItem).toMatchObject({
      media_id: 603,
      media_type: "movie",
      user_id: "user-1",
    });
  });

  it("stops after /sync/activities when nothing moved", async () => {
    const snapshot = {
      activities: { all: "2026-05-02T00:00:00Z" },
      lastSyncAt: null,
    };
    getDocMock.mockResolvedValue({
      exists: () => true,
      data: () => snapshot,
    });
    getDocsMock.mockResolvedValue({ docs: [] });

    const fetchMock = installFetch(
      () => jsonResponse({ all: "2026-05-02T00:00:00Z" }),
      () => jsonResponse({})
    );

    const result = await performBidirectionalSync("user-1", "token-1");

    expect(result.skipped).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/sync/activities");
  });

  it("pulls only the delta once the snapshot has moved", async () => {
    getDocMock.mockResolvedValue({
      exists: () => true,
      data: () => ({
        activities: { all: "2026-05-02T00:00:00Z" },
        lastSyncAt: null,
      }),
    });
    getDocsMock.mockResolvedValue({ docs: [] });

    const fetchMock = installFetch(
      () => jsonResponse({ all: "2026-05-09T00:00:00Z" }),
      () => jsonResponse({ movies: [], shows: [], anime: [] })
    );

    await performBidirectionalSync("user-1", "token-1");

    const libraryUrl = fetchMock.mock.calls
      .map(call => String(call[0]))
      .find(url => url.includes("/sync/all-items"));

    expect(libraryUrl).toContain(
      `date_from=${encodeURIComponent("2026-05-02T00:00:00Z")}`
    );
  });

  it("merges into an existing row even when its media_id is a string", async () => {
    getDocMock.mockResolvedValue({ exists: () => false, data: () => ({}) });
    getDocsMock.mockResolvedValue({
      docs: [
        {
          id: "legacy-row",
          data: () => ({
            user_id: "user-1",
            media_id: "603",
            media_type: "movie",
            title: "Example Movie",
            poster_path: "",
            backdrop_path: "",
            watch_position: 0,
            duration: 7200,
            episodes_watched: [],
            created_at: "2026-04-01T00:00:00Z",
            last_watched_at: "2026-04-01T00:00:00Z",
            preferred_source: "",
          }),
        },
      ],
    });

    installFetch(
      () => jsonResponse({ all: "2026-05-02T00:00:00Z" }),
      () => jsonResponse({ movies: [COMPLETED_MOVIE], shows: [], anime: [] })
    );

    const result = await performBidirectionalSync("user-1", "token-1");

    expect(result.merged).toBe(1);
    expect(result.imported).toBe(0);

    const mergeCall = setDocMock.mock.calls.find(
      call => call[0] === "watchHistory/legacy-row"
    );
    expect(mergeCall).toBeDefined();
    expect(mergeCall?.[1]).toMatchObject({
      watch_position: 7200,
      duration: 7200,
    });
  });

  it("does not store the activities snapshot when the pull fails", async () => {
    getDocMock.mockResolvedValue({ exists: () => false, data: () => ({}) });
    getDocsMock.mockResolvedValue({ docs: [] });

    installFetch(
      () => jsonResponse({ all: "2026-05-02T00:00:00Z" }),
      () => jsonResponse({ error: "server_error" }, 500)
    );

    const result = await performBidirectionalSync("user-1", "token-1");

    expect(result.errors.length).toBeGreaterThan(0);

    const snapshotWrite = setDocMock.mock.calls.find(
      call =>
        typeof call[0] === "string" &&
        call[0].startsWith("simklSync/") &&
        call[1] &&
        "activities" in (call[1] as Record<string, unknown>)
    );
    expect(snapshotWrite).toBeUndefined();
  });
});
