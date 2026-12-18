import React, { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Play, Check, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Episode } from "@/utils/types";
import { getImageUrl } from "@/utils/services/tmdb";
import { backdropSizes } from "@/utils/api";
import { useElementScrollRestoration } from "@/hooks";
import { useEpisodeWatched } from "@/hooks/player/use-episode-watched";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Season } from "@/utils/types";

const EMPTY_SEASONS: Season[] = [];

/**
 * Where the next episode comes from.
 *
 * Desktop keeps a titled "Up next" rail beside the stage. Phones use a short
 * filmstrip of stills in the stage footer that opens the full list in a
 * drawer — so the episode list is one row on the first screen instead of a
 * 75vh overlay. Same data, same watched state, two densities.
 *
 * Fixes from the audit: episode titles are no longer <h3> (they were generating
 * eleven headings per list), the current episode is marked by a bar + label as
 * well as colour, and watched ticks are accent + check, not green.
 */

interface EpisodeStripProps {
  episodes: Episode[];
  currentEpisodeIndex: number;
  showId: number | string;
  season: number | string;
  seasons?: Season[];
  /** `rail` = desktop sidebar; `strip` = the scrollable row inside the drawer. */
  layout?: "rail" | "strip";
  /** Whether to render the visible "Episodes" heading/count. */
  withHeading?: boolean;
  /** Whether to draw the rounded panel when `layout` is `rail` (the drawer
   *  already provides its own surface). */
  frame?: boolean;
  /** Called right before navigating to a new episode (e.g. to close a drawer) */
  onNavigate?: () => void;
}

const EpisodeStrip: React.FC<EpisodeStripProps> = ({
  episodes,
  currentEpisodeIndex,
  showId,
  season,
  seasons = EMPTY_SEASONS,
  layout = "rail",
  withHeading = true,
  frame = true,
  onNavigate,
}) => {
  const navigate = useNavigate();
  const episodeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  useElementScrollRestoration(
    viewportRef,
    `scroll-episode-sidebar-${showId}-${season}`,
    { enabled: true, restoreDelay: 100, debounceMs: 150 }
  );

  const filteredEpisodes = useMemo(() => {
    if (!searchQuery.trim()) return episodes;
    const query = searchQuery.toLowerCase().trim();
    return episodes.filter(
      episode =>
        (episode.name || "").toLowerCase().includes(query) ||
        (episode.overview && episode.overview.toLowerCase().includes(query))
    );
  }, [episodes, searchQuery]);

  const goToEpisode = (episodeNumber: number) => {
    onNavigate?.();
    navigate(`/watch/tv/${showId}/${season}/${episodeNumber}`);
  };

  const currentEpisode = episodes[currentEpisodeIndex];
  const currentEpisodeNumber = currentEpisode?.episode_number ?? -1;
  const seasonNumber =
    typeof season === "string" ? parseInt(season, 10) : season;

  const { watchedEpisodes, hasHistory } = useEpisodeWatched(
    typeof showId === "string" ? parseInt(showId, 10) : showId
  );

  // Keep the current episode in view. This is cause→effect (the route changed),
  // not decoration, and is skipped while searching so results are not yanked.
  useEffect(() => {
    if (!currentEpisode || searchQuery !== "") return;
    const index = filteredEpisodes.findIndex(
      ep => ep.episode_number === currentEpisode.episode_number
    );
    episodeRefs.current[index]?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [currentEpisode, filteredEpisodes, searchQuery]);

  const isWatched = (episode: Episode) =>
    hasHistory
      ? watchedEpisodes.has(`${seasonNumber}-${episode.episode_number}`)
      : currentEpisodeNumber >= 0 &&
        episode.episode_number < currentEpisodeNumber;

  const seasonOptions = seasons.filter(s => s.season_number > 0);

  const toolbar = (
    <div className="flex flex-col gap-2">
      {withHeading && (
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-stage-body font-semibold text-white">Episodes</h2>
          <span className="text-stage-caption text-stage-muted tabular-nums">
            {filteredEpisodes.length} of {episodes.length}
          </span>
        </div>
      )}

      <div className="flex items-center gap-2">
        {seasonOptions.length > 0 && (
          <Select
            value={season.toString()}
            onValueChange={value => {
              const selected = seasons.find(
                s => s.season_number.toString() === value
              );
              if (!selected) return;
              onNavigate?.();
              navigate(`/watch/tv/${showId}/${selected.season_number}/1`);
            }}
          >
            <SelectTrigger
              className="border-stage-hairline bg-stage-2 text-stage-body h-11 w-auto min-w-[7.5rem] text-white focus:ring-white/60"
              aria-label="Season"
            >
              <SelectValue placeholder="Season" />
            </SelectTrigger>
            <SelectContent className="border-stage-hairline bg-stage-2 max-h-[300px] text-white">
              {seasonOptions.map(s => (
                <SelectItem
                  key={s.id}
                  value={s.season_number.toString()}
                  className="focus:bg-white/10 focus:text-white"
                >
                  Season {s.season_number}
                  <span className="text-stage-muted ml-1">
                    · {s.episode_count}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <div className="relative flex-1">
          <Input
            type="search"
            aria-label="Search episodes"
            placeholder="Find an episode"
            value={searchQuery}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setSearchQuery(e.target.value)
            }
            className="border-stage-hairline bg-stage-2 text-stage-body placeholder:text-stage-muted h-11 pl-9 pr-9 text-white focus-visible:ring-white/60"
          />
          <Search
            className="text-stage-muted pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            aria-hidden="true"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear episode search"
              className="text-stage-muted absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full transition-colors duration-150 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:scale-95 motion-reduce:active:scale-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const emptyState = (
    <div className="flex flex-col items-center gap-1 px-4 py-10 text-center">
      <Search className="text-stage-muted h-5 w-5" aria-hidden="true" />
      <p className="text-stage-body text-white">
        No episodes match “{searchQuery}”
      </p>
      <button
        type="button"
        onClick={() => setSearchQuery("")}
        className="text-stage-caption text-stage-muted min-h-11 underline underline-offset-4 transition-colors duration-150 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        Show all {episodes.length} episodes
      </button>
    </div>
  );

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col",
        layout === "rail" &&
          frame &&
          "bg-stage-1 ring-stage-hairline rounded-lg ring-1"
      )}
    >
      <div className="shrink-0 p-3">{toolbar}</div>

      {filteredEpisodes.length === 0 && searchQuery.length > 0 ? (
        <div className="shrink-0">{emptyState}</div>
      ) : (
        <div className="grid min-w-0 grid-cols-1">
          <ScrollArea
            // Radix's viewport content is `display: table`, which grows to the
            // longest child and therefore cut long episode titles at the edge
            // instead of ellipsising them. A block box keeps rows inside the
            // viewport so `truncate` can do its job.
            className="min-h-0 flex-1 [&_[data-radix-scroll-area-viewport]>div]:!block"
            scrollBarVariant="accent"
            viewportRef={viewportRef}
          >
            <ol
              className={cn(
                layout === "rail"
                  ? "space-y-1 px-2 pb-2"
                  : "flex snap-x snap-mandatory gap-2 px-3 pb-4"
              )}
              data-vaul-no-drag
            >
              {filteredEpisodes.map((episode, idx) => {
                const isCurrent =
                  episode.episode_number === currentEpisodeNumber;
                const watched = !isCurrent && isWatched(episode);

                const item = (
                  <button
                    type="button"
                    ref={el => {
                      episodeRefs.current[idx] = el;
                    }}
                    onClick={() => goToEpisode(episode.episode_number)}
                    aria-current={isCurrent ? "true" : undefined}
                    aria-label={`${isCurrent ? "Now playing: " : "Play "}${
                      episode.name
                    }, season ${episode.season_number} episode ${
                      episode.episode_number
                    }${watched ? ", watched" : ""}`}
                    className={cn(
                      "group relative flex w-full items-center gap-3 rounded-md text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.99] motion-reduce:active:scale-100",
                      layout === "rail"
                        ? "p-2 pr-3"
                        : "flex-col items-stretch gap-1.5 p-0",
                      isCurrent
                        ? "ring-accent/60 bg-white/10 ring-1"
                        : "hover:bg-white/5"
                    )}
                  >
                    <span
                      className={cn(
                        "bg-stage-2 relative block shrink-0 overflow-hidden",
                        layout === "rail"
                          ? "h-[3.375rem] w-24 rounded"
                          : "aspect-video w-full rounded"
                      )}
                    >
                      {episode.still_path ? (
                        <img
                          src={getImageUrl(
                            episode.still_path,
                            backdropSizes.small
                          )}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center">
                          <Play
                            className="text-stage-muted h-5 w-5"
                            aria-hidden="true"
                          />
                        </span>
                      )}
                      <span className="absolute left-1 top-1 rounded-sm bg-black/80 px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums leading-4 text-white">
                        E{episode.episode_number}
                      </span>
                      {isCurrent && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/45">
                          <Play
                            className="h-5 w-5 fill-white text-white"
                            aria-hidden="true"
                          />
                        </span>
                      )}
                      {watched && (
                        <span className="absolute bottom-1 right-1 flex items-center gap-0.5 rounded-sm bg-accent px-1 py-0.5 text-[0.6875rem] font-semibold leading-4 text-accent-foreground">
                          <Check className="h-3 w-3" aria-hidden="true" />
                        </span>
                      )}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "text-stage-body block truncate",
                          isCurrent
                            ? "font-semibold text-white"
                            : "font-medium text-white/90"
                        )}
                        title={episode.name}
                      >
                        {episode.name}
                      </span>
                      <span className="text-stage-caption text-stage-muted mt-0.5 flex items-center gap-1.5 tabular-nums">
                        {episode.air_date
                          ? new Date(episode.air_date).toLocaleDateString(
                              undefined,
                              { year: "numeric", month: "short" }
                            )
                          : "Air date TBA"}
                        {episode.vote_average > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{episode.vote_average.toFixed(1)}</span>
                          </>
                        )}
                        {isCurrent && (
                          <span className="rounded-sm bg-accent px-1 font-semibold text-accent-foreground">
                            Playing
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );

                if (layout === "strip") {
                  return (
                    <li
                      key={episode.id}
                      className="w-[13rem] shrink-0 snap-start"
                    >
                      {item}
                    </li>
                  );
                }

                return <li key={episode.id}>{item}</li>;
              })}
            </ol>
          </ScrollArea>
        </div>
      )}
    </div>
  );
};

export default EpisodeStrip;
