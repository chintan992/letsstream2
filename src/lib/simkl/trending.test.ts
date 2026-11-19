import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getTrending,
  releaseDateIso,
  trendingItemToMedia,
  trendingToMediaList,
} from "./trending";
import type { SimklTrendingItem } from "./types";

const SHOW: SimklTrendingItem = {
  title: "The Lord of the Rings: The Rings of Power",
  poster: "20/205044139af2dab1a9",
  fanart: "20/205045758db21ba248",
  release_date: "09/01/2022",
  overview: "Epic drama.",
  ids: {
    simkl_id: 1140156,
    slug: "the-lord-of-the-rings-the-rings-of-power",
    tmdb: "84773",
  },
  ratings: {
    simkl: { rating: 7.9, votes: 10 },
    imdb: { rating: 6.9, votes: 99 },
  },
};

describe("SIMKL trending mapping", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("turns a quoted tmdb id into the numeric id the app uses", () => {
    const media = trendingItemToMedia(SHOW, "tv");

    expect(media).not.toBeNull();
    expect(media?.id).toBe(84773);
    expect(media?.media_id).toBe(84773);
    expect(media?.media_type).toBe("tv");
    expect(media?.release_date).toBe("2022-09-01");
    expect(media?.vote_average).toBe(7.9);
    expect(media?.custom_poster_url).toContain("wsrv.nl");
    expect(media?.custom_poster_url).toContain("_m.webp");
  });

  it("drops rows without a title or a tmdb id", () => {
    expect(trendingItemToMedia({ ...SHOW, title: "  " }, "tv")).toBeNull();
    expect(
      trendingItemToMedia({ ...SHOW, ids: { simkl_id: 1 } }, "tv")
    ).toBeNull();
  });

  it("de-duplicates and preserves order", () => {
    const list = trendingToMediaList(
      [SHOW, { ...SHOW }, { ...SHOW, ids: { simkl_id: 2 } }],
      "tv"
    );
    expect(list.map(entry => entry.id)).toEqual([84773]);
  });

  it("parses SIMKL's MM/DD/YYYY release dates", () => {
    expect(releaseDateIso("03/26/2026")).toBe("2026-03-26");
    expect(releaseDateIso("2026-03-26T00:00:00Z")).toBe("2026-03-26");
    expect(releaseDateIso("")).toBeUndefined();
    expect(releaseDateIso("not a date")).toBeUndefined();
  });

  it("fetches the free data.simkl.in file with the required app params", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([SHOW]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const items = await getTrending("tv", { range: "week", size: 500 });

    expect(items).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain(
      "https://data.simkl.in/discover/trending/tv/week_500.json"
    );
    expect(String(url)).toContain("client_id=");
    expect(String(url)).toContain("app-name=lets-stream");
    expect(String(url)).toContain("app-version=");
    // data.simkl.in rejects non-safelisted headers in its CORS preflight, so
    // sending `simkl-api-key` there breaks the request in a real browser.
    expect(init.headers["simkl-api-key"]).toBeUndefined();
  });

  it("propagates upstream failures instead of returning an empty list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "url_failed", code: 404 }), {
          status: 404,
        })
      )
    );

    await expect(
      getTrending("anime", { range: "month", size: 100 })
    ).rejects.toThrow(/url_failed|404/);
  });
});
