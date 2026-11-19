import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  getTrending,
  trendingToMediaList,
  SIMKL_MOST_WATCHED_URL,
  SIMKL_TRENDING_RANGES,
  type SimklTrendingRange,
  type SimklTrendingType,
} from "@/lib/simkl";
import { Media } from "@/utils/types";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import ContentRow from "@/components/ContentRow";
import SimklAttribution from "@/components/simkl/SimklAttribution";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ChevronRight, RefreshCw } from "lucide-react";

interface DiscoverRow {
  type: SimklTrendingType;
  mediaType: "movie" | "tv";
  /** Attribution rule: "Trending" and "Simkl" must appear together. */
  title: string;
  category: string;
  sourceUrl: string;
}

const ROWS: DiscoverRow[] = [
  {
    type: "movies",
    mediaType: "movie",
    title: "Trending Movies on Simkl",
    category: "trending-movies",
    sourceUrl: SIMKL_MOST_WATCHED_URL.movie,
  },
  {
    type: "tv",
    mediaType: "tv",
    title: "Trending TV Shows on Simkl",
    category: "trending-tv",
    sourceUrl: SIMKL_MOST_WATCHED_URL.tv,
  },
  {
    type: "anime",
    mediaType: "tv",
    title: "Trending Anime on Simkl",
    category: "trending-anime",
    sourceUrl: SIMKL_MOST_WATCHED_URL.anime,
  },
];

const GENRE_LINKS = [
  { category: "genre-movies", label: "Movies by genre" },
  { category: "genre-tv", label: "TV by genre" },
  { category: "genre-anime", label: "Anime by genre" },
];

const RANGE_LABELS: Record<SimklTrendingRange, string> = {
  today: "Today",
  week: "This Week",
  month: "This Month",
};

function parseRange(value: string | null): SimklTrendingRange {
  return SIMKL_TRENDING_RANGES.includes(value as SimklTrendingRange)
    ? (value as SimklTrendingRange)
    : "today";
}

type Rows = Record<SimklTrendingType, Media[]>;

const EMPTY_ROWS: Rows = { movies: [], tv: [], anime: [] };

const SimklDiscover = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const range = parseRange(searchParams.get("range"));

  const [rows, setRows] = useState<Rows>(EMPTY_ROWS);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    setIsLoading(true);
    setError(null);

    Promise.all(
      ROWS.map(row =>
        getTrending(row.type, { range, signal: controller.signal })
      )
    )
      .then(([movies, tv, anime]) => {
        if (cancelled) return;
        setRows({
          movies: trendingToMediaList(movies, "movie"),
          tv: trendingToMediaList(tv, "tv"),
          anime: trendingToMediaList(anime, "tv"),
        });
      })
      .catch(reason => {
        if (cancelled || controller.signal.aborted) return;
        setRows(EMPTY_ROWS);
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not load trending titles from Simkl."
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [range, reloadToken]);

  const handleRangeChange = (next: SimklTrendingRange) => {
    const params = new URLSearchParams(searchParams);
    if (next === "today") {
      params.delete("range");
    } else {
      params.set("range", next);
    }
    setSearchParams(params, { replace: true });
  };

  const visibleRows = ROWS.filter(
    row => isLoading || rows[row.type].length > 0
  );

  return (
    <main className="flex min-h-screen min-h-svh w-full flex-col overflow-x-hidden bg-background">
      <SEO
        title="Simkl Discover — Trending Movies, TV & Anime | Let's Stream"
        description="Trending movies, TV shows and anime from Simkl, updated hourly, plus genre browsing powered by Simkl's Most Watched lists."
        keywords="simkl discover, trending movies, trending anime, tv shows, most watched"
      />
      <Navbar />

      <div className="flex w-full flex-1 flex-col items-stretch justify-start pt-20">
        <div className="container mx-auto mb-6 px-6 md:px-10 lg:px-16">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-white">Simkl Discover</h1>
              <p className="mt-1 text-sm text-white/60">
                Most watched on Simkl — refreshed hourly, no account needed.
              </p>
            </div>

            <div
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-1"
              role="tablist"
              aria-label="Trending period"
            >
              {SIMKL_TRENDING_RANGES.map(value => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={range === value}
                  onClick={() => handleRangeChange(value)}
                  className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                    range === value
                      ? "bg-white/15 text-white"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  {RANGE_LABELS[value]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="container mx-auto mb-6 px-6 md:px-10 lg:px-16">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-red-300">
              <p className="text-sm">
                Simkl trending is unavailable right now. {error}
              </p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setReloadToken(token => token + 1)}
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Retry
              </Button>
            </div>
          </div>
        )}

        <div className="container mx-auto px-6 md:px-10 lg:px-16">
          {isLoading &&
            ROWS.map(row => (
              <div key={row.type} className="mb-8">
                <Skeleton className="mb-4 h-6 w-56" />
                <div className="flex gap-4 overflow-hidden">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <Skeleton
                      key={index}
                      className="h-48 w-32 flex-shrink-0 rounded-lg"
                    />
                  ))}
                </div>
              </div>
            ))}

          {!isLoading && !error && visibleRows.length === 0 && (
            <div className="rounded-xl border border-white/10 bg-white/5 p-6 text-center">
              <p className="text-lg font-medium text-white">
                Simkl has no trending titles for this period
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm text-white/60">
                Try a different period, or browse the catalogue directly.
              </p>
              <Link
                to="/movie"
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90"
              >
                Browse movies
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          )}

          {!isLoading &&
            visibleRows.map(row => (
              <div key={row.type} className="mb-8">
                <ContentRow
                  title={row.title}
                  media={rows[row.type]}
                  rowId={`simkl-${row.type}-${range}`}
                />
                <div className="mt-1 flex items-center justify-between px-1">
                  <SimklAttribution href={row.sourceUrl} />
                  <Link
                    to={`/simkl/${row.category}?range=${range}`}
                    className="flex items-center gap-1 text-sm text-white/60 transition-colors hover:text-white"
                  >
                    View all
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ))}

          <div className="mb-10 mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm text-white/50">Browse by genre:</span>
            {GENRE_LINKS.map(link => (
              <Link
                key={link.category}
                to={`/simkl/${link.category}`}
                className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white/70 transition-colors hover:border-white/20 hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <Footer />
    </main>
  );
};

export default SimklDiscover;
