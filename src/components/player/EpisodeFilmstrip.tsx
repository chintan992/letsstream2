import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Play,
} from "lucide-react";
import { getImageUrl } from "@/utils/services/tmdb";
import { backdropSizes } from "@/utils/api";
import { useEpisodeWatched } from "@/hooks/player/use-episode-watched";
import { Episode } from "@/utils/types";
import { cn } from "@/lib/utils";

/**
 * The reel under the deck: every episode of the season as a still, scroll-
 * snapped, with the one that is on air marked by an accent bar, a "Playing"
 * label and `aria-current`. It replaces the 772px sidebar that pushed the
 * source list below the fold.
 */
interface EpisodeFilmstripProps {
  episodes: Episode[];
  currentEpisodeIndex: number;
  showId: number;
  season: number;
  onSelectEpisode: (episodeNumber: number) => void;
  nextSeasonNumber?: number | null;
  onSelectNextSeason?: () => void;
}

const pad = (value: number) => String(value).padStart(2, "0");

export default function EpisodeFilmstrip({
  episodes,
  currentEpisodeIndex,
  showId,
  season,
  onSelectEpisode,
  nextSeasonNumber,
  onSelectNextSeason,
}: EpisodeFilmstripProps) {
  const { watchedEpisodes } = useEpisodeWatched(showId);
  const currentRef = useRef<HTMLButtonElement | null>(null);
  const reelRef = useRef<HTMLDivElement | null>(null);
  const [canScrollBackward, setCanScrollBackward] = useState(false);
  const [canScrollForward, setCanScrollForward] = useState(false);

  useEffect(() => {
    const reel = reelRef.current;
    if (!reel) return;

    const updateScrollButtons = () => {
      setCanScrollBackward(reel.scrollLeft > 0);
      setCanScrollForward(
        reel.scrollLeft + reel.clientWidth < reel.scrollWidth - 1
      );
    };

    updateScrollButtons();
    reel.addEventListener("scroll", updateScrollButtons, { passive: true });
    const resizeObserver = new ResizeObserver(updateScrollButtons);
    resizeObserver.observe(reel);
    return () => {
      reel.removeEventListener("scroll", updateScrollButtons);
      resizeObserver.disconnect();
    };
  }, [episodes.length]);

  const scrollReel = (direction: -1 | 1) => {
    const reel = reelRef.current;
    if (!reel) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    reel.scrollBy({
      left: direction * Math.max(reel.clientWidth * 0.8, 240),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  // Keep the episode that is playing in the middle of the reel without
  // scrolling the page itself.
  useEffect(() => {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    currentRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [currentEpisodeIndex, season]);

  return (
    <section aria-labelledby="episode-reel-heading" className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        {/* On phones the deck's "Episode reel" cell already names this section,
            so the heading is kept for the document outline but not drawn. */}
        <h2
          id="episode-reel-heading"
          className="text-stage-muted font-mono text-[0.625rem] uppercase tracking-[0.16em] max-sm:sr-only"
        >
          Episode reel
        </h2>
        <div className="flex shrink-0 items-center gap-2">
          <p className="text-stage-dim font-mono text-[0.6875rem] tabular-nums">
            <span className="sm:hidden">Episodes</span>
            <span className="max-sm:hidden">Episode reel</span>
            {" · "}Season {season} · {episodes.length}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollReel(-1)}
              disabled={!canScrollBackward}
              aria-label="Scroll to earlier episodes"
              className="flex h-10 w-10 items-center justify-center rounded-sm border border-white/10 text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollReel(1)}
              disabled={!canScrollForward}
              aria-label="Scroll to later episodes"
              className="flex h-10 w-10 items-center justify-center rounded-sm border border-white/10 text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={reelRef}
        className="scrollbar-none -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {episodes.map((episode, index) => {
          const isCurrent = index === currentEpisodeIndex;
          const watched = watchedEpisodes.has(
            `${episode.season_number}-${episode.episode_number}`
          );
          return (
            <button
              key={episode.id}
              ref={isCurrent ? currentRef : undefined}
              type="button"
              onClick={() => onSelectEpisode(episode.episode_number)}
              aria-current={isCurrent ? "true" : undefined}
              aria-label={`${isCurrent ? "Now playing: " : "Play "}${
                episode.name
              }, season ${episode.season_number} episode ${
                episode.episode_number
              }${watched ? ", watched" : ""}`}
              className="group w-[10.5rem] shrink-0 snap-start rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 sm:w-[12rem]"
            >
              <span
                className={cn(
                  "bg-stage-2 ring-stage-hairline relative block aspect-video overflow-hidden rounded-sm ring-1 transition-[box-shadow] duration-150 group-hover:ring-white/30",
                  isCurrent && "ring-accent/70"
                )}
              >
                {episode.still_path ? (
                  <img
                    src={getImageUrl(episode.still_path, backdropSizes.small)}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center">
                    <Play
                      className="text-stage-muted h-4 w-4"
                      aria-hidden="true"
                    />
                  </span>
                )}

                <span className="absolute left-1 top-1 rounded-sm bg-black/80 px-1.5 py-0.5 font-mono text-[0.625rem] font-semibold tabular-nums leading-4 text-white">
                  E{pad(episode.episode_number)}
                </span>

                {watched && (
                  <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-sm bg-accent text-accent-foreground">
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                )}

                {isCurrent && (
                  <>
                    <span className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/80 to-transparent" />
                    <span className="absolute bottom-1 left-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-accent">
                      Playing
                    </span>
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />
                  </>
                )}
              </span>

              <span
                className={cn(
                  "mt-1.5 block truncate text-[0.75rem]",
                  isCurrent
                    ? "font-semibold text-white"
                    : "text-stage-dim group-hover:text-white"
                )}
                title={episode.name}
              >
                {episode.name}
              </span>
            </button>
          );
        })}
        {nextSeasonNumber && onSelectNextSeason && (
          <button
            type="button"
            onClick={onSelectNextSeason}
            aria-label={`Go to season ${nextSeasonNumber}`}
            className="group flex w-[10.5rem] shrink-0 snap-start flex-col justify-center rounded-sm border border-dashed border-white/20 bg-white/[0.025] px-4 text-left transition-colors hover:border-white/40 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 sm:w-[12rem]"
          >
            <span className="text-stage-muted font-mono text-[0.625rem] uppercase tracking-[0.14em]">
              Up next
            </span>
            <span className="mt-1 flex items-center justify-between gap-2 text-sm font-semibold text-white">
              Season {nextSeasonNumber}
              <ArrowRight
                className="h-4 w-4 shrink-0 text-white/60 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </span>
            <span className="text-stage-dim mt-1 text-xs">
              Continue to next season
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
