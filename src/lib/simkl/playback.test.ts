import { describe, expect, it } from "vitest";
import { buildScrobbleBody } from "./playback";

const ids = { tmdb: 603 };

describe("SIMKL scrobble payloads", () => {
  it("sends a movie with clamped progress", () => {
    expect(
      buildScrobbleBody({ mediaType: "movie", title: "The Matrix", ids }, 120)
    ).toEqual({
      movie: { ids, title: "The Matrix" },
      progress: 100,
    });
  });

  it("puts the episode next to the show, not inside it", () => {
    const body = buildScrobbleBody(
      {
        mediaType: "tv",
        title: "Game of Thrones",
        year: 2011,
        ids: { tmdb: 1399 },
        season: 1,
        episode: 2,
      },
      42.456
    );

    expect(body).toEqual({
      show: { ids: { tmdb: 1399 }, title: "Game of Thrones", year: 2011 },
      episode: { season: 1, number: 2 },
      progress: 42.46,
    });
    expect(body).not.toHaveProperty("show.episode");
  });

  it("uses the anime key for anime episodes", () => {
    const body = buildScrobbleBody(
      { mediaType: "anime", ids: { tmdb: 30991 }, season: 1, episode: 3 },
      10
    );
    expect(body).toHaveProperty("anime");
    expect(body).toHaveProperty("episode", { season: 1, number: 3 });
  });

  it("refuses targets SIMKL cannot resolve", () => {
    expect(buildScrobbleBody({ mediaType: "movie", ids: {} }, 10)).toBeNull();
    // A TV row with no episode number cannot be scrobbled.
    expect(buildScrobbleBody({ mediaType: "tv", ids }, 10)).toBeNull();
  });
});
