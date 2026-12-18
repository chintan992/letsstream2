import { ArrowLeft, Bookmark, Heart, Info, Star } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * The slate above the screen.
 *
 * One title, one line of monospaced facts (the same grammar as the deck's
 * labels), and the three things you can do to the title. No card, no badge
 * soup: the eyebrow labels elsewhere on the page only work if this block does
 * not compete with them.
 *
 * The accent is reserved for "enabled" states, and each state also changes its
 * icon fill and its accessible name, so nothing is encoded by colour alone.
 */
interface MediaActionsProps {
  isFavorite: boolean;
  isInWatchlist: boolean;
  onToggleFavorite: () => void;
  onToggleWatchlist: () => void;
  onBack: () => void;
  onViewDetails: () => void;
  title?: string;
  /** e.g. "S1 E4" — already formatted by the caller. */
  subtitle?: string;
  year?: string | number;
  rating?: number;
  runtime?: string;
  isLoading?: boolean;
  /** Immersive title treatment used by the theater-style watch page. */
  variant?: "default" | "theater";
}

const ActionButton = ({
  label,
  onClick,
  active,
  theater = false,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  theater?: boolean;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    aria-pressed={active}
    className={cn(
      "ring-stage-hairline inline-flex h-11 w-11 items-center justify-center rounded-sm ring-1 transition-[background-color,color,transform] duration-150 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:scale-95 motion-reduce:active:scale-100",
      theater && "bg-black/25 text-white/85 backdrop-blur-sm hover:bg-black/50",
      active ? "ring-accent/50 text-accent" : "text-stage-dim hover:text-white"
    )}
  >
    {children}
  </button>
);

const MediaActions = ({
  isFavorite,
  isInWatchlist,
  onToggleFavorite,
  onToggleWatchlist,
  onBack,
  onViewDetails,
  title,
  subtitle,
  year,
  rating,
  runtime,
  isLoading = false,
  variant = "default",
}: MediaActionsProps) => {
  const isTheater = variant === "theater";
  const facts = [subtitle, year, runtime].filter(Boolean);
  const hasRating = typeof rating === "number" && rating > 0;

  return (
    <div className="flex items-start gap-3 pb-4 md:gap-4">
      {!isTheater && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="ring-stage-hairline text-stage-dim hidden h-11 w-11 shrink-0 items-center justify-center rounded-sm ring-1 transition-colors duration-150 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 md:inline-flex"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      {isLoading && !title ? (
        <div className="min-w-0 flex-1 space-y-3" aria-hidden="true">
          <Skeleton className="bg-stage-2 h-8 w-72" />
          <Skeleton className="bg-stage-2 h-3 w-40" />
        </div>
      ) : title ? (
        <div className="min-w-0 flex-1">
          <h1
            className={cn(
              "text-pretty font-semibold leading-[1.08] tracking-[-0.035em] text-white",
              isTheater
                ? "text-[1.75rem] drop-shadow-[0_1px_12px_rgb(0_0_0_/_0.7)] md:text-[2.25rem]"
                : "text-[1.5rem] tracking-[-0.02em] md:text-[2rem]"
            )}
          >
            {title}
          </h1>
          {(facts.length > 0 || hasRating) && (
            <p
              className={cn(
                "mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 font-mono text-[0.6875rem] tabular-nums tracking-[0.04em]",
                isTheater ? "text-white/75" : "text-stage-dim mt-1.5"
              )}
            >
              {facts.map((fact, index) => (
                <span
                  key={`${fact}-${index}`}
                  className="flex items-baseline gap-2"
                >
                  {index > 0 && (
                    <span className="text-stage-muted" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <span>{fact}</span>
                </span>
              ))}
              {hasRating && (
                <span className="flex items-baseline gap-2">
                  {facts.length > 0 && (
                    <span className="text-stage-muted" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Star
                      className="text-stage-muted h-3 w-3 fill-current"
                      aria-hidden="true"
                    />
                    <span className="sr-only">Rated</span>
                    {(rating as number).toFixed(1)}
                  </span>
                </span>
              )}
            </p>
          )}
        </div>
      ) : (
        <div className="flex-1" />
      )}

      <div className="flex shrink-0 items-center gap-1.5">
        <ActionButton
          label="View details"
          onClick={onViewDetails}
          theater={isTheater}
        >
          <Info className="h-4 w-4" aria-hidden="true" />
        </ActionButton>

        <ActionButton
          label={isFavorite ? "Remove from favorites" : "Add to favorites"}
          onClick={onToggleFavorite}
          active={isFavorite}
          theater={isTheater}
        >
          <Heart
            className={cn("h-4 w-4", isFavorite && "fill-current")}
            aria-hidden="true"
          />
        </ActionButton>

        <ActionButton
          label={isInWatchlist ? "Remove from watchlist" : "Add to watchlist"}
          onClick={onToggleWatchlist}
          active={isInWatchlist}
          theater={isTheater}
        >
          <Bookmark
            className={cn("h-4 w-4", isInWatchlist && "fill-current")}
            aria-hidden="true"
          />
        </ActionButton>
      </div>
    </div>
  );
};

export default MediaActions;
