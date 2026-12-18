import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LabeledStreamLink } from "@/utils/types";
import VideoJsPlayer from "./VideoJsPlayer";

type MockPlayer = {
  isDisposed: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
  ready: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
  one: ReturnType<typeof vi.fn>;
  src: ReturnType<typeof vi.fn>;
  currentTime: ReturnType<typeof vi.fn>;
  paused: ReturnType<typeof vi.fn>;
  play: ReturnType<typeof vi.fn>;
  audioTracks: ReturnType<typeof vi.fn>;
  remoteTextTracks: ReturnType<typeof vi.fn>;
  addRemoteTextTrack: ReturnType<typeof vi.fn>;
  removeRemoteTextTrack: ReturnType<typeof vi.fn>;
  buffered: ReturnType<typeof vi.fn>;
  duration: ReturnType<typeof vi.fn>;
  volume: ReturnType<typeof vi.fn>;
  muted: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
};

const mocks = vi.hoisted(() => {
  const instances: unknown[] = [];
  const pendingReady: Array<() => void> = [];
  let deferReady = false;
  const videojs = vi.fn((_element: unknown, _options: unknown) => {
    let disposed = false;
    const player = {
      isDisposed: vi.fn(() => disposed),
      dispose: vi.fn(() => {
        disposed = true;
      }),
      ready: vi.fn((callback: () => void) => {
        // Video.js calls `ready` asynchronously in a real browser; StrictMode
        // runs the effect cleanup inside that window.
        if (deferReady) pendingReady.push(callback);
        else callback();
      }),
      on: vi.fn(),
      one: vi.fn(),
      src: vi.fn(),
      currentTime: vi.fn(() => 0),
      paused: vi.fn(() => true),
      play: vi.fn(),
      audioTracks: vi.fn(() => null),
      remoteTextTracks: vi.fn(() => []),
      addRemoteTextTrack: vi.fn(() => ({})),
      removeRemoteTextTrack: vi.fn(),
      buffered: vi.fn(() => null),
      duration: vi.fn(() => 0),
      volume: vi.fn(() => 1),
      muted: vi.fn(() => false),
      error: vi.fn(() => null),
    };
    instances.push(player);
    return player;
  });
  return {
    instances,
    pendingReady,
    videojs,
    setDeferReady: (value: boolean) => {
      deferReady = value;
    },
  };
});

vi.mock("video.js", () => ({ default: mocks.videojs }));
vi.mock("@/hooks/use-chromecast", () => ({
  useChromecast: () => ({
    isAvailable: false,
    isConnected: false,
    castMedia: vi.fn(),
    toggleConnection: vi.fn(),
  }),
}));

const baseProps = {
  title: "Example",
  onLoaded: vi.fn(),
  onError: vi.fn(),
  isLoading: false,
  apiError: null,
};

const link = (
  quality: string,
  url: string,
  headers?: Record<string, string>
): LabeledStreamLink => ({
  url,
  quality,
  tier: "HD",
  label: quality,
  headers,
});

const hdLinks = [
  link("720p", "https://cdn.example/720.m3u8"),
  link("1080p", "https://cdn.example/1080.m3u8"),
];

const currentPlayer = () => {
  const player = mocks.instances[mocks.instances.length - 1] as
    MockPlayer | undefined;
  if (!player) throw new Error("Video.js player was not created");
  return player;
};

describe("VideoJsPlayer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.instances.length = 0;
    mocks.pendingReady.length = 0;
    mocks.setDeferReady(false);
  });

  it("starts playback on the first 1080p link", async () => {
    render(<VideoJsPlayer {...baseProps} links={hdLinks} />);

    await waitFor(() => expect(mocks.videojs).toHaveBeenCalledTimes(1));
    const options = mocks.videojs.mock.calls[0][1] as {
      sources: Array<{ src: string }>;
    };
    expect(options.sources[0].src).toBe("https://cdn.example/1080.m3u8");
  });

  it("opens and closes the keyboard shortcuts panel from the keyboard", async () => {
    const { findByRole, queryByRole, getByText } = render(
      <VideoJsPlayer {...baseProps} links={hdLinks} />
    );

    await waitFor(() => expect(mocks.videojs).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(window, { key: "?" });

    expect(
      await findByRole("region", { name: "Keyboard shortcuts" })
    ).toBeTruthy();
    expect(getByText("Space / K")).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(queryByRole("region", { name: "Keyboard shortcuts" })).toBeNull()
    );
  });

  it("shows one-second feedback for keyboard playback actions", async () => {
    const { getByRole, queryByRole } = render(
      <VideoJsPlayer {...baseProps} links={hdLinks} />
    );

    await waitFor(() => expect(mocks.videojs).toHaveBeenCalledTimes(1));
    const player = currentPlayer();
    vi.useFakeTimers();

    try {
      fireEvent.keyDown(window, { key: "M" });
      expect(getByRole("status")).toHaveTextContent("Mute");
      expect(player.muted).toHaveBeenLastCalledWith(true);

      player.muted.mockReturnValueOnce(true);
      fireEvent.keyDown(window, { key: "m" });
      expect(getByRole("status")).toHaveTextContent("Unmute");
      expect(player.muted).toHaveBeenLastCalledWith(false);

      fireEvent.keyDown(window, { key: "ArrowRight" });
      expect(getByRole("status")).toHaveTextContent("Seek forward 10 seconds");

      await act(async () => {
        vi.advanceTimersByTime(999);
      });
      expect(queryByRole("status")).toBeInTheDocument();

      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      expect(queryByRole("status")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses the stream proxy for header-bearing sources at startup and on quality change", async () => {
    const links = [
      link("720p", "https://cdn.example/720.m3u8", {
        Referer: "https://embed.example",
      }),
      link("1080p", "https://cdn.example/1080.m3u8", {
        Referer: "https://embed.example",
      }),
    ];
    const { getByRole } = render(
      <VideoJsPlayer {...baseProps} links={links} />
    );

    await waitFor(() => expect(mocks.videojs).toHaveBeenCalledTimes(1));
    const player = currentPlayer();
    const options = mocks.videojs.mock.calls[0][1] as {
      sources: Array<{ src: string }>;
    };
    const initialSource = new URL(options.sources[0].src);
    expect(initialSource.pathname).toBe("/api/stream-proxy");
    expect(initialSource.searchParams.get("url")).toBe(links[1].url);
    expect(
      JSON.parse(atob(initialSource.searchParams.get("headers") ?? ""))
    ).toEqual(links[1].headers);

    fireEvent.click(getByRole("button", { name: "Select quality" }));
    fireEvent.click(getByRole("button", { name: /720p/ }));

    const switchedSource = new URL(player.src.mock.calls[0][0].src);
    expect(switchedSource.pathname).toBe("/api/stream-proxy");
    expect(switchedSource.searchParams.get("url")).toBe(links[0].url);
    expect(
      JSON.parse(atob(switchedSource.searchParams.get("headers") ?? ""))
    ).toEqual(links[0].headers);
  });

  it("builds a new player after links clear and a new source loads", async () => {
    // Fresh link objects, like the hook's state update on every fetch.
    const { rerender } = render(
      <VideoJsPlayer {...baseProps} links={hdLinks} />
    );
    await waitFor(() => expect(mocks.videojs).toHaveBeenCalledTimes(1));
    const firstPlayer = currentPlayer();

    // Source/episode change: the hook clears links while this component stays mounted.
    rerender(<VideoJsPlayer {...baseProps} links={[]} />);
    await waitFor(() => expect(firstPlayer.dispose).toHaveBeenCalled());

    rerender(
      <VideoJsPlayer
        {...baseProps}
        links={[link("720p", "https://a/720.mp4")]}
      />
    );
    await waitFor(() => expect(mocks.videojs).toHaveBeenCalledTimes(2));

    const secondOptions = mocks.videojs.mock.calls[1][1] as {
      sources: Array<{ src: string }>;
    };
    expect(secondOptions.sources[0].src).toBe("https://a/720.mp4");
  });

  it("disposes a player whose ready callback never ran", async () => {
    // The leak: a remount that happens before `ready` used to leave the first
    // player (and its poster) stacked over the new one, so the stage played
    // audio under a frozen poster. The instance must be disposable from the
    // moment it is constructed.
    mocks.setDeferReady(true);
    const { unmount } = render(
      <VideoJsPlayer {...baseProps} links={hdLinks} />
    );
    await waitFor(() => expect(mocks.videojs).toHaveBeenCalledTimes(1));

    unmount();

    expect((mocks.instances[0] as MockPlayer).dispose).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll("video-js")).toHaveLength(0);
  });
});
