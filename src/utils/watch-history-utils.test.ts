import { describe, expect, it } from "vitest";
import type { WatchHistoryItem } from "@/contexts/types/watch-history";
import {
  deduplicateWatchHistory,
  filterWatchHistoryDuplicates,
} from "@/utils/watch-history-utils";

const base = (
  overrides: Partial<WatchHistoryItem> & { id: string }
): WatchHistoryItem => ({
  user_id: "user-1",
  media_id: 603,
  media_type: "movie",
  title: "The Matrix",
  poster_path: "/poster.jpg",
  backdrop_path: "/backdrop.jpg",
  overview: "",
  rating: 8,
  watch_position: 0,
  duration: 8160,
  created_at: "2024-01-01T00:00:00.000Z",
  preferred_source: "vidsrc",
  ...overrides,
});

describe("deduplicateWatchHistory", () => {
  it("merges rows whose media_id differs only by type", () => {
    const result = deduplicateWatchHistory([
      base({ id: "native", created_at: "2024-01-01T00:00:00.000Z" }),
      base({
        id: "simkl",
        media_id: "603" as unknown as number,
        created_at: "2024-06-01T00:00:00.000Z",
      }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("simkl");
  });

  it("keeps the most recent movie row", () => {
    const result = deduplicateWatchHistory([
      base({ id: "older", created_at: "2024-01-01T00:00:00.000Z" }),
      base({ id: "newer", created_at: "2024-02-01T00:00:00.000Z" }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("newer");
  });

  it("does not merge different media", () => {
    const result = deduplicateWatchHistory([
      base({ id: "matrix" }),
      base({ id: "other", media_id: 604 }),
    ]);

    expect(result).toHaveLength(2);
  });

  it("drops rows without a parseable created_at", () => {
    const result = deduplicateWatchHistory([
      base({ id: "bad", created_at: "not-a-date" }),
      base({ id: "good" }),
    ]);

    expect(result.map(item => item.id)).toEqual(["good"]);
  });
});

describe("filterWatchHistoryDuplicates", () => {
  it("matches an existing row whose id is a numeric string", () => {
    const existing = base({ id: "native", media_id: 603 });
    const incoming = base({
      id: "simkl",
      media_id: "603" as unknown as number,
      created_at: "2024-06-01T00:00:00.000Z",
    });

    const { items, existingItem } = filterWatchHistoryDuplicates(
      [existing],
      incoming
    );

    expect(existingItem?.id).toBe("native");
    expect(items).toHaveLength(1);
  });

  it("adds a genuinely new movie", () => {
    const { items, existingItem } = filterWatchHistoryDuplicates(
      [base({ id: "matrix" })],
      base({ id: "other", media_id: 604 })
    );

    expect(existingItem).toBeUndefined();
    expect(items).toHaveLength(2);
  });
});
