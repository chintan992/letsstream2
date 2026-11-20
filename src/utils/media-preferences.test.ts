import { describe, expect, it } from "vitest";
import {
  calculatePreferenceScore,
  isWithinPeriod,
  periodCutoff,
} from "@/utils/media-preferences";
import type { MediaPreferenceStats } from "@/utils/media-preferences";

const empty: MediaPreferenceStats = {
  movies: { total: 0, favorited: 0, watched: 0, completed: 0, avgWatchTime: 0 },
  tv: { total: 0, favorited: 0, watched: 0, completed: 0, avgWatchTime: 0 },
};

describe("calculatePreferenceScore", () => {
  it("reports balanced for an account with no data", () => {
    // Previously 0/0 produced NaN and always fell through to "tv".
    expect(calculatePreferenceScore(empty)).toBe("balanced");
  });

  it("does not divide by zero when only one side has data", () => {
    expect(
      calculatePreferenceScore({
        ...empty,
        movies: { ...empty.movies, total: 4, watched: 4, completed: 4 },
      })
    ).toBe("movie");
  });

  it("returns the stronger side when the gap passes the threshold", () => {
    // The score is a completion/favourite ratio, not a raw count: 1.0 vs 2.5.
    expect(
      calculatePreferenceScore({
        movies: { ...empty.movies, total: 10, watched: 10, completed: 0 },
        tv: { ...empty.tv, total: 10, watched: 10, completed: 10 },
      })
    ).toBe("tv");
  });

  it("stays balanced inside the 20% band", () => {
    expect(
      calculatePreferenceScore({
        movies: { ...empty.movies, total: 10, watched: 10, completed: 2 },
        tv: { ...empty.tv, total: 10, watched: 10, completed: 3 },
      })
    ).toBe("balanced");
  });
});

describe("isWithinPeriod", () => {
  const now = Date.now();

  it("keeps everything for an unbounded period", () => {
    expect(isWithinPeriod("1999-01-01T00:00:00.000Z", null)).toBe(true);
  });

  it("drops entries older than the cutoff", () => {
    expect(
      isWithinPeriod(
        new Date(now - 20 * 86_400_000).toISOString(),
        periodCutoff("week")
      )
    ).toBe(false);
  });

  it("keeps recent entries and undated entries", () => {
    expect(
      isWithinPeriod(
        new Date(now - 3_600_000).toISOString(),
        periodCutoff("week")
      )
    ).toBe(true);
    expect(isWithinPeriod(undefined, periodCutoff("week"))).toBe(true);
    expect(isWithinPeriod("not-a-date", periodCutoff("month"))).toBe(true);
  });
});
