import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Play, X } from "lucide-react";
import { useState, useEffect } from "react";
import { useScrollRestoration } from "@/hooks";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ContentRow from "@/components/ContentRow";
import Navbar from "@/components/Navbar";
import ReviewSection from "@/components/ReviewSection";
import { TVShowHeader } from "@/components/tv/TVShowHeader";
import { TVShowEpisodes } from "@/components/tv/TVShowEpisodes";
import { TVShowAbout } from "@/components/tv/TVShowAbout";
import { TVShowCast } from "@/components/tv/TVShowCast";
import { TVShowCreators } from "@/components/tv/TVShowCreators";
import { TVShowImages } from "@/components/tv/TVShowImages";
import { TVShowKeywords } from "@/components/tv/TVShowKeywords";
import { TVShowNetworks } from "@/components/tv/TVShowNetworks";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTVDetails } from "@/hooks/use-tv-details";
import { TVDownloadSection } from "@/components/tv/TVDownloadSection";
import { useAuth } from "@/hooks";
import { useHaptic } from "@/hooks/useHaptic";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

type TabType =
  | "episodes"
  | "about"
  | "cast"
  | "reviews"
  | "downloads"
  | "creators"
  | "images"
  | "keywords"
  | "networks";

const TVDetailsPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [activeTab, setActiveTab] = useState<TabType>("episodes");
  const [isTrailerPlaying, setIsTrailerPlaying] = useState(false);
  const [isContentHydrated, setIsContentHydrated] = useState(false);
  const [lastWatchedState, setLastWatchedState] = useState<{
    episode: {
      season: number;
      episode: number;
      progress: number;
      episodeTitle: string;
      episodeThumbnail: string | null;
      timeRemaining: number;
      watchPosition: number;
      duration: number;
    } | null;
    isLoading: boolean;
  }>({ episode: null, isLoading: false });
  const { episode: lastWatchedEpisode, isLoading: isLastWatchedLoading } =
    lastWatchedState;
  const { user } = useAuth();
  const { triggerHaptic } = useHaptic();

  const {
    tvShow,
    episodes,
    selectedSeason,
    setSelectedSeason,
    isLoading,
    error,
    recommendations,
    cast,
    trailerKey,
    isFavorite,
    isInMyWatchlist,
    handlePlayEpisode,
    handleToggleFavorite,
    handleToggleWatchlist,
    getLastWatchedEpisode,
    reload,
    creators,
    images,
    keywords,
    networks,
  } = useTVDetails(id);

  // Tab-aware scroll restoration with hydration tracking
  useScrollRestoration({
    storageKey: `scroll-tv-details-${activeTab}${activeTab === "episodes" ? "-s" + selectedSeason : ""}`,
    enabled: isContentHydrated,
  });

  // Fetch last watched episode when tvShow changes
  useEffect(() => {
    let isOutdated = false;

    const fetchLastWatched = async () => {
      if (!tvShow?.id) return;

      setLastWatchedState({ episode: null, isLoading: true });

      try {
        const result = await getLastWatchedEpisode();
        if (!isOutdated) {
          setLastWatchedState({ episode: result, isLoading: false });
        }
      } catch (error) {
        console.error("Error fetching last watched episode:", error);
        if (!isOutdated) {
          setLastWatchedState({ episode: null, isLoading: false });
        }
      }
    };

    if (tvShow?.id) {
      fetchLastWatched();
    }

    return () => {
      isOutdated = true;
    };
  }, [tvShow?.id, getLastWatchedEpisode]);

  // Handle hydration tracking for different tabs
  useEffect(() => {
    let isCancelled = false;
    let timeoutId: NodeJS.Timeout;

    const checkHydration = async () => {
      if (isCancelled) return;

      // Fast path for episode and cast to immediately hydrate when populated
      if (activeTab === "episodes" && episodes && episodes.length > 0) {
        setIsContentHydrated(true);
        return;
      }
      if (activeTab === "cast" && cast && cast.length > 0) {
        setIsContentHydrated(true);
        return;
      }

      timeoutId = setTimeout(() => {
        if (isCancelled) return;
        let hydrated = false;
        switch (activeTab) {
          case "episodes":
            hydrated = !!(episodes && episodes.length > 0);
            break;
          case "about":
            hydrated = !!tvShow;
            break;
          case "cast":
            hydrated = !!(tvShow && cast && cast.length > 0);
            break;
          case "reviews":
          case "downloads":
            hydrated = true;
            break;
          default:
            hydrated = true;
        }

        setIsContentHydrated(hydrated);
      }, 100);
    };

    checkHydration();

    return () => {
      isCancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [activeTab, selectedSeason, tvShow, episodes, cast]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="animate-pulse-slow font-medium text-white">
          Loading...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background">
        <SEO
          title="TV Show Not Found"
          description="The requested TV show could not be found on Let's Stream."
          noIndex={true}
        />
        <h1 className="mb-4 text-2xl text-white">{error}</h1>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {error !== "TV show not found" && (
            <Button onClick={reload}>Try again</Button>
          )}
          <Button onClick={() => navigate("/")} variant="outline">
            Return to Home
          </Button>
        </div>
      </div>
    );
  }

  if (!tvShow) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background">
        <SEO
          title="TV Show Not Found"
          description="The requested TV show could not be found on Let's Stream."
          noIndex={true}
        />
        <h1 className="mb-4 text-2xl text-white">TV Show not found</h1>
        <Button onClick={() => navigate("/")} variant="outline">
          Return to Home
        </Button>
      </div>
    );
  }

  const tvSchema = {
    "@context": "https://schema.org",
    "@type": "TVSeries",
    name: tvShow.name,
    description: tvShow.overview,
    image: tvShow.poster_path
      ? `https://image.tmdb.org/t/p/w500${tvShow.poster_path}`
      : undefined,
    numberOfSeasons: tvShow.number_of_seasons,
    numberOfEpisodes: tvShow.number_of_episodes,
    datePublished: tvShow.first_air_date,
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: tvShow.vote_average,
      bestRating: "10",
      worstRating: "1",
      ratingCount: tvShow.vote_count,
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://letsstream.chintan992.dev/",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "TV Shows",
        item: "https://letsstream.chintan992.dev/tv",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: tvShow.name,
        item: `https://letsstream.chintan992.dev/tv/${tvShow.id}`,
      },
    ],
  };

  return (
    <main className="min-h-screen bg-background">
      <SEO
        title={tvShow.name}
        description={tvShow.overview}
        image={
          tvShow.backdrop_path
            ? `https://image.tmdb.org/t/p/w1280${tvShow.backdrop_path}`
            : undefined
        }
        imageWidth="1280"
        imageHeight="720"
        type="video.tv_show"
        schema={[tvSchema, breadcrumbSchema]}
      />
      <Navbar />

      <div className="relative">
        <button
          onClick={() => navigate(-1)}
          className="absolute left-6 top-20 z-10 hidden rounded-full bg-black/30 p-2 text-white transition-colors hover:bg-black/50 md:block"
          aria-label="Go back"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        {!isMobile && trailerKey && !isTrailerPlaying && (
          <button
            onClick={() => setIsTrailerPlaying(true)}
            className="absolute right-6 top-20 z-10 inline-flex items-center gap-2 rounded-full bg-black/40 px-4 py-2 text-sm font-medium text-white backdrop-blur transition-colors hover:bg-black/60"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Watch Trailer
          </button>
        )}

        {/* The trailer only loads on request, so the artwork and the show
            details stay readable instead of competing with a muted video. */}
        {!isMobile && trailerKey && isTrailerPlaying && (
          <div className="absolute inset-0 z-20 bg-black">
            <iframe
              className="h-full w-full"
              title={`Trailer for ${tvShow.name}`}
              src={`https://www.youtube.com/embed/${trailerKey}?autoplay=1&mute=1&controls=1&modestbranding=1&rel=0`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
            <button
              onClick={() => setIsTrailerPlaying(false)}
              className="absolute right-4 top-20 z-30 rounded-full bg-black/70 p-2 text-white transition-colors hover:bg-black/90"
              aria-label="Close trailer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        <TVShowHeader
          tvShow={tvShow}
          isFavorite={isFavorite}
          isInWatchlist={isInMyWatchlist}
          onToggleFavorite={handleToggleFavorite}
          onToggleWatchlist={handleToggleWatchlist}
          onPlayEpisode={handlePlayEpisode}
          lastWatchedEpisode={lastWatchedEpisode}
          isLastWatchedLoading={isLastWatchedLoading}
        />
      </div>

      <div className="mx-auto max-w-6xl px-4 py-8">
        <Breadcrumb className="mb-6">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink to="/">Home</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink to="/tv">TV Shows</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{tvShow.name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <Tabs
          value={activeTab}
          onValueChange={value => {
            triggerHaptic();
            setActiveTab(value as TabType);
          }}
        >
          <TabsList className="mb-6 h-auto w-full justify-start gap-1 overflow-x-auto rounded-none border-b border-white/10 bg-transparent p-0">
            <TabsTrigger
              value="episodes"
              className="rounded-lg px-5 py-3 data-[state=active]:bg-accent data-[state=active]:text-white data-[state=active]:shadow-lg"
            >
              Episodes
            </TabsTrigger>
            <TabsTrigger
              value="about"
              className="rounded-lg px-5 py-3 data-[state=active]:bg-accent data-[state=active]:text-white data-[state=active]:shadow-lg"
            >
              About
            </TabsTrigger>
            <TabsTrigger
              value="cast"
              className="rounded-lg px-5 py-3 data-[state=active]:bg-accent data-[state=active]:text-white data-[state=active]:shadow-lg"
            >
              Cast
            </TabsTrigger>
            <TabsTrigger
              value="creators"
              className="rounded-lg px-5 py-3 data-[state=active]:bg-accent data-[state=active]:text-white data-[state=active]:shadow-lg"
            >
              Creators
            </TabsTrigger>
            <TabsTrigger
              value="reviews"
              className="rounded-lg px-5 py-3 data-[state=active]:bg-accent data-[state=active]:text-white data-[state=active]:shadow-lg"
            >
              Reviews
            </TabsTrigger>
            <TabsTrigger
              value="keywords"
              className="rounded-lg px-5 py-3 data-[state=active]:bg-accent data-[state=active]:text-white data-[state=active]:shadow-lg"
            >
              Keywords
            </TabsTrigger>
            <TabsTrigger
              value="networks"
              className="rounded-lg px-5 py-3 data-[state=active]:bg-accent data-[state=active]:text-white data-[state=active]:shadow-lg"
            >
              Networks
            </TabsTrigger>
            <TabsTrigger
              value="images"
              className="rounded-lg px-5 py-3 data-[state=active]:bg-accent data-[state=active]:text-white data-[state=active]:shadow-lg"
            >
              Images
            </TabsTrigger>
            {user && (
              <TabsTrigger
                value="downloads"
                className="rounded-lg px-5 py-3 data-[state=active]:bg-accent data-[state=active]:text-white data-[state=active]:shadow-lg"
              >
                Downloads
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="episodes">
            <TVShowEpisodes
              seasons={tvShow.seasons}
              episodes={episodes}
              selectedSeason={selectedSeason}
              onSeasonChange={setSelectedSeason}
              onPlayEpisode={handlePlayEpisode}
            />
          </TabsContent>

          <TabsContent value="about">
            <TVShowAbout tvShow={tvShow} />
          </TabsContent>

          <TabsContent value="cast">
            <TVShowCast cast={cast} />
          </TabsContent>

          <TabsContent value="creators">
            <TVShowCreators creators={creators} />
          </TabsContent>

          <TabsContent value="reviews">
            <div className="mb-8">
              <h2 className="mb-6 text-2xl font-bold text-white">
                User Reviews
              </h2>
              <ReviewSection mediaId={parseInt(id!, 10)} mediaType="tv" />
            </div>
          </TabsContent>

          <TabsContent value="keywords">
            <TVShowKeywords keywords={keywords} />
          </TabsContent>

          <TabsContent value="networks">
            <TVShowNetworks networks={networks} />
          </TabsContent>

          <TabsContent value="images">
            <TVShowImages
              images={images}
              tvShowName={tvShow?.name || "TV Show"}
            />
          </TabsContent>

          {user && (
            <TabsContent value="downloads">
              <div className="mb-8">
                <h2 className="mb-6 text-2xl font-bold text-white">
                  Download Episodes
                </h2>
                <TVDownloadSection
                  tvShowName={tvShow.name}
                  tmdbId={tvShow.id}
                  seasons={tvShow.seasons}
                  selectedSeason={selectedSeason}
                  onSeasonChange={setSelectedSeason}
                  episodesBySeason={Object.fromEntries(
                    tvShow.seasons.map(season => [
                      season.season_number,
                      (episodes || []).filter(
                        ep => ep.season_number === season.season_number
                      ),
                    ])
                  )}
                />
              </div>
            </TabsContent>
          )}
        </Tabs>
      </div>

      {recommendations.length > 0 && (
        <ContentRow title="More Like This" media={recommendations} />
      )}
    </main>
  );
};

export default TVDetailsPage;
