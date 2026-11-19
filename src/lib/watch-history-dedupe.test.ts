import { describe, expect, it, vi, beforeEach } from "vitest";
import type { WatchHistoryItem } from "@/contexts/types/watch-history";
import {
  dedupeWatchHistory,
  markHistoryDedupeComplete,
  planWatchHistoryDedupe,
  shouldRunHistoryDedupe,
} from "@/lib/watch-history-dedupe";
import { doc, getDocs, writeBatch } from "firebase/firestore";

const base = (
  overrides: Partial<WatchHistoryItem> & { id: string }
): WatchHistoryItem => ({
  user_id: "user-1",
  media_id: 603,
  media_type: "movie",
  title: "The Matrix",
  poster_path: "/poster.jpg",
  backdrop_path: "/backdrop.jpg",
  watch_position: 0,
  duration: 8160,
  created_at: "2024-01-01T00:00:00.000Z",
  preferred_source: "vidsrc",
  ...overrides,
});

describe("planWatchHistoryDedupe", () => {
  it("groups rows whose media_id differs only by type", () => {
    const plan = planWatchHistoryDedupe([
      base({ id: "native", media_id: 603 }),
      base({
        id: "simkl",
        // SIMKL returns external ids as strings
        media_id: "603" as unknown as number,
        last_watched_at: "2024-06-01T00:00:00.000Z",
      }),
    ]);

    expect(plan).toHaveLength(1);
    expect(plan[0].duplicates.map(item => item.id)).toEqual(["native"]);
    expect(plan[0].canonical.id).toBe("simkl");
    expect(plan[0].merged.media_id).toBe(603);
    expect(typeof plan[0].merged.media_id).toBe("number");
  });

  it("keeps the most recent row as canonical and merges timestamps", () => {
    const plan = planWatchHistoryDedupe([
      base({
        id: "older",
        media_id: 603,
        created_at: "2024-01-01T00:00:00.000Z",
        last_watched_at: "2024-01-02T00:00:00.000Z",
        watch_position: 100,
      }),
      base({
        id: "newer",
        media_id: 603,
        created_at: "2023-12-01T00:00:00.000Z",
        last_watched_at: "2024-08-01T00:00:00.000Z",
        watch_position: 4000,
      }),
    ]);

    expect(plan[0].canonical.id).toBe("newer");
    expect(plan[0].merged.last_watched_at).toBe("2024-08-01T00:00:00.000Z");
    // earliest created_at wins, so "added at" is not lost
    expect(plan[0].merged.created_at).toBe("2023-12-01T00:00:00.000Z");
    // furthest playback for movies
    expect(plan[0].merged.watch_position).toBe(4000);
  });

  it("unions watched episodes when a TV show is split across rows", () => {
    const plan = planWatchHistoryDedupe([
      base({
        id: "show-a",
        media_id: 1399,
        media_type: "tv",
        season: 1,
        episode: 2,
        last_watched_at: "2024-05-01T00:00:00.000Z",
        episodes_watched: [
          {
            season: 1,
            episode: 1,
            watch_position: 3000,
            duration: 3600,
            watched_at: "2024-04-01T00:00:00.000Z",
          },
          {
            season: 1,
            episode: 2,
            watch_position: 3500,
            duration: 3600,
            watched_at: "2024-05-01T00:00:00.000Z",
          },
        ],
      }),
      base({
        id: "show-b",
        media_id: "1399" as unknown as number,
        media_type: "tv",
        season: 1,
        episode: 3,
        last_watched_at: "2024-06-01T00:00:00.000Z",
        episodes_watched: [
          {
            season: 1,
            episode: 3,
            watch_position: 100,
            duration: 3600,
            watched_at: "2024-06-01T00:00:00.000Z",
          },
        ],
      }),
    ]);

    expect(plan[0].merged.episodes_watched?.map(e => e.episode)).toEqual([
      1, 2, 3,
    ]);
    expect(plan[0].merged.season).toBe(1);
    expect(plan[0].merged.episode).toBe(3);
    expect(plan[0].merged.media_id).toBe(1399);
  });

  it("never groups different titles or different media types", () => {
    const plan = planWatchHistoryDedupe([
      base({ id: "a", media_id: 603 }),
      base({ id: "b", media_id: 604 }),
      base({ id: "c", media_id: 603, media_type: "tv" }),
    ]);

    expect(plan).toHaveLength(0);
  });

  it("leaves rows with unusable ids untouched", () => {
    const plan = planWatchHistoryDedupe([
      base({ id: "a", media_id: Number.NaN }),
      base({ id: "b", media_id: Number.NaN }),
      base({ id: "c", media_id: 0 }),
      base({ id: "d", media_id: 0 }),
      base({ id: "e", media_id: undefined as unknown as number }),
    ]);

    expect(plan).toHaveLength(0);
  });

  it("renumbers a lone row whose media_id is a string, without deleting it", () => {
    const plan = planWatchHistoryDedupe([
      base({ id: "only", media_id: "603" as unknown as number }),
    ]);

    expect(plan).toHaveLength(1);
    expect(plan[0].duplicates).toEqual([]);
    expect(plan[0].merged.media_id).toBe(603);
  });

  it("returns nothing when there are no duplicates", () => {
    expect(
      planWatchHistoryDedupe([
        base({ id: "a", media_id: 1 }),
        base({ id: "b", media_id: 2 }),
      ])
    ).toEqual([]);
  });
});

describe("dedupeWatchHistory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(doc).mockImplementation(((
      _db: unknown,
      _collection: string,
      id: string
    ) => ({
      id,
      path: `watchHistory/${id}`,
    })) as never);
  });

  it("writes the merged row before deleting the duplicates", async () => {
    vi.mocked(getDocs).mockResolvedValueOnce({
      docs: [
        { id: "native", data: () => base({ id: "native" }) },
        {
          id: "simkl",
          data: () =>
            base({
              id: "simkl",
              media_id: "603" as unknown as number,
              last_watched_at: "2024-09-01T00:00:00.000Z",
            }),
        },
      ],
    } as never);

    const result = await dedupeWatchHistory("user-1");

    expect(result).toEqual({ groups: 1, merged: 1, deleted: 1 });

    const batch = vi.mocked(writeBatch).mock.results[0].value;
    expect(batch.set).toHaveBeenCalledTimes(1);
    expect(batch.set.mock.calls[0][1].media_id).toBe(603);
    expect(batch.delete).toHaveBeenCalledTimes(1);
    expect(batch.delete.mock.calls[0][0].id).toBe("native");
    expect(batch.commit).toHaveBeenCalledTimes(1);

    // merged document is queued before the delete
    const setOrder = batch.set.mock.invocationCallOrder[0];
    const deleteOrder = batch.delete.mock.invocationCallOrder[0];
    expect(setOrder).toBeLessThan(deleteOrder);
  });

  it("does not write anything when every row is already clean", async () => {
    vi.mocked(getDocs).mockResolvedValueOnce({
      docs: [
        { id: "one", data: () => base({ id: "one", media_id: 1 }) },
        { id: "two", data: () => base({ id: "two", media_id: 2 }) },
      ],
    } as never);

    await expect(dedupeWatchHistory("user-1")).resolves.toEqual({
      groups: 0,
      merged: 0,
      deleted: 0,
    });
    expect(writeBatch).not.toHaveBeenCalled();
  });
});

describe("dedupe run guard", () => {
  it("only runs once per user", () => {
    const userId = `guard-${Math.random()}`;
    expect(shouldRunHistoryDedupe(userId)).toBe(true);
    markHistoryDedupeComplete(userId);
    expect(shouldRunHistoryDedupe(userId)).toBe(false);
  });

  it("is scoped per user", () => {
    markHistoryDedupeComplete("user-a");
    expect(shouldRunHistoryDedupe("user-b")).toBe(true);
  });
});
