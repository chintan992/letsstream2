import { useRef, useMemo, useCallback, useState } from "react";
import { memo, lazy, Suspense } from "react";
import { AlertTriangle, RotateCcw, ArrowLeft, ListVideo } from "lucide-react";
import { Link } from "react-router-dom";
import { LabeledStreamLink } from "@/utils/types";

const EMPTY_STREAM_LINKS: LabeledStreamLink[] = [];

const VideoJsPlayer = lazy(() => import("./VideoJsPlayer"));

/**
 * The stage: one 16:9 surface that is the dominant element of the page.
 *
 * Every non-playing state is laid out against the same 16:9 box so the page
 * never jumps between "resolving", "failed", and "playing":
 *   1. resolving   — the poster with a real, indeterminate progress hairline
 *                    along the bottom edge. Progress, not a spinner over a
 *                    black void.
 *   2. no source   — the panel names what failed, offers the one action that
 *                    can actually fix it (another source, or the details page
 *                    when the source list itself could not load — the old
 *                    "Try another source" scrolled to a section that was not
 *                    rendered in that case), and a way back.
 *   3. playback failed — same panel, retry reloads the iframe only.
 * There is no entrance animation: the surface is the destination, so moving to
 * it is the motion. Only the overlay states cross-fade, with transform/opacity.
 */

interface VideoPlayerProps {
  isLoading: boolean;
  iframeUrl: string;
  title: string;
  poster?: string;
  onLoaded: () => void;
  onError: (error: string) => void;
  // API source props (for Video.js player)
  isApiSource?: boolean;
  streamLinks?: LabeledStreamLink[];
  apiLoading?: boolean;
  apiError?: string | null;
  /**
   * True while the source list is still being fetched. Without it the gap
   * between "details loaded" and "sources loaded" looked like a dead end and
   * the stage claimed failure for that window.
   */
  sourcesPending?: boolean;
  /** Seconds to resume from (Continue Watching). */
  startTime?: number;
  /** Reports playback position so watch progress can be persisted. */
  onProgress?: (position: number, duration: number) => void;
  /**
   * Lets the operator open the first listed source from inside the stage,
   * because a blocked embed cannot be fixed from here.
   */
  sources?: Array<{ key: string; name: string }>;
  onSelectSource?: (sourceKey: string) => void;
  /**
   * Which source produced the failing stream. Without it the panel offered the
   * stream that had just failed as the primary way out.
   */
  activeSourceKey?: string;
  /** Opens the deck's source picker, so "All sources" is not a dead anchor. */
  onOpenSources?: () => void;
  /** `/movie/:id` or `/tv/:id` — where the "streams failed" path leads. */
  detailsHref?: string;
  /** The episode strip lives in the stage's footer on phones. */
  episodesControl?: React.ReactNode;
}

/**
 * What the stage should show right now.
 *
 * `isLoading` only covers the details fetch, so "no URL yet" was previously
 * read as "no stream exists" and the failure panel flashed for several hundred
 * milliseconds before the iframe mounted. A failure is only claimed once every
 * pending fetch has settled.
 */
type StageState = "resolving" | "failed" | "playing";

function resolveStageState(input: {
  isLoading: boolean;
  sourcesPending: boolean;
  apiLoading: boolean;
  hasSource: boolean;
}): StageState {
  if (input.isLoading || input.sourcesPending || input.apiLoading) {
    return "resolving";
  }
  return input.hasSource ? "playing" : "failed";
}

const VideoPlayerComponent = ({
  isLoading,
  iframeUrl,
  title,
  poster,
  onLoaded,
  onError,
  isApiSource = false,
  streamLinks = EMPTY_STREAM_LINKS,
  apiLoading = false,
  apiError = null,
  sourcesPending = false,
  startTime = 0,
  onProgress,
  sources = [],
  onSelectSource,
  activeSourceKey,
  onOpenSources,
  detailsHref,
  episodesControl,
}: VideoPlayerProps) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Video.js reports playback failures through `onError`, which the page turns
  // into a toast. The toast disappears, so the stage also keeps a copy to draw
  // the recovery panel from. The copy is tagged with the stream it came from:
  // picking another source keeps this component mounted (same page, same
  // episode), so an untagged error outlived the stream that caused it and the
  // panel stayed over a video that was already playing.
  const streamKey = streamLinks[0]?.url ?? null;
  const [stageError, setStageError] = useState<{
    stream: string | null;
    message: string;
  } | null>(null);
  if (stageError && stageError.stream !== streamKey) setStageError(null);
  const handleApiError = useCallback(
    (message: string) => {
      setStageError({ stream: streamKey, message });
      onError(message);
    },
    [onError, streamKey]
  );

  // Retry remounts the iframe through a nonce. Reset it during render when the
  // URL changes (React's adjust-state-during-render pattern) instead of from an
  // effect, so a new episode never inherits a stale nonce.
  const [retry, setRetry] = useState({ url: iframeUrl, nonce: 0 });
  if (retry.url !== iframeUrl) setRetry({ url: iframeUrl, nonce: 0 });
  const retryNonce = retry.nonce;

  const iframeElement = useMemo(() => {
    const onIframeError = () => {
      onError("Failed to load iframe content");
    };

    const onIframeLoad = () => {
      if (!iframeUrl) return;
      onLoaded();
    };

    // Never mount an iframe with an empty src: it renders a dead black box and
    // makes the browser re-request the document. The failure overlay handles it.
    if (!iframeUrl) return null;

    return (
      <iframe
        key={`${iframeUrl}-${retryNonce}`}
        ref={iframeRef}
        src={iframeUrl}
        title={title}
        className="h-full w-full border-0"
        allowFullScreen
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerPolicy="no-referrer"
        loading="lazy"
        onLoad={onIframeLoad}
        onError={onIframeError}
      />
    );
  }, [iframeUrl, onError, onLoaded, title, retryNonce]);

  const onRetry = useCallback(() => {
    setRetry(s => ({ ...s, nonce: s.nonce + 1 }));
    // Hand the overlay back to the caller so its own error state clears.
    onLoaded();
  }, [onLoaded]);

  const firstSource = sources[0];
  const canSwitchSource = Boolean(firstSource && onSelectSource);

  // Render Video.js player for API sources
  if (isApiSource) {
    return (
      <StageFrame poster={poster} title={title}>
        <Suspense fallback={<ResolvingState poster={poster} title={title} />}>
          <VideoJsPlayer
            // Re-create the player when the stream set itself changes (a new
            // source or a refreshed session URL); the init effect only runs
            // once, so an updated `links` alone would keep playing the old src.
            key={streamLinks[0]?.url ?? "no-stream"}
            links={streamLinks}
            title={title}
            poster={poster}
            sourceKey={streamKey ?? undefined}
            onLoaded={onLoaded}
            onError={handleApiError}
            isLoading={apiLoading}
            apiError={apiError}
            startTime={startTime}
            onProgress={onProgress}
          />
        </Suspense>
        {/*
          Video.js has two failure surfaces: `apiError` (its own "Streaming
          Error" panel, which already fills the frame) and a playback event
          error on the media element, which fires `onError` and leaves only a
          dead black surface. The stage used to have no failure panel on this
          path at all, so a rejected HLS request left no way out. Once the
          player has reported an error and stopped loading, the stage offers
          the same recovery an iframe failure does — without covering the
          player until then. When `apiError` is set, Video.js's own panel is
          left alone rather than stacked underneath ours.
        */}
        {!apiError && stageError && !apiLoading && (
          <FailureState
            reason={stageError.message}
            canRetry={false}
            onRetry={() => setStageError(null)}
            {...(canSwitchSource ? { sources, onSelectSource } : {})}
            activeSourceKey={activeSourceKey}
            onOpenSources={onOpenSources}
            detailsHref={detailsHref}
          />
        )}
      </StageFrame>
    );
  }

  const state = resolveStageState({
    isLoading,
    sourcesPending,
    apiLoading,
    hasSource: Boolean(iframeUrl),
  });

  return (
    <StageFrame poster={poster} title={title} episodesControl={episodesControl}>
      {state === "resolving" && (
        <ResolvingState poster={poster} title={title} />
      )}

      {state === "failed" && (
        <FailureState
          reason={
            apiError
              ? "The stream host did not return a playable file."
              : canSwitchSource
                ? "No source produced a stream for this title right now."
                : "No source could be loaded for this title."
          }
          canRetry={false}
          onRetry={onRetry}
          {...(canSwitchSource ? { sources, onSelectSource } : {})}
          activeSourceKey={activeSourceKey}
          onOpenSources={onOpenSources}
          detailsHref={detailsHref}
        />
      )}

      {iframeElement}
    </StageFrame>
  );
};

function StageFrame({
  poster,
  title,
  episodesControl,
  children,
}: {
  poster?: string;
  title: string;
  episodesControl?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-stage-1 ring-stage-hairline overflow-hidden rounded-lg ring-1">
      {/* The surface itself. `isolate` keeps the overlays off the page chrome. */}
      <div className="relative isolate aspect-video w-full">
        {poster && (
          <img
            src={poster}
            alt=""
            aria-hidden="true"
            // A failed artwork request should leave a clean dark stage, not
            // the browser's broken-image glyph.
            onError={event => {
              event.currentTarget.style.display = "none";
            }}
            className="absolute inset-0 h-full w-full object-cover opacity-25"
            loading="lazy"
            decoding="async"
          />
        )}
        <span className="sr-only">{title}</span>
        {children}
      </div>
      {episodesControl && (
        <div className="border-stage-hairline border-t">{episodesControl}</div>
      )}
    </div>
  );
}

function ResolvingState({ poster, title }: { poster?: string; title: string }) {
  return (
    <div
      className="absolute inset-0 flex flex-col"
      role="status"
      aria-live="polite"
    >
      {!poster && (
        <div className="flex flex-1 items-center justify-center px-6">
          <p className="text-stage-body text-stage-muted">
            Finding a stream for <span className="text-white">{title}</span>…
          </p>
        </div>
      )}
      <span className="sr-only">Loading the player</span>
      {/* Indeterminate hairline: the only looping element on the page. */}
      <div
        className="mt-auto h-0.5 w-full overflow-hidden bg-white/10"
        aria-hidden="true"
      >
        <div className="watch-progress h-full w-1/3 bg-accent motion-reduce:w-full motion-reduce:opacity-60" />
      </div>
    </div>
  );
}

function FailureState({
  reason,
  canRetry,
  onRetry,
  sources,
  onSelectSource,
  activeSourceKey,
  onOpenSources,
  detailsHref,
}: {
  reason: string;
  canRetry: boolean;
  onRetry: () => void;
  sources?: Array<{ key: string; name: string }>;
  onSelectSource?: (sourceKey: string) => void;
  activeSourceKey?: string;
  onOpenSources?: () => void;
  detailsHref?: string;
}) {
  // The stream that failed is not a way out. With 23 live sources the panel
  // used to print every one of them as an "or try" button, which covered the
  // stage; one primary alternate plus a short list is enough, and the full row
  // is one link away.
  const primary =
    sources?.find(source => source.key !== activeSourceKey) ?? sources?.[0];
  const others =
    sources?.filter(
      source => source.key !== primary?.key && source.key !== activeSourceKey
    ) ?? [];
  const visibleOthers = others.slice(0, 3);

  return (
    <div
      // z-40: above Video.js's own chrome, which otherwise drew its big play
      // button and dead control bar through this panel.
      // The stage is only 201px tall at 390px wide, while a panel with every
      // alternate and both links needs ~270px — so phones get the title, a
      // two-line reason, the one alternate worth trying, and the links. The
      // full source row sits directly under the stage.
      className="bg-stage-1 absolute inset-0 z-40 flex flex-col items-center justify-center gap-1.5 overflow-y-auto px-4 py-2 text-center sm:gap-3 sm:px-5 sm:py-4"
      role="alert"
    >
      <AlertTriangle
        className="text-stage-dim hidden h-6 w-6 sm:block md:h-8 md:w-8"
        aria-hidden="true"
      />
      <div className="max-w-md">
        <p className="text-stage-body font-semibold text-white">
          This stream isn&apos;t playing
        </p>
        <p className="text-stage-caption text-stage-muted mt-1 line-clamp-1 min-[360px]:line-clamp-2 sm:line-clamp-3">
          {reason}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {canRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="text-stage-body focus-visible:ring-offset-stage inline-flex min-h-11 items-center gap-2 rounded-md bg-white px-4 font-semibold text-black transition-transform duration-150 hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 active:scale-[0.97] motion-reduce:active:scale-100"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        )}

        {primary && onSelectSource && (
          <button
            type="button"
            onClick={() => onSelectSource(primary.key)}
            className="text-stage-body focus-visible:ring-offset-stage inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-4 font-semibold text-accent-foreground transition-[transform,background-color] duration-150 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 active:scale-[0.97] motion-reduce:active:scale-100"
          >
            Play on {primary.name}
          </button>
        )}

        {!canRetry && visibleOthers.length > 0 && onSelectSource && (
          <div className="hidden flex-wrap items-center justify-center gap-1.5 sm:flex">
            {visibleOthers.map(source => (
              <button
                key={source.key}
                type="button"
                onClick={() => onSelectSource(source.key)}
                className="text-stage-caption text-stage-dim min-h-11 rounded-md px-3 font-medium underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:opacity-70"
              >
                or try {source.name}
              </button>
            ))}
            {others.length > visibleOthers.length && onOpenSources && (
              <button
                type="button"
                onClick={onOpenSources}
                className="text-stage-caption text-stage-dim min-h-11 rounded-md px-3 font-medium underline underline-offset-4 transition-colors duration-150 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                All {sources?.length ?? 0} sources
              </button>
            )}
          </div>
        )}
      </div>

      {detailsHref && (
        <div className="text-stage-caption text-stage-muted mt-0.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 sm:mt-1 sm:gap-x-4 sm:gap-y-1">
          <Link
            to={detailsHref}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm underline underline-offset-4 transition-colors duration-150 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <ListVideo className="hidden h-4 w-4 sm:block" aria-hidden="true" />
            More about this title
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm underline underline-offset-4 transition-colors duration-150 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <ArrowLeft className="hidden h-4 w-4 sm:block" aria-hidden="true" />
            Browse something else
          </Link>
        </div>
      )}
    </div>
  );
}

const VideoPlayer = memo(VideoPlayerComponent, (prevProps, nextProps) => {
  return (
    prevProps.iframeUrl === nextProps.iframeUrl &&
    prevProps.isLoading === nextProps.isLoading &&
    prevProps.title === nextProps.title &&
    prevProps.poster === nextProps.poster &&
    prevProps.isApiSource === nextProps.isApiSource &&
    prevProps.streamLinks === nextProps.streamLinks &&
    prevProps.apiLoading === nextProps.apiLoading &&
    prevProps.apiError === nextProps.apiError &&
    prevProps.sourcesPending === nextProps.sourcesPending &&
    prevProps.startTime === nextProps.startTime &&
    prevProps.onProgress === nextProps.onProgress &&
    prevProps.sources === nextProps.sources &&
    prevProps.activeSourceKey === nextProps.activeSourceKey &&
    prevProps.onOpenSources === nextProps.onOpenSources &&
    prevProps.onSelectSource === nextProps.onSelectSource &&
    prevProps.detailsHref === nextProps.detailsHref &&
    prevProps.episodesControl === nextProps.episodesControl
  );
});

export { VideoPlayer };
