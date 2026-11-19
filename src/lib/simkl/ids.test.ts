import { describe, expect, it } from "vitest";
import { mediaKey, normalizeSimklIds, simklWebUrl, toRecordId } from "./ids";

describe("SIMKL id normalisation", () => {
  it("accepts the quoted strings SIMKL returns", () => {
    expect(toRecordId("1771")).toBe(1771);
    expect(toRecordId(" 42 ")).toBe(42);
    expect(toRecordId(1771)).toBe(1771);
  });

  it("rejects values that cannot be used as ids", () => {
    expect(toRecordId(undefined)).toBeUndefined();
    expect(toRecordId(null)).toBeUndefined();
    expect(toRecordId("")).toBeUndefined();
    expect(toRecordId("tt0458339")).toBeUndefined();
    expect(toRecordId(0)).toBeUndefined();
    expect(toRecordId(-5)).toBeUndefined();
    expect(toRecordId(1.5)).toBeUndefined();
  });

  it("normalises a raw ids block", () => {
    expect(
      normalizeSimklIds({
        simkl: 55328,
        tmdb: "1771",
        tvdb: "275",
        imdb: "tt0458339",
        slug: "captain-america",
      })
    ).toEqual({
      simkl: 55328,
      tmdb: 1771,
      tvdb: 275,
      imdb: "tt0458339",
      slug: "captain-america",
    });
  });

  it("reads simkl_id from the discover/trending surfaces", () => {
    expect(normalizeSimklIds({ simkl_id: 2026529 }).simkl).toBe(2026529);
  });

  it("builds the same key for numeric and string media ids", () => {
    expect(mediaKey("tv", "1771")).toBe("tv_1771");
    expect(mediaKey("tv", 1771)).toBe("tv_1771");
    expect(mediaKey("movie", 1771)).toBe("movie_1771");
    expect(mediaKey("movie", "nope")).toBeNull();
  });

  it("builds canonical simkl.com links", () => {
    expect(simklWebUrl("tv", "17465", "game-of-thrones")).toBe(
      "https://simkl.com/tv/17465/game-of-thrones"
    );
    expect(simklWebUrl("movie", 1771)).toBe("https://simkl.com/movies/1771");
    expect(simklWebUrl("anime", undefined)).toBeUndefined();
  });
});
