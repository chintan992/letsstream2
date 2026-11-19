import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import {
  getGenre,
  getGenreIndex,
  getTrending,
  trendingToMediaList,
  SIMKL_MOST_WATCHED_URL,
  SIMKL_TRENDING_RANGES,
  type SimklGenreEntry,
  type SimklTrendingItem,
  type SimklTrendingRange,
  type SimklTrendingType,
} from "@/lib/simkl";
import { Media } from "@/utils/types";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MediaGrid from "@/components/MediaGrid";
import SEO from "@/components/SEO";
import SimklAttribution from "@/components/simkl/SimklAttribution";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ArrowLeft, RefreshCw } from "lucide-react";

type CategoryConfig = {
  mode: "trending" | "genre";
  title: string;
  type: SimklTrendingType;
  mediaType: "movie" | "tv";
  sourceUrl: string;
};

const CATEGORY_CONFIG: Record<string, CategoryConfig> = {
  "trending-movies": {
    mode: "trending",
    title: "Trending Movies on Simkl",
    type: "movies",
    mediaType: "movie",
    sourceUrl: SIMKL_MOST_WATCHED_URL.movie,
  },
  "trending-tv": {
    mode: "trending",
    title: "Trending TV Shows on Simkl",
    type: "tv",
    mediaType: "tv",
    sourceUrl: SIMKL_MOST_WATCHED_URL.tv,
  },
  "trending-anime": {
    mode: "trending",
    title: "Trending Anime on Simkl",
    type: "anime",
    mediaType: "tv",
    sourceUrl: SIMKL_MOST_WATCHED_URL.anime,
  },
  "genre-movies": {
    mode: "genre",
    title: "Movies by Genre on Simkl",
    type: "movies",
    mediaType: "movie",
    sourceUrl: SIMKL_MOST_WATCHED_URL.movie,
  },
  "genre-tv": {
    mode: "genre",
    title: "TV Shows by Genre on Simkl",
    type: "tv",
    mediaType: "tv",
    sourceUrl: SIMKL_MOST_WATCHED_URL.tv,
  },
  "genre-anime": {
    mode: "genre",
    title: "Anime by Genre on Simkl",
    type: "anime",
    mediaType: "tv",
    sourceUrl: SIMKL_MOST_WATCHED_URL.anime,
  },
};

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

const SimklDiscoverList = () => {
  const { category } = useParams<{ category: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const config = category ? CATEGORY_CONFIG[category] : undefined;
  const range = parseRange(searchParams.get("range"));
  const requestedGenre = searchParams.get("genre");

  const [items, setItems] = useState<SimklTrendingItem[]>([]);
  const [genres, setGenres] = useState<SimklGenreEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const activeGenre = useMemo(() => {
    if (config?.mode !== "genre" || genres.length === 0) return undefined;
    return genres.find(entry => entry.slug === requestedGenre) ?? genres[0];
  }, [config?.mode, genres, requestedGenre]);

  useEffect(() => {
    if (!config) return;

    const controller = new AbortController();
    let cancelled = false;

    setIsLoading(true);
    setError(null);

    const load = async () => {
      if (config.mode === "trending") {
        return getTrending(config.type, {
          range,
          signal: controller.signal,
        });
      }

      let available = genres;
      if (available.length === 0) {
        available = await getGenreIndex(config.type, controller.signal);
        if (cancelled) return [];
        setGenres(available);
      }

      const slug =
        available.find(entry => entry.slug === requestedGenre)?.slug ??
        available[0]?.slug;
      if (!slug) return [];

      return getGenre(config.type, slug, controller.signal);
    };

    load()
      .then(next => {
        if (cancelled) return;
        setItems(next);
      })
      .catch(reason => {
        if (cancelled || controller.signal.aborted) return;
        setItems([]);
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not load titles from Simkl."
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
    // `genres` is intentionally excluded: it is warmed inside the effect and
    // re-running on every genre update would refetch the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, range, requestedGenre, reloadToken]);

  const media: Array<Media & { media_id: number }> = useMemo(
    () => (config ? trendingToMediaList(items, config.mediaType) : []),
    [config, items]
  );

  if (category === "recommendations") {
    return <Navigate to="/simkl" replace />;
  }

  if (!config) {
    return (
      <main className="min-h-screen w-full bg-background">
        <SEO
          title="Category Not Found"
          description="The requested Simkl category could not be found."
          noIndex={true}
        />
        <Navbar />
        <div className="container mx-auto px-6 pt-24 text-center">
          <h1 className="text-2xl font-bold text-white">Category not found</h1>
          <Link
            to="/simkl"
            className="mt-4 block text-blue-400 hover:underline"
          >
            Back to Simkl Discover
          </Link>
        </div>
        <Footer />
      </main>
    );
  }

  const handleGenreChange = (slug: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("genre", slug);
    setSearchParams(params, { replace: true });
  };

  const handleRangeChange = (next: SimklTrendingRange) => {
    const params = new URLSearchParams(searchParams);
    if (next === "today") {
      params.delete("range");
    } else {
      params.set("range", next);
    }
    setSearchParams(params, { replace: true });
  };

  return (
    <main className="flex min-h-screen min-h-svh w-full flex-col overflow-x-hidden bg-background">
      <SEO
        title={`${config.title} | Let's Stream`}
        description={`${config.title} — most watched titles ranked by Simkl watchers, updated daily.`}
      />
      <Navbar />

      <div className="flex w-full flex-1 flex-col items-stretch justify-start pt-20">
        <div className="container mx-auto mb-6 px-6 md:px-10 lg:px-16">
          <Breadcrumb className="mb-4">
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink to="/">Home</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink to="/simkl">Simkl</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbPage>{config.title}</BreadcrumbPage>
            </BreadcrumbList>
          </Breadcrumb>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <Link
                  to="/simkl"
                  className="text-white/60 transition-colors hover:text-white"
                  aria-label="Back to Simkl Discover"
                >
                  <ArrowLeft className="h-5 w-5" />
                </Link>
                <h1 className="text-3xl font-bold text-white">
                  {config.title}
                </h1>
              </div>
              <p className="mt-2 text-sm text-white/60">
                {isLoading
                  ? "Loading…"
                  : `${media.length} of ${items.length} titles from Simkl`}
              </p>
            </div>

            {config.mode === "trending" && (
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
            )}
          </div>

          <SimklAttribution href={config.sourceUrl} className="mt-3" />
        </div>

        {config.mode === "genre" && genres.length > 0 && (
          <div className="container mx-auto mb-6 px-6 md:px-10 lg:px-16">
            <div className="flex flex-wrap gap-2">
              {genres.map(entry => (
                <button
                  key={entry.slug}
                  type="button"
                  onClick={() => handleGenreChange(entry.slug)}
                  className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                    activeGenre?.slug === entry.slug
                      ? "border-white/30 bg-white/15 text-white"
                      : "border-white/10 bg-white/5 text-white/60 hover:border-white/20 hover:text-white"
                  }`}
                >
                  {entry.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="container mx-auto px-6 md:px-10 lg:px-16">
          {error && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-red-300">
              <p className="text-sm">Simkl is unavailable right now. {error}</p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setReloadToken(token => token + 1)}
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Retry
              </Button>
            </div>
          )}

          {isLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {Array.from({ length: 18 }).map((_, index) => (
                <Skeleton key={index} className="aspect-[2/3] rounded-lg" />
              ))}
            </div>
          ) : media.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-6 text-center">
              <p className="text-lg font-medium text-white">
                Nothing from Simkl to show here
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm text-white/60">
                {config.mode === "genre"
                  ? "This genre has no titles for the current period."
                  : "The trending list is empty for this period."}
              </p>
              <Link
                to="/simkl"
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90"
              >
                Browse Simkl Discover
              </Link>
            </div>
          ) : (
            <MediaGrid
              media={media as React.ComponentProps<typeof MediaGrid>["media"]}
            />
          )}
        </div>
      </div>

      <Footer />
    </main>
  );
};

export default SimklDiscoverList;
