import { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { MovieDetails, TVDetails } from "@/utils/types";
import { useScrollRestoration } from "@/hooks";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { getImageUrl } from "@/utils/services/tmdb";
import { backdropSizes } from "@/utils/api";
import SEO from "@/components/SEO";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import Navbar from "@/components/Navbar";
import { VideoPlayer } from "@/components/player/VideoPlayer";
import EpisodeStrip from "@/components/player/EpisodeSidebar";
import EpisodeFilmstrip from "@/components/player/EpisodeFilmstrip";
import MediaActions from "@/components/player/MediaActions";
import PlaybackDeck from "@/components/player/PlaybackDeck";
import { useMediaPlayer } from "@/hooks/use-media-player";

import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import NotFound from "@/pages/NotFound";

/**
 * The watch page is a screening room, not a CMS page: a slate (title), the
 * screen, and one hairline deck holding transport, the source input and the
 * way into the full episode list. Under it the season unspools as a reel of
 * stills.
 *
 * The 772px sidebar is gone. It pushed the source list ~1050px down the page,
 * clipped long episode titles at its edge and left the left column empty; the
 * deck keeps every control next to the player it changes, at the same 44px
 * floor on phones and desktops.
 *
 * Deliberately gone: the page-level fade, the nav slide-in, the metadata-bar
 * slide, the player zoom-in and the staggered chips. Moving to the player
 * *is* the motion; only the reel nudges its playing frame into view.
 */

const pad = (value: string | number) => String(value).padStart(2, "0");

const Player = () => {
  const { id, season, episode, type } = useParams<{
    id: string;
    season?: string;
    episode?: string;
    type: string;
  }>();
  const navigate = useNavigate();

  // Derive storage key based on media type and id
  const scrollStorageKey =
    type === "tv" && season
      ? `scroll-player-tv-${id}-${season}`
      : `scroll-player-movie-${id}`;

  useScrollRestoration({ storageKey: scrollStorageKey, enabled: true });
  const [isEpisodeListOpen, setIsEpisodeListOpen] = useState(false);
  const [isSourcePickerOpen, setIsSourcePickerOpen] = useState(false);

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
    iframeUrl,
    selectedSource,
    isFavorite,
    isInMyWatchlist,
    hasNextSeason,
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
    isApiSource,
    streamLinks,
    apiLoading,
    apiError,
    videoSources,
    isSourcesLoading,
  } = useMediaPlayer(id, season, episode, type);

  const posterUrl = mediaDetails
    ? (getImageUrl(mediaDetails.backdrop_path, backdropSizes.large) ??
      undefined)
    : undefined;

  const isTv = mediaType === "tv";
  const hasEpisodes = isTv && episodes.length > 0;
  const currentEpisode = episodes[currentEpisodeIndex];

  const episodeSidebarProps = {
    episodes,
    currentEpisodeIndex,
    showId: id ? parseInt(id, 10) : 0,
    season: season ? parseInt(season, 10) : 1,
    seasons: (mediaDetails as TVDetails)?.seasons || [],
  };

  // Restrict the single-letter shortcuts so they cannot fire from inside a
  // dialog or while the Drawer is open.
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

  // The slate: what you are watching, when it is from, how long it runs. The
  // episode name lives in the deck, so it is not printed twice in a row.
  const subtitle = useMemo(() => {
    if (!isTv || !season || !episode) return undefined;
    return `S${pad(season)} E${pad(episode)}`;
  }, [isTv, season, episode]);

  const runtime = useMemo(() => {
    const minutes = isTv
      ? (currentEpisode &&
          (mediaDetails as TVDetails)?.episode_run_time?.[0]) ||
        (mediaDetails as TVDetails)?.episode_run_time?.[0]
      : (mediaDetails as MovieDetails)?.runtime;
    if (!minutes || !Number.isFinite(minutes)) return undefined;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return hours > 0 ? `${hours}h ${pad(rest)}m` : `${rest}m`;
  }, [isTv, currentEpisode, mediaDetails]);

  const canGoBack = currentEpisodeIndex > 0;
  const canGoForward =
    currentEpisodeIndex < episodes.length - 1 ||
    (hasNextSeason && nextSeasonHasEpisodes);

  const goToEpisodeNumber = (episodeNumber: number) => {
    navigate(`/watch/tv/${id}/${season ?? 1}/${episodeNumber}`);
  };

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
      sourcesPending={isSourcesLoading}
      startTime={resumeAt}
      onProgress={handleProgress}
      sources={videoSources}
      onSelectSource={handleSourceChange}
      activeSourceKey={selectedSource}
      onOpenSources={() => setIsSourcePickerOpen(true)}
      detailsHref={`/${mediaType}/${id}`}
    />
  );

  return (
    <div className="relative min-h-screen bg-background">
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

      <div className="sticky top-0 z-50">
        <Navbar />
      </div>

      <Drawer open={isEpisodeListOpen} onOpenChange={setIsEpisodeListOpen}>
        <main className="page-shell pb-10 pt-24 md:pb-14">
          <div className="mx-auto w-full max-w-[1120px] pt-2">
            {/* `min-h-11` is what actually guarantees a 44px target. */}
            <Breadcrumb className="-mb-1">
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink
                    className="inline-flex min-h-11 items-center rounded-sm px-1 focus-visible:ring-2 focus-visible:ring-white/60"
                    to="/"
                  >
                    Home
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink
                    className="inline-flex min-h-11 items-center rounded-sm px-1 focus-visible:ring-2 focus-visible:ring-white/60"
                    to={mediaType === "movie" ? "/movie" : "/tv"}
                  >
                    {mediaType === "movie" ? "Movies" : "TV Shows"}
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink
                    className="inline-flex min-h-11 items-center rounded-sm px-1 focus-visible:ring-2 focus-visible:ring-white/60"
                    to={`/${mediaType}/${id}`}
                  >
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
              subtitle={subtitle}
              runtime={runtime}
              year={
                mediaType === "movie"
                  ? (mediaDetails as MovieDetails)?.release_date?.substring(
                      0,
                      4
                    )
                  : (mediaDetails as TVDetails)?.first_air_date?.substring(0, 4)
              }
              rating={mediaDetails?.vote_average}
              isLoading={isLoading}
            />

            {playerElement}

            <PlaybackDeck
              nowPlayingLabel={
                isTv && season && episode
                  ? `S${pad(season)} E${pad(episode)}`
                  : "Feature"
              }
              nowPlayingValue={
                isTv
                  ? (currentEpisode?.name ?? "Current episode")
                  : (runtime ?? "Streaming")
              }
              onPreviousEpisode={isTv ? goToPreviousEpisode : undefined}
              onNextEpisode={isTv ? goToNextEpisode : undefined}
              canGoBack={canGoBack}
              canGoForward={canGoForward}
              episodeCount={hasEpisodes ? episodes.length : undefined}
              onOpenEpisodes={
                hasEpisodes ? () => setIsEpisodeListOpen(true) : undefined
              }
              sources={videoSources}
              selectedSource={selectedSource}
              onSourceChange={handleSourceChange}
              sourcePickerOpen={isSourcePickerOpen}
              onSourcePickerOpenChange={setIsSourcePickerOpen}
            />

            {hasEpisodes && (
              <EpisodeFilmstrip
                episodes={episodes}
                currentEpisodeIndex={currentEpisodeIndex}
                showId={id ? parseInt(id, 10) : 0}
                season={season ? parseInt(season, 10) : 1}
                onSelectEpisode={goToEpisodeNumber}
              />
            )}
          </div>
        </main>

        <DrawerContent className="flex max-h-[85dvh] flex-col">
          <DrawerHeader className="sr-only">
            <DrawerTitle>Episodes</DrawerTitle>
          </DrawerHeader>
          <div className="flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)]">
            <EpisodeStrip
              {...episodeSidebarProps}
              layout="rail"
              frame={false}
              withHeading={false}
              onNavigate={() => setIsEpisodeListOpen(false)}
            />
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
};

export default Player;
