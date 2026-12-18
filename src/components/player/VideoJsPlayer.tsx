import { useEffect, useRef, useState, useCallback } from "react";
import videojs from "video.js";
import type Player from "video.js/dist/types/player";
import "video.js/dist/video-js.css";
import { LabeledStreamLink, Watch32Subtitle } from "@/utils/types";
import { clampResumeTime } from "@/utils/playback";
import {
  getPlayableSourceUrl,
  getPreferredLinkIndex,
} from "@/utils/stream-links";
import { m, AnimatePresence } from "motion/react";
import { useChromecast } from "@/hooks/use-chromecast";

/**
 * Detect video MIME type from URL. For MKV files, return undefined
 * to let the browser attempt native playback (Chrome supports MKV with H.264).
 */
function getVideoType(url: string): string | undefined {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith(".mp4")) return "video/mp4";
    if (pathname.endsWith(".webm")) return "video/webm";
    if (pathname.endsWith(".ogg") || pathname.endsWith(".ogv"))
      return "video/ogg";
    if (pathname.endsWith(".m3u8")) return "application/x-mpegURL";
    if (pathname.endsWith(".mpd")) return "application/dash+xml";
    return undefined;
  } catch {
    return undefined;
  }
}

function getStreamProxyUrl(): string {
  return new URL("/api/stream-proxy", window.location.origin).href;
}

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || isNaN(seconds)) return "0:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0)
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface VideoJsPlayerProps {
  links: LabeledStreamLink[];
  title: string;
  poster?: string;
  onLoaded: () => void;
  onError: (error: string) => void;
  isLoading: boolean;
  apiError: string | null;
  /** Seconds to seek to once metadata is available (resume playback). */
  startTime?: number;
  /** Called while playing so the page can persist watch progress. */
  onProgress?: (position: number, duration: number) => void;
  /**
   * The source's current stream URL. Playing a stream and then moving to a
   * different source of the same title must re-init the player: the init
   * effect only runs once, so it used to keep the previous source's playback
   * session while the deck said the new source was playing.
   */
  sourceKey?: string;
}

const VideoJsPlayer = ({
  links,
  title,
  poster,
  onLoaded,
  onError,
  isLoading,
  apiError,
  startTime = 0,
  sourceKey,
  onProgress,
}: VideoJsPlayerProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Player | null>(null);
  // Set when links arrive; see the initialization effect below.
  const [selectedLinkIndex, setSelectedLinkIndex] = useState(0);
  const [isQualityOpen, setIsQualityOpen] = useState(false);
  const [playerState, setPlayerState] = useState<{
    ready: boolean;
    activeSubtitleIndex: number;
  }>({ ready: false, activeSubtitleIndex: -1 });
  // `stalled`: playback is advancing but the decoder produced no picture. A
  // stream can deliver a decodable audio track and a video track the browser
  // rejects (unsupported codec/level), in which case nothing errors — you just
  // "watch" a black stage with sound.
  const [stageIssue, setStageIssue] = useState<"stalled" | null>(null);
  const stallTimerId = useRef<number | null>(null);
  const { ready: playerReady, activeSubtitleIndex } = playerState;
  const qualityRef = useRef<HTMLDivElement>(null);
  const shortcutsRef = useRef<HTMLDivElement>(null);
  // The init effect runs once, so read the callback through a ref instead of
  // adding it to the dependency list (which would re-create the player).
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  const [isSubtitleOpen, setIsSubtitleOpen] = useState(false);
  const subtitleRef = useRef<HTMLDivElement>(null);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  // Audio Tracks
  const [audioTracks, setAudioTracks] = useState<
    { label: string; language: string; id: string }[]
  >([]);
  const [activeAudioTrackIndex, setActiveAudioTrackIndex] = useState<number>(0);
  const [isAudioOpen, setIsAudioOpen] = useState(false);
  const audioRef = useRef<HTMLDivElement>(null);
  const isControlsPinned =
    isQualityOpen || isSubtitleOpen || isAudioOpen || isShortcutsOpen;
  const isControlsPinnedRef = useRef(false);
  useEffect(() => {
    isControlsPinnedRef.current = isControlsPinned;
  }, [isControlsPinned]);

  // Chromecast
  const {
    isAvailable: isCastAvailable,
    isConnected: isCasting,
    castMedia,
    toggleConnection: toggleCast,
  } = useChromecast();

  // Player state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioState, setAudioState] = useState({ volume: 1, isMuted: false });
  const { volume, isMuted } = audioState;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [seekIndicator, setSeekIndicator] = useState<string | null>(null);
  const [shortcutFeedback, setShortcutFeedback] = useState<string | null>(null);
  const hideControlsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekIndicatorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shortcutFeedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const [buffered, setBuffered] = useState(0);
  const progressBarRef = useRef<HTMLDivElement>(null);

  // Get subtitles from the current link
  const currentSubtitles: Watch32Subtitle[] =
    links[selectedLinkIndex]?.subtitles || [];

  // Show controls temporarily
  const showControlsTemporarily = useCallback(() => {
    setShowControls(true);
    if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    hideControlsTimer.current = setTimeout(() => {
      if (
        playerRef.current &&
        !playerRef.current.paused() &&
        !isControlsPinnedRef.current
      ) {
        setShowControls(false);
      }
    }, 3000);
  }, []);

  // Show seek indicator briefly
  const flashSeekIndicator = useCallback((text: string) => {
    setSeekIndicator(text);
    if (seekIndicatorTimer.current) clearTimeout(seekIndicatorTimer.current);
    seekIndicatorTimer.current = setTimeout(() => setSeekIndicator(null), 800);
  }, []);

  const showShortcutFeedback = useCallback((message: string) => {
    setShortcutFeedback(message);
    if (shortcutFeedbackTimer.current) {
      clearTimeout(shortcutFeedbackTimer.current);
    }
    shortcutFeedbackTimer.current = setTimeout(
      () => setShortcutFeedback(null),
      1000
    );
  }, []);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        qualityRef.current &&
        !qualityRef.current.contains(e.target as Node)
      ) {
        setIsQualityOpen(false);
      }
      if (
        subtitleRef.current &&
        !subtitleRef.current.contains(e.target as Node)
      ) {
        setIsSubtitleOpen(false);
      }
      if (audioRef.current && !audioRef.current.contains(e.target as Node)) {
        setIsAudioOpen(false);
      }
      if (
        shortcutsRef.current &&
        !shortcutsRef.current.contains(e.target as Node)
      ) {
        setIsShortcutsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  /**
   * Add VTT subtitle tracks to the Video.js player.
   * Removes any existing remote text tracks before adding new ones.
   */
  const updateSubtitleTracks = useCallback(
    (player: Player, subtitles: Watch32Subtitle[], activeIdx: number) => {
      // Remove existing remote text tracks
      const existingTracks = player.remoteTextTracks();
      // Iterate backwards to avoid index shifting during removal
      for (let i = existingTracks.length - 1; i >= 0; i--) {
        const track = existingTracks[i];
        if (track) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          player.removeRemoteTextTrack(track as any);
        }
      }

      // Add new subtitle tracks
      subtitles.forEach((sub, idx) => {
        const trackOptions: Record<string, unknown> = {
          kind: "subtitles" as const,
          label: sub.label,
          language: sub.label.toLowerCase().substring(0, 2),
          src: sub.url,
          default: false,
        };
        const addedTrack = player.addRemoteTextTrack(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          trackOptions as any,
          false
        );

        // Set the active track mode
        // HTMLTrackElement has .track at runtime but TS DOM typings may not expose it
        const textTrack = (addedTrack as unknown as { track?: TextTrack })
          ?.track;
        if (textTrack) {
          textTrack.mode = idx === activeIdx ? "showing" : "disabled";
        }
      });
    },
    []
  );

  // A source or episode change clears `links` while this component stays
  // mounted. Dispose the old player when that happens: its <video-js> element is
  // removed with the loading UI, but `playerRef` would otherwise survive and
  // the newly fetched links would never be attached to a fresh player.
  useEffect(() => {
    if (links.length > 0 || !playerRef.current) return;

    const player = playerRef.current;
    playerRef.current = null;
    if (!player.isDisposed()) {
      player.dispose();
    }
    // `dispose()` normally removes its own <video-js>; a player disposed before
    // `ready` can leave the node behind, and the next source would then mount
    // under a dead one.
    videoRef.current
      ?.querySelectorAll("video-js")
      .forEach(node => node.remove());
    setPlayerState({ ready: false, activeSubtitleIndex: -1 });
  }, [links]);

  // Initialize Video.js player — runs when a non-empty link list is available.
  useEffect(() => {
    const mountNode = videoRef.current;
    if (!mountNode || links.length === 0) return;

    const initialIndex = getPreferredLinkIndex(links);
    const initialLink = links[initialIndex] || links[0];
    setSelectedLinkIndex(initialIndex);

    if (!playerRef.current) {
      // React StrictMode (and any remount that reuses this container) runs the
      // cleanup below *before* Video.js has called `ready`. The old instance
      // was therefore never recorded in `playerRef`, never disposed, and its
      // <video-js> node stayed inside this container. The effect then appended
      // a second player on top of it — two players decoding the same stream,
      // the top one paused on its poster, so the stage showed a still image
      // while the hidden one played the audio. Clear any stray node first.
      mountNode.querySelectorAll("video-js").forEach(node => node.remove());

      const videoElement = document.createElement("video-js");
      videoElement.classList.add("vjs-big-play-centered");
      videoElement.style.width = "100%";
      videoElement.style.height = "100%";
      mountNode.appendChild(videoElement);

      const player = videojs(videoElement, {
        autoplay: false,
        controls: false,
        responsive: false,
        fluid: false,
        preload: "auto",
        poster: poster || undefined,
        sources: [
          {
            src: getPlayableSourceUrl(initialLink, getStreamProxyUrl()),
            type: getVideoType(initialLink.url),
          },
        ],
        html5: {
          nativeAudioTracks: false,
          nativeVideoTracks: false,
        },
      });

      // Record the instance now, not in `ready()`: cleanup can run between
      // construction and `ready`, and an unrecorded player can never be
      // disposed. Everything that needs a ready player reads `playerState`.
      playerRef.current = player;

      player.ready(() => {
        onLoaded();

        // Resume where the viewer left off (Continue Watching). Clamp to the
        // media's real duration so a stale position cannot seek past the end.
        if (startTime > 0) {
          player.one("loadedmetadata", () => {
            const target = clampResumeTime(startTime, player.duration() || 0);
            if (target > 0) player.currentTime(target);
          });
        }

        const subs = initialLink.subtitles || [];
        const defaultIdx = subs.findIndex(s => s.default);
        const initialSubIdx =
          subs.length > 0 ? (defaultIdx >= 0 ? defaultIdx : -1) : -1;
        setPlayerState({ ready: true, activeSubtitleIndex: initialSubIdx });
        if (subs.length > 0) {
          updateSubtitleTracks(player, subs, initialSubIdx);
        }

        // Initialize audio tracks
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const audioTrackList = player.audioTracks() as any;
        const updateAudioTracks = () => {
          const tracks = [];
          let activeIdx = 0;
          for (let i = 0; i < audioTrackList.length; i++) {
            const track = audioTrackList[i];
            tracks.push({
              label:
                track.label || track.language || track.kind || `Track ${i + 1}`,
              language: track.language,
              id: track.id,
            });
            if (track.enabled) {
              activeIdx = i;
            }
          }
          setAudioTracks(tracks);
          setActiveAudioTrackIndex(activeIdx);
        };

        if (audioTrackList) {
          audioTrackList.addEventListener("change", updateAudioTracks);
          audioTrackList.addEventListener("addtrack", updateAudioTracks);
          audioTrackList.addEventListener("removetrack", updateAudioTracks);
          updateAudioTracks();
        }
      });

      player.on("play", () => setIsPlaying(true));
      player.on("pause", () => setIsPlaying(false));
      player.on("ended", () => setIsPlaying(false));
      player.on("timeupdate", () => {
        const position = player.currentTime() || 0;
        setCurrentTime(position);
        // The watch-history layer throttles writes (30s), so this can fire
        // freely with the media element's own update rate.
        onProgressRef.current?.(position, player.duration() || 0);
      });
      player.on("durationchange", () => {
        setDuration(player.duration() || 0);
      });
      player.on("volumechange", () => {
        setAudioState({
          volume: player.volume() || 0,
          isMuted: player.muted() || false,
        });
      });
      player.on("progress", () => {
        const buf = player.buffered();
        if (buf && buf.length > 0) {
          setBuffered(buf.end(buf.length - 1));
        }
      });
      player.on("error", () => {
        const err = player.error();
        onError(
          err ? `Playback error: ${err.message || "Unknown"}` : "Playback error"
        );
      });

      // Watch for audio-only playback. Armed from `playing`, not from init:
      // `loadstart` fires at the beginning of every load, so a timer set there
      // was cancelled by its own stream before it could ever report.
      const armStallCheck = () => {
        if (stallTimerId.current) window.clearTimeout(stallTimerId.current);
        stallTimerId.current = window.setTimeout(() => {
          const media = player.el()?.querySelector("video");
          if (!media) return;
          // A picture-less, error-free session: audio decoded (readyState ≥ 2)
          // but the decoder never reported a frame size.
          if (
            media.videoWidth === 0 &&
            media.readyState >= 2 &&
            !player.paused()
          ) {
            setStageIssue("stalled");
          }
        }, 4000);
      };
      player.on("playing", armStallCheck);
      player.on("loadstart", () => {
        setStageIssue(null);
        if (stallTimerId.current) window.clearTimeout(stallTimerId.current);
        stallTimerId.current = null;
      });
    }
    // NOTE: Quality switching is handled entirely by handleQualityChange,
    // NOT by this effect. This prevents double-setting the source.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [links, poster, onLoaded, onError, sourceKey]);

  // Cleanup
  useEffect(() => {
    const mountNode = videoRef.current;
    return () => {
      const player = playerRef.current;
      if (player) {
        playerRef.current = null;
        if (!player.isDisposed()) {
          player.dispose();
        }
        setPlayerState(prev => ({ ...prev, ready: false }));
      }
      // A player disposed before `ready` may have left its node in the
      // container; a remount would then stack a second player over it.
      mountNode?.querySelectorAll("video-js").forEach(node => node.remove());
      if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
      if (seekIndicatorTimer.current) clearTimeout(seekIndicatorTimer.current);
      if (shortcutFeedbackTimer.current) {
        clearTimeout(shortcutFeedbackTimer.current);
      }
      if (stallTimerId.current) clearTimeout(stallTimerId.current);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      containerRef.current.requestFullscreen();
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!playerRef.current || !playerReady) return;
      // Don't capture keys while the user is typing, and don't steal Space or
      // the arrow keys from a focused button/link/menu item: preventDefault
      // here made those controls unusable and stopped arrow-key page scroll.
      if (e.key === "Escape") {
        setIsQualityOpen(false);
        setIsSubtitleOpen(false);
        setIsAudioOpen(false);
        setIsShortcutsOpen(false);
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable ||
        target?.closest?.(
          'button, a, [role="button"], [role="link"], [role="menuitem"], [contenteditable="true"]'
        )
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const player = playerRef.current;
      switch (e.key) {
        case " ":
        case "k":
        case "K":
          e.preventDefault();
          showShortcutFeedback(player.paused() ? "Play" : "Pause");
          if (player.paused()) player.play();
          else player.pause();
          showControlsTemporarily();
          break;
        case "ArrowRight":
          e.preventDefault();
          player.currentTime(
            Math.min((player.currentTime() || 0) + 10, player.duration() || 0)
          );
          showShortcutFeedback("Seek forward 10 seconds");
          showControlsTemporarily();
          break;
        case "ArrowLeft":
          e.preventDefault();
          player.currentTime(Math.max((player.currentTime() || 0) - 10, 0));
          showShortcutFeedback("Seek back 10 seconds");
          showControlsTemporarily();
          break;
        case "ArrowUp": {
          e.preventDefault();
          const volume = Math.min((player.volume() || 0) + 0.1, 1);
          player.volume(volume);
          showShortcutFeedback(`Volume ${Math.round(volume * 100)}%`);
          showControlsTemporarily();
          break;
        }
        case "ArrowDown": {
          e.preventDefault();
          const volume = Math.max((player.volume() || 0) - 0.1, 0);
          player.volume(volume);
          showShortcutFeedback(`Volume ${Math.round(volume * 100)}%`);
          showControlsTemporarily();
          break;
        }
        case "m":
        case "M": {
          const willMute = !player.muted();
          player.muted(willMute);
          showShortcutFeedback(willMute ? "Mute" : "Unmute");
          showControlsTemporarily();
          break;
        }
        case "f":
        case "F":
          e.preventDefault();
          showShortcutFeedback(isFullscreen ? "Exit fullscreen" : "Fullscreen");
          toggleFullscreen();
          break;
        case "c":
        case "C":
          // Toggle subtitles on/off
          if (currentSubtitles.length > 0) {
            const subtitleIndex =
              activeSubtitleIndex >= 0
                ? -1
                : Math.max(
                    currentSubtitles.findIndex(s => s.default),
                    0
                  );
            handleSubtitleChange(subtitleIndex);
            showShortcutFeedback(
              subtitleIndex < 0
                ? "Subtitles off"
                : `Subtitles: ${currentSubtitles[subtitleIndex]?.label ?? "on"}`
            );
            showControlsTemporarily();
          }
          break;
        case "?":
          e.preventDefault();
          setIsShortcutsOpen(open => !open);
          showControlsTemporarily();
          break;
        case "0":
        case "1":
        case "2":
        case "3":
        case "4":
        case "5":
        case "6":
        case "7":
        case "8":
        case "9": {
          const pct = parseInt(e.key) / 10;
          player.currentTime(pct * (player.duration() || 0));
          showShortcutFeedback(`Jump to ${pct * 100}%`);
          showControlsTemporarily();
          break;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    playerReady,
    showControlsTemporarily,
    showShortcutFeedback,
    isFullscreen,
    toggleFullscreen,
    activeSubtitleIndex,
    currentSubtitles,
  ]);

  // Fullscreen change listener
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    if (!playerRef.current) return;
    if (playerRef.current.paused()) playerRef.current.play();
    else playerRef.current.pause();
    showControlsTemporarily();
  }, [showControlsTemporarily]);

  const seekBy = useCallback(
    (seconds: number) => {
      if (!playerRef.current) return;
      const newTime = Math.max(
        0,
        Math.min(
          (playerRef.current.currentTime() || 0) + seconds,
          playerRef.current.duration() || 0
        )
      );
      playerRef.current.currentTime(newTime);
      flashSeekIndicator(seconds > 0 ? `+${seconds}s` : `${seconds}s`);
      showControlsTemporarily();
    },
    [flashSeekIndicator, showControlsTemporarily]
  );

  const handleVolumeChange = useCallback((newVol: number) => {
    if (!playerRef.current) return;
    playerRef.current.volume(newVol);
    if (newVol > 0 && playerRef.current.muted()) {
      playerRef.current.muted(false);
    }
  }, []);

  const toggleMute = useCallback(() => {
    if (!playerRef.current) return;
    playerRef.current.muted(!playerRef.current.muted());
  }, []);

  const handleProgressClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!playerRef.current || !progressBarRef.current) return;
      const rect = progressBarRef.current.getBoundingClientRect();
      const pct = Math.max(
        0,
        Math.min(1, (e.clientX - rect.left) / rect.width)
      );
      playerRef.current.currentTime(pct * (playerRef.current.duration() || 0));
      showControlsTemporarily();
    },
    [showControlsTemporarily]
  );

  const handleQualityChange = useCallback(
    (index: number) => {
      if (!playerRef.current || !links[index]) return;
      if (index === selectedLinkIndex) {
        setIsQualityOpen(false);
        return;
      }

      const ct = playerRef.current.currentTime() || 0;
      const wasPlaying = !playerRef.current.paused();

      setSelectedLinkIndex(index);
      setIsQualityOpen(false);

      playerRef.current.src({
        src: getPlayableSourceUrl(links[index], getStreamProxyUrl()),
        type: getVideoType(links[index].url),
      });

      // Update subtitles for the new server/link
      const newSubs = links[index].subtitles || [];
      if (newSubs.length > 0) {
        const defaultIdx = newSubs.findIndex(s => s.default);
        const subIdx =
          defaultIdx >= 0
            ? defaultIdx
            : activeSubtitleIndex >= 0
              ? Math.min(activeSubtitleIndex, newSubs.length - 1)
              : -1;
        setPlayerState(prev => ({ ...prev, activeSubtitleIndex: subIdx }));
        updateSubtitleTracks(playerRef.current, newSubs, subIdx);
      } else {
        setPlayerState(prev => ({ ...prev, activeSubtitleIndex: -1 }));
      }

      playerRef.current.one("loadedmetadata", () => {
        if (playerRef.current) {
          playerRef.current.currentTime(ct);
          if (wasPlaying) {
            playerRef.current.play()?.catch(() => {});
          }
        }
      });
    },
    [links, selectedLinkIndex, activeSubtitleIndex, updateSubtitleTracks]
  );

  const handleSubtitleChange = useCallback((index: number) => {
    setPlayerState(prev => ({ ...prev, activeSubtitleIndex: index }));
    setIsSubtitleOpen(false);

    if (playerRef.current) {
      const tracks = playerRef.current.remoteTextTracks();
      for (let i = 0; i < tracks.length; i++) {
        const track = tracks[i];
        if (track) {
          track.mode = i === index ? "showing" : "disabled";
        }
      }
    }
  }, []);

  const handleAudioChange = useCallback((index: number) => {
    setActiveAudioTrackIndex(index);
    setIsAudioOpen(false);

    if (playerRef.current) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const tracks = playerRef.current.audioTracks() as any;
      if (tracks) {
        for (let i = 0; i < tracks.length; i++) {
          const track = tracks[i];
          track.enabled = i === index;
        }
      }
    }
  }, []);

  // Error state
  if (apiError) {
    return (
      <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-gray-900 to-black shadow-2xl">
        <div className="flex flex-col items-center gap-4 p-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/20 ring-1 ring-red-500/30">
            <svg
              className="h-8 w-8 text-red-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.072 16.5c-.77.833.192 2.5 1.732 2.5z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">
              Streaming Error
            </h3>
            <p className="mt-1 max-w-sm text-sm text-white/60">{apiError}</p>
          </div>
        </div>
      </div>
    );
  }

  // Loading state
  if (isLoading || links.length === 0) {
    return (
      <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-gray-900 to-black shadow-2xl">
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-col items-center gap-3"
        >
          <div className="h-14 w-14 animate-spin rounded-full border-[3px] border-white/20 border-t-white" />
          <p className="text-sm font-medium text-white/50">
            Fetching streaming links...
          </p>
        </m.div>
      </div>
    );
  }

  const currentLink = links[selectedLinkIndex] || links[0];
  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferProgress = duration > 0 ? (buffered / duration) * 100 : 0;
  const remaining = duration - currentTime;
  const hasSubtitles = currentSubtitles.length > 0;

  return (
    <div
      ref={containerRef}
      className="group relative overflow-hidden rounded-md bg-black"
      onMouseMove={showControlsTemporarily}
      onMouseLeave={() => {
        if (isPlaying && !isControlsPinnedRef.current) setShowControls(false);
      }}
      style={{ aspectRatio: isFullscreen ? undefined : "16/9" }}
    >
      {/* Video.js container */}
      <div
        ref={videoRef}
        data-vjs-player
        className="absolute inset-0 h-full w-full cursor-pointer [&_.video-js]:!h-full [&_.video-js]:!w-full [&_.video-js]:!p-0 [&_.vjs-big-play-button]:!hidden [&_.vjs-control-bar]:!hidden [&_.vjs-loading-spinner]:!hidden [&_.vjs-poster]:bg-cover [&_.vjs-tech]:object-contain"
        role="button"
        tabIndex={0}
        aria-label="Toggle play"
        onClick={togglePlay}
        onKeyDown={e => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            togglePlay();
          }
        }}
      />

      {/* The stream is running but no picture ever decoded: say so, and offer
          the other sources instead of leaving a black stage that sounds fine. */}
      {stageIssue === "stalled" && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/85 px-6 text-center"
        >
          <p className="text-sm font-semibold text-white">
            No picture on this source
          </p>
          <p className="max-w-sm text-xs text-white/70">
            Audio is playing but the video track can&apos;t be decoded here.
            Pick another source in the deck below.
          </p>
          {/* The notice covers the screen, so it must be dismissible: audio
              alone can still be what someone wants. */}
          <button
            type="button"
            onClick={() => setStageIssue(null)}
            className="mt-1 inline-flex min-h-11 items-center rounded-md px-3 text-xs font-semibold text-white underline underline-offset-4 transition-colors duration-150 hover:text-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            Keep listening
          </button>
        </div>
      )}

      {/* Brief feedback for keyboard shortcut actions */}
      <AnimatePresence>
        {shortcutFeedback && (
          <m.div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            initial={{ opacity: 0, y: -4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.96 }}
            className="pointer-events-none absolute left-1/2 top-4 z-40 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-[#101014]/90 px-3 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-md"
          >
            {shortcutFeedback}
          </m.div>
        )}
      </AnimatePresence>

      {/* Seek indicator overlay */}
      <AnimatePresence>
        {seekIndicator && (
          <m.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          >
            <div className="rounded-xl bg-black/70 px-6 py-3 text-2xl font-bold text-white backdrop-blur-sm">
              {seekIndicator}
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Play/Pause center overlay (when paused) */}
      {!isPlaying && playerReady && (
        <button
          className="absolute inset-0 z-20 flex w-full cursor-pointer items-center justify-center border-none bg-transparent"
          aria-label="Play video"
          onClick={togglePlay}
          onKeyDown={e => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              e.stopPropagation();
              togglePlay();
            }
          }}
        >
          <m.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/30 backdrop-blur-md transition-transform hover:scale-110"
          >
            <svg
              className="ml-1 h-8 w-8 text-white"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          </m.div>
        </button>
      )}

      {/* Custom Controls Bar */}
      <m.div
        initial={false}
        animate={{
          opacity: showControls || !isPlaying || isControlsPinned ? 1 : 0,
          pointerEvents:
            showControls || !isPlaying || isControlsPinned ? "auto" : "none",
        }}
        transition={{ duration: 0.2 }}
        className="absolute inset-x-0 bottom-0 z-30 border-t border-white/10 bg-black/95 px-2 pb-2 pt-0 shadow-[0_-10px_30px_rgba(0,0,0,0.24)] backdrop-blur-sm sm:px-4 sm:pb-3"
      >
        {/* Progress bar */}
        <div
          ref={progressBarRef}
          className="group/progress relative -mx-2 mb-1 h-1 cursor-pointer rounded-none bg-white/15 transition-[height] hover:h-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:-mx-4"
          role="slider"
          tabIndex={0}
          aria-label="Video progress"
          aria-valuenow={Math.round(progress)}
          aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
          aria-valuemin={0}
          aria-valuemax={100}
          onClick={handleProgressClick}
          onKeyDown={e => {
            // Stop propagation to avoid global window key handlers
            e.stopPropagation();
            switch (e.key) {
              case "ArrowRight":
              case "ArrowUp":
                e.preventDefault();
                seekBy(5);
                break;
              case "ArrowLeft":
              case "ArrowDown":
                e.preventDefault();
                seekBy(-5);
                break;
              case "Home":
                e.preventDefault();
                playerRef.current?.currentTime(0);
                showControlsTemporarily();
                break;
              case "End":
                e.preventDefault();
                playerRef.current?.currentTime(
                  playerRef.current?.duration() || 0
                );
                showControlsTemporarily();
                break;
            }
          }}
          onMouseDown={handleProgressClick}
        >
          {/* Buffered */}
          <div
            className="absolute h-full rounded-full bg-white/25"
            style={{ width: `${bufferProgress}%` }}
          />
          {/* Progress */}
          <div
            className="relative h-full rounded-none bg-accent transition-[width]"
            style={{ width: `${progress}%` }}
          >
            {/* Thumb */}
            <div className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-accent opacity-0 ring-2 ring-white transition-opacity group-focus-within/progress:opacity-100 group-hover/progress:opacity-100" />
          </div>
        </div>

        {/* Controls row. At 390px the full set was 381px wide inside a 334px
            row, so Cast and Fullscreen sat outside the stage's overflow-hidden
            box and could not be tapped. Volume and Cast are hidden on phones
            (the OS owns both), the remaining time is dropped, and every icon
            button gets a 44px target. */}
        <div className="flex flex-wrap items-center justify-between gap-1 sm:flex-nowrap sm:gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-0.5 sm:gap-1">
            {/* Play/Pause */}
            <button
              onClick={togglePlay}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.035] text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? (
                <svg
                  className="h-5 w-5"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M6 4h4v16H6zM14 4h4v16h-4z" />
                </svg>
              ) : (
                <svg
                  className="h-5 w-5"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>

            {/* Rewind 10s */}
            <button
              onClick={() => seekBy(-10)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.025] text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 max-[359px]:hidden"
              aria-label="Rewind 10 seconds"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.8}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12.066 11.2a1 1 0 000 1.6l5.334 4A1 1 0 0019 16V8a1 1 0 00-1.6-.8l-5.334 4zM4.066 11.2a1 1 0 000 1.6l5.334 4A1 1 0 0011 16V8a1 1 0 00-1.6-.8l-5.334 4z"
                />
              </svg>
            </button>

            {/* Forward 10s */}
            <button
              onClick={() => seekBy(10)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.025] text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 max-[359px]:hidden"
              aria-label="Forward 10 seconds"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.8}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M11.933 12.8a1 1 0 000-1.6L6.6 7.2A1 1 0 005 8v8a1 1 0 001.6.8l5.333-4zM19.933 12.8a1 1 0 000-1.6l-5.333-4A1 1 0 0013 8v8a1 1 0 001.6.8l5.333-4z"
                />
              </svg>
            </button>

            {/* Volume */}
            <div className="group/vol hidden items-center gap-1 sm:flex">
              <button
                onClick={toggleMute}
                className="flex h-11 w-11 items-center justify-center rounded-md border border-white/10 bg-white/[0.025] text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                aria-label={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted || volume === 0 ? (
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.8}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2"
                    />
                  </svg>
                ) : volume < 0.5 ? (
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.8}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15.536 8.464a5 5 0 010 7.072M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"
                    />
                  </svg>
                ) : (
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.8}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15.536 8.464a5 5 0 010 7.072M18.364 5.636a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"
                    />
                  </svg>
                )}
              </button>
              <div className="flex w-0 items-center overflow-hidden opacity-0 transition-all duration-200 ease-out group-hover/vol:w-24 group-hover/vol:opacity-100">
                <div className="relative flex h-8 w-24 items-center px-1">
                  {/* Track background */}
                  <div className="absolute left-1 right-1 h-1 rounded-full bg-white/20" />
                  {/* Track fill */}
                  <div
                    className="absolute left-1 h-1 rounded-full bg-white"
                    style={{ width: `${(isMuted ? 0 : volume) * (96 - 8)}px` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={isMuted ? 0 : volume}
                    onChange={e =>
                      handleVolumeChange(parseFloat(e.target.value))
                    }
                    className="relative z-10 h-1 w-full cursor-pointer appearance-none bg-transparent [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md"
                    aria-label="Volume"
                  />
                </div>
              </div>
            </div>

            {/* Time display */}
            <div className="ml-1 shrink-0 select-none whitespace-nowrap text-[11px] font-medium tabular-nums text-white/70 sm:text-xs">
              <span className="text-white">{formatTime(currentTime)}</span>
              <span className="mx-1 hidden text-white/40 min-[420px]:inline">
                /
              </span>
              <span className="hidden min-[420px]:inline">
                {formatTime(duration)}
              </span>
              <span className="ml-2 hidden text-white/60 sm:inline">
                -{formatTime(remaining)}
              </span>
            </div>
          </div>
          <div className="flex w-full shrink-0 items-center justify-end gap-0.5 sm:w-auto sm:flex-1 sm:gap-1">
            {/* Audio selector */}
            {audioTracks.length > 1 && (
              <div ref={audioRef} className="relative">
                <button
                  onClick={() => setIsAudioOpen(!isAudioOpen)}
                  aria-expanded={isAudioOpen}
                  className={`flex min-h-11 shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                    isAudioOpen
                      ? "border-blue-400/40 bg-blue-500/20 text-blue-300"
                      : "border-white/10 bg-white/5 text-white/90"
                  }`}
                  aria-label="Select audio track"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
                    />
                  </svg>
                  Audio
                </button>

                <AnimatePresence>
                  {isAudioOpen && (
                    <m.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 5 }}
                      className="absolute bottom-full right-0 mb-2 max-h-52 w-44 overflow-y-auto rounded-lg border border-white/15 bg-gray-900/95 py-1 shadow-2xl backdrop-blur-lg"
                    >
                      {audioTracks.map((track, index) => (
                        <button
                          key={track.id || index}
                          onClick={() => handleAudioChange(index)}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-white/10 ${
                            index === activeAudioTrackIndex
                              ? "bg-white/10 text-white"
                              : "text-white/70"
                          }`}
                        >
                          <span className="font-medium">{track.label}</span>
                          {index === activeAudioTrackIndex && (
                            <svg
                              className="h-3 w-3 text-blue-400"
                              fill="currentColor"
                              viewBox="0 0 20 20"
                            >
                              <path
                                fillRule="evenodd"
                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                clipRule="evenodd"
                              />
                            </svg>
                          )}
                        </button>
                      ))}
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Subtitle selector */}
            {hasSubtitles && (
              <div ref={subtitleRef} className="relative">
                <button
                  onClick={() => setIsSubtitleOpen(!isSubtitleOpen)}
                  aria-expanded={isSubtitleOpen}
                  className={`flex min-h-11 shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                    activeSubtitleIndex >= 0
                      ? "border-blue-400/40 bg-blue-500/20 text-blue-300"
                      : "border-white/10 bg-white/5 text-white/90"
                  }`}
                  aria-label="Select subtitles"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z"
                    />
                  </svg>
                  CC
                </button>

                <AnimatePresence>
                  {isSubtitleOpen && (
                    <m.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 5 }}
                      className="absolute bottom-full right-0 mb-2 max-h-52 w-44 overflow-y-auto rounded-lg border border-white/15 bg-gray-900/95 py-1 shadow-2xl backdrop-blur-lg"
                    >
                      {/* Off option */}
                      <button
                        onClick={() => handleSubtitleChange(-1)}
                        className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-white/10 ${
                          activeSubtitleIndex === -1
                            ? "bg-white/10 text-white"
                            : "text-white/70"
                        }`}
                      >
                        <span className="font-medium">Off</span>
                        {activeSubtitleIndex === -1 && (
                          <svg
                            className="h-3 w-3 text-blue-400"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fillRule="evenodd"
                              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                              clipRule="evenodd"
                            />
                          </svg>
                        )}
                      </button>
                      {currentSubtitles.map((sub, index) => (
                        <button
                          key={sub.url}
                          onClick={() => handleSubtitleChange(index)}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-white/10 ${
                            index === activeSubtitleIndex
                              ? "bg-white/10 text-white"
                              : "text-white/70"
                          }`}
                        >
                          <span className="font-medium">{sub.label}</span>
                          {index === activeSubtitleIndex && (
                            <svg
                              className="h-3 w-3 text-blue-400"
                              fill="currentColor"
                              viewBox="0 0 20 20"
                            >
                              <path
                                fillRule="evenodd"
                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                clipRule="evenodd"
                              />
                            </svg>
                          )}
                        </button>
                      ))}
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Quality selector */}
            {links.length > 1 && (
              <div ref={qualityRef} className="relative">
                <button
                  onClick={() => setIsQualityOpen(!isQualityOpen)}
                  aria-expanded={isQualityOpen}
                  className="flex min-h-11 shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs font-medium text-white/90 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                  aria-label="Select quality"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                  <span className="hidden min-[420px]:inline">
                    {currentLink.label}
                  </span>
                </button>

                <AnimatePresence>
                  {isQualityOpen && (
                    <m.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 5 }}
                      className="absolute bottom-full right-0 mb-2 max-h-52 w-44 overflow-y-auto rounded-lg border border-white/15 bg-gray-900/95 py-1 shadow-2xl backdrop-blur-lg"
                    >
                      {links.map((link, index) => (
                        <button
                          key={`${link.url}-${link.quality}`}
                          onClick={() => handleQualityChange(index)}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-white/10 ${
                            index === selectedLinkIndex
                              ? "bg-white/10 text-white"
                              : "text-white/70"
                          }`}
                        >
                          <span className="font-medium">{link.label}</span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/50">
                            {link.tier}
                          </span>
                        </button>
                      ))}
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Chromecast */}
            {isCastAvailable && (
              <button
                onClick={() => {
                  if (isCasting) {
                    toggleCast();
                  } else {
                    toggleCast();
                    // After connection is established, cast the current media
                    const currentUrl = links[selectedLinkIndex]?.url;
                    if (currentUrl) {
                      setTimeout(() => {
                        castMedia(
                          currentUrl,
                          title,
                          poster,
                          playerRef.current?.currentTime() || 0
                        );
                      }, 2000);
                    }
                  }
                }}
                className={`hidden h-11 w-11 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.025] transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:flex ${
                  isCasting ? "text-blue-400" : "text-white/80 hover:text-white"
                }`}
                aria-label={isCasting ? "Stop casting" : "Cast to device"}
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  {isCasting ? (
                    <>
                      <path d="M1 18v3h3c0-1.66-1.34-3-3-3z" />
                      <path d="M1 14v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7z" />
                      <path d="M1 10v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11z" />
                      <path d="M21 3H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z" />
                    </>
                  ) : (
                    <>
                      <path d="M1 18v3h3c0-1.66-1.34-3-3-3z" />
                      <path d="M1 14v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7z" />
                      <path d="M1 10v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11z" />
                      <path d="M21 3H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z" />
                    </>
                  )}
                </svg>
              </button>
            )}

            <div ref={shortcutsRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsShortcutsOpen(open => !open);
                  showControlsTemporarily();
                }}
                aria-label="Keyboard shortcuts"
                aria-expanded={isShortcutsOpen}
                aria-controls="video-keyboard-shortcuts"
                className="flex h-11 w-11 items-center justify-center rounded-md border border-white/10 bg-white/[0.025] text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <span aria-hidden="true" className="text-base font-semibold">
                  ?
                </span>
              </button>
              <AnimatePresence>
                {isShortcutsOpen && (
                  <m.div
                    id="video-keyboard-shortcuts"
                    role="region"
                    aria-label="Keyboard shortcuts"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="absolute bottom-full right-0 z-50 mb-3 w-[min(16rem,calc(100vw-3rem))] rounded-md border border-white/15 bg-[#101014] p-3 text-left shadow-2xl"
                  >
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <h2 className="text-xs font-semibold text-white">
                        Keyboard shortcuts
                      </h2>
                      <span className="text-[10px] text-white/50">
                        Press ? or Esc to close
                      </span>
                    </div>
                    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[11px]">
                      <dt className="text-white/70">Play or pause</dt>
                      <dd className="font-mono text-white">Space / K</dd>
                      <dt className="text-white/70">Seek 10 seconds</dt>
                      <dd className="font-mono text-white">← / →</dd>
                      <dt className="text-white/70">Volume</dt>
                      <dd className="font-mono text-white">↑ / ↓</dd>
                      <dt className="text-white/70">Mute</dt>
                      <dd className="font-mono text-white">M</dd>
                      <dt className="text-white/70">Fullscreen</dt>
                      <dd className="font-mono text-white">F</dd>
                      <dt className="text-white/70">Subtitles</dt>
                      <dd className="font-mono text-white">C</dd>
                      <dt className="text-white/70">Jump to position</dt>
                      <dd className="font-mono text-white">0–9</dd>
                    </dl>
                  </m.div>
                )}
              </AnimatePresence>
            </div>

            {/* Fullscreen */}
            <button
              onClick={toggleFullscreen}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.025] text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? (
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.8}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25"
                  />
                </svg>
              ) : (
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.8}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15"
                  />
                </svg>
              )}
            </button>
          </div>
        </div>
      </m.div>

      {/* Subtle falloff keeps the image legible above the persistent control shelf. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-20 z-10 h-20 bg-gradient-to-t from-black/30 to-transparent"
      />
    </div>
  );
};

export default VideoJsPlayer;
