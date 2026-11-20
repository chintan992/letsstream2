import { useParams, useSearchParams } from "react-router-dom";
import { ChevronUp } from "lucide-react";
import { MovieDetails, TVDetails } from "@/utils/types";
import { m } from "motion/react";
import { useState } from "react";
import { useScrollRestoration } from "@/hooks";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { getImageUrl } from "@/utils/services/tmdb";
import { backdropSizes } from "@/utils/api";
import { Button } from "@/components/ui/button";
import SEO from "@/components/SEO";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import Navbar from "@/components/Navbar";
import { VideoPlayer } from "@/components/player/VideoPlayer";
import VideoSourceSelector from "@/components/player/VideoSourceSelector";
import EpisodeNavigation from "@/components/player/EpisodeNavigation";
import EpisodeSidebar from "@/components/player/EpisodeSidebar";
import MediaActions from "@/components/player/MediaActions";
import { useMediaPlayer } from "@/hooks/use-media-player";
import { useAuth } from "@/hooks";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { useIsMobile } from "@/hooks/use-mobile";
import NotFound from "@/pages/NotFound";

const Player = () => {
  const { id, season, episode, type } = useParams<{
    id: string;
    season?: string;
    episode?: string;
    type: string;
  }>();

  // Derive storage key based on media type and id
  const scrollStorageKey =
    type === "tv" && season
      ? `scroll-player-tv-${id}-${season}`
      : `scroll-player-movie-${id}`;

  useScrollRestoration({ storageKey: scrollStorageKey, enabled: true });
  const [isEpisodeSidebarOpen, setIsEpisodeSidebarOpen] = useState(false);
  const isMobile = useIsMobile();

  // Continue Watching links here with `?t=<seconds>`; clamp to something
  // sane so a hand-edited URL cannot seek into nonsense.
  const [searchParams] = useSearchParams();
  const resumeAt = (() => {
    const raw = Number(searchParams.get("t"));
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  })();

  const {
    title,
    mediaType,
    mediaDetails,
    episodes,
    currentEpisodeIndex,
    isLoading,
    isPlayerLoaded,
    iframeUrl,
    selectedSource,
    isFavorite,
    isInMyWatchlist,
    hasNextSeason,
    nextSeasonNumber,
    nextSeasonHasEpisodes,
    handleSourceChange,
    goToDetails,
    goToNextEpisode,
    goToPreviousEpisode,
    toggleFavorite,
    toggleWatchlist,
    handlePlayerLoaded,
    handlePlayerError,
    goBack,
    handleProgress,
    // StreamFlix API source state
    isApiSource,
    streamLinks,
    apiLoading,
    apiError,
    videoSources,
  } = useMediaPlayer(id, season, episode, type);

  const posterUrl = mediaDetails
    ? (getImageUrl(mediaDetails.backdrop_path, backdropSizes.large) ??
      undefined)
    : undefined;

  const isTv = mediaType === "tv";
  const episodeSidebarProps = {
    episodes,
    currentEpisodeIndex,
    showId: id ? parseInt(id, 10) : 0,
    season: season ? parseInt(season, 10) : 1,
    seasons: (mediaDetails as TVDetails)?.seasons || [],
  };

  // Keyboard shortcuts: left/right arrows change episode, B back, F favorite, W watchlist
  useKeyboardShortcuts([
    ...(isTv
      ? [
          { key: "ArrowLeft", handler: goToPreviousEpisode },
          { key: "ArrowRight", handler: goToNextEpisode },
        ]
      : []),
    { key: "b", handler: goBack },
    { key: "f", handler: toggleFavorite },
    { key: "w", handler: toggleWatchlist },
  ]);

  // /watch/:type/:id would otherwise match any type, so a stale /watch/live/:id
  // link rendered a movie player against a live id. Only movie and tv exist.
  if (type !== "movie" && type !== "tv") {
    return <NotFound />;
  }

  const playerElement = (
    <VideoPlayer
      // The player keeps its instance across route-param changes, so moving to
      // another episode left video.js playing the previous episode's stream.
      // Keying on the media/episode identity forces a clean player per episode.
      key={`${mediaType}-${id}-${season ?? ""}-${episode ?? ""}`}
      isLoading={isLoading}
      iframeUrl={iframeUrl}
      title={title}
      poster={posterUrl}
      onLoaded={handlePlayerLoaded}
      onError={handlePlayerError}
      isApiSource={isApiSource}
      streamLinks={streamLinks}
      apiLoading={apiLoading}
      apiError={apiError}
      startTime={resumeAt}
      onProgress={handleProgress}
    />
  );

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="relative min-h-screen bg-background"
    >
      <SEO
        title={title ? `Watch ${title}` : "Video Player"}
        description={
          title
            ? `Stream ${title} online on Let's Stream.`
            : "Watch movies and TV shows on Let's Stream."
        }
        url={
          mediaType === "tv"
            ? `https://letsstream.chintan992.dev/tv/${id}`
            : `https://letsstream.chintan992.dev/movie/${id}`
        }
        noIndex={true}
      />
      {/* Veils only the top edge (to blend under the sticky navbar). As an
          inset-0 layer it washed out the breadcrumb and every heading below it. */}
      <div className="from-background/95 pointer-events-none fixed inset-x-0 top-0 h-28 bg-gradient-to-b to-transparent" />

      {/* Z-INDEX HIERARCHY:
         - Navbar & Sheet overlays: z-50 (highest - always visible)
         - Episode thumbnail overlays: z-20 (internal UI elements)
         - Episode number badges: z-10 (base UI elements)
         - Video player & other components: natural flow (no explicit z-index)
       */}
      <m.nav
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.5 }}
        className="sticky top-0 z-50"
      >
        <Navbar />
      </m.nav>

      <main className="container mx-auto px-4 pb-4 pt-24 md:px-6 md:pb-6">
        <Breadcrumb className="mb-4">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink to="/">Home</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink to={mediaType === "movie" ? "/movie" : "/tv"}>
                {mediaType === "movie" ? "Movies" : "TV Shows"}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink to={`/${mediaType}/${id}`}>
                {mediaType === "movie"
                  ? (mediaDetails as MovieDetails)?.title || "Details"
                  : (mediaDetails as TVDetails)?.name || "Details"}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>
                {mediaType === "tv" && season && episode
                  ? `S${season}:E${episode}`
                  : "Watch"}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <MediaActions
          isFavorite={isFavorite}
          isInWatchlist={isInMyWatchlist}
          onToggleFavorite={toggleFavorite}
          onToggleWatchlist={toggleWatchlist}
          onBack={goBack}
          onViewDetails={goToDetails}
          title={
            mediaType === "movie"
              ? (mediaDetails as MovieDetails)?.title
              : (mediaDetails as TVDetails)?.name
          }
          subtitle={
            mediaType === "tv" && season && episode
              ? `Season ${season} • Episode ${episode}`
              : undefined
          }
          year={
            mediaType === "movie"
              ? (mediaDetails as MovieDetails)?.release_date?.substring(0, 4)
              : (mediaDetails as TVDetails)?.first_air_date?.substring(0, 4)
          }
          rating={mediaDetails?.vote_average}
          isLoading={isLoading}
        />

        {/* Desktop Layout: Video Player and Episode Sidebar side-by-side.
            Parent stretches children; player sets height via aspect-video,
            sidebar matches it and scrolls internally. */}
        {!isMobile && mediaType === "tv" && episodes.length > 0 ? (
          <div className="flex flex-row items-stretch gap-4 xl:gap-6">
            <div className="z-10 min-w-0 flex-1">{playerElement}</div>
            <div className="max-h-[80vh] w-[280px] flex-shrink-0 self-stretch md:w-80 lg:w-96 xl:w-[420px]">
              <EpisodeSidebar {...episodeSidebarProps} />
            </div>
          </div>
        ) : (
          <>
            {/* Video Player Section for Mobile or Non-TV content */}
            <div className="z-10 min-w-0 flex-1">{playerElement}</div>

            {/* Episode Drawer for Mobile/Tablet */}
            {isMobile && mediaType === "tv" && episodes.length > 0 && (
              <Drawer
                open={isEpisodeSidebarOpen}
                onOpenChange={setIsEpisodeSidebarOpen}
              >
                <DrawerTrigger asChild>
                  <Button
                    variant="outline"
                    className="mt-4 flex w-full items-center justify-between rounded-lg border border-white/10 bg-black/95 p-4 backdrop-blur-sm transition-all duration-300 hover:bg-white/5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-white">Episodes</span>
                      <span className="rounded-full bg-white/10 px-2 py-1 text-xs text-white/60">
                        {episodes.length}
                      </span>
                    </div>
                    <ChevronUp className="h-4 w-4 text-white/60" />
                  </Button>
                </DrawerTrigger>
                <DrawerContent className="max-h-[85vh]">
                  <DrawerHeader className="sr-only">
                    <DrawerTitle>Episodes</DrawerTitle>
                  </DrawerHeader>
                  <div className="h-[75vh]">
                    <EpisodeSidebar
                      {...episodeSidebarProps}
                      onNavigate={() => setIsEpisodeSidebarOpen(false)}
                    />
                  </div>
                </DrawerContent>
              </Drawer>
            )}
          </>
        )}

        {/* Episode navigation moved below the player and sidebar */}
        {mediaType === "tv" && episodes.length > 0 && (
          <div className="mt-6">
            <EpisodeNavigation
              episodes={episodes}
              currentEpisodeIndex={currentEpisodeIndex}
              onPreviousEpisode={goToPreviousEpisode}
              onNextEpisode={goToNextEpisode}
              isLastEpisodeOfSeason={currentEpisodeIndex >= episodes.length - 1}
              hasNextSeason={hasNextSeason}
              nextSeasonNumber={nextSeasonNumber}
              nextSeasonHasEpisodes={nextSeasonHasEpisodes}
            />
          </div>
        )}

        {/* Existing components below video player. With no sources configured the
            heading promised a choice that did not exist, so it is not rendered. */}
        {videoSources.length > 0 && (
          <m.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 space-y-6"
            id="video-sources"
          >
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-medium text-white">
                  Video Sources
                </h3>
                <p className="text-sm text-white/60">
                  Select your preferred streaming source
                </p>
              </div>
              <VideoSourceSelector
                videoSources={videoSources}
                selectedSource={selectedSource}
                onSourceChange={handleSourceChange}
              />
            </div>
          </m.div>
        )}
      </main>
    </m.div>
  );
};

export default Player;
