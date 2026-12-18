import { ChevronLeft, ChevronRight, ListVideo } from "lucide-react";
import SourcePicker from "./SourcePicker";
import { cn } from "@/lib/utils";

/**
 * The deck under the stage: transport, the live source input, and the way into
 * the full episode list.
 *
 * One hairline strip instead of a sidebar — the source choice sits with the
 * player it changes, and on phones it splits into two thumb-sized cells
 * instead of pushing the page down with a wall of chips.
 */
interface PlaybackDeckProps {
  nowPlayingLabel: string;
  nowPlayingValue: string;
  onPreviousEpisode?: () => void;
  onNextEpisode?: () => void;
  canGoBack?: boolean;
  canGoForward?: boolean;
  episodeCount?: number;
  onOpenEpisodes?: () => void;
  sources: Array<{ key: string; name: string }>;
  selectedSource: string;
  onSourceChange: (sourceKey: string) => void;
  sourcePickerOpen?: boolean;
  onSourcePickerOpenChange?: (open: boolean) => void;
}

const DeckCell = ({
  label,
  value,
  onClick,
  icon,
  className,
  ariaLabel,
}: {
  label: string;
  value: string;
  onClick: () => void;
  icon: React.ReactNode;
  className?: string;
  ariaLabel: string;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel}
    className={cn(
      "flex min-h-12 items-center gap-2 px-4 text-left transition-colors duration-150 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60",
      className
    )}
  >
    <span className="min-w-0">
      <span className="text-stage-muted block font-mono text-[0.625rem] uppercase tracking-[0.16em]">
        {label}
      </span>
      <span className="text-stage-body mt-0.5 block truncate font-medium text-white">
        {value}
      </span>
    </span>
    {icon}
  </button>
);

export default function PlaybackDeck({
  nowPlayingLabel,
  nowPlayingValue,
  onPreviousEpisode,
  onNextEpisode,
  canGoBack = false,
  canGoForward = false,
  episodeCount,
  onOpenEpisodes,
  sources,
  selectedSource,
  onSourceChange,
  sourcePickerOpen,
  onSourcePickerOpenChange,
}: PlaybackDeckProps) {
  const canStep = Boolean(onPreviousEpisode || onNextEpisode);

  return (
    <section
      aria-label="Playback controls"
      className="bg-stage-1 ring-stage-hairline mt-2 flex flex-col overflow-hidden rounded-lg ring-1 sm:flex-row sm:items-stretch"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1 pr-2">
        {canStep && (
          <button
            type="button"
            onClick={onPreviousEpisode}
            disabled={!canGoBack}
            aria-label="Previous episode"
            className="text-stage-dim ml-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:scale-95 disabled:pointer-events-none disabled:opacity-30 motion-reduce:active:scale-100"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        )}

        <div className="min-w-0 flex-1 py-2">
          <p className="text-stage-muted font-mono text-[0.625rem] uppercase tracking-[0.16em]">
            {nowPlayingLabel}
          </p>
          <p
            className="text-stage-body mt-0.5 truncate font-medium text-white"
            title={nowPlayingValue}
          >
            {nowPlayingValue}
          </p>
        </div>

        {canStep && (
          <button
            type="button"
            onClick={onNextEpisode}
            disabled={!canGoForward}
            aria-label="Next episode"
            className="text-stage-dim inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:scale-95 disabled:pointer-events-none disabled:opacity-30 motion-reduce:active:scale-100"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="border-stage-hairline divide-stage-hairline flex shrink-0 divide-x border-t sm:border-l sm:border-t-0">
        {/* Episodes first: picking one is the more frequent job than changing
            which source is behind the player. */}
        {onOpenEpisodes && episodeCount ? (
          <DeckCell
            label="Episodes"
            value={`All ${episodeCount}`}
            onClick={onOpenEpisodes}
            ariaLabel={`Open all ${episodeCount} episodes`}
            icon={
              <ListVideo
                className="text-stage-muted h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            }
            className="flex-1 sm:flex-none"
          />
        ) : null}

        {sources.length > 0 && (
          <SourcePicker
            sources={sources}
            selectedSource={selectedSource}
            onSourceChange={onSourceChange}
            className="flex-1 sm:flex-none"
            open={sourcePickerOpen}
            onOpenChange={onSourcePickerOpenChange}
          />
        )}
      </div>
    </section>
  );
}
