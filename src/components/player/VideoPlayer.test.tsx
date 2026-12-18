/**
 * Regression tests for the watch-page audit fixes (ledger round 8, V26-V37).
 *
 * These encode the behaviours that were broken and had no test:
 *  - the stage must not claim failure while the source list is still loading;
 *  - the stage must not sit on a spinner over a black void while resolving;
 *  - when no stream can be produced, it must offer only actions that can work;
 *  - page-blocking surfaces must suspend single-key shortcuts, while typing
 *    contexts and browser chords must never reach them.
 */
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VideoPlayer } from "./VideoPlayer";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";

vi.mock("./VideoJsPlayer", () => ({
  default: ({ onError }: { onError: (message: string) => void }) => (
    <div data-testid="video-js">
      <button type="button" onClick={() => onError("Playback error: boom")}>
        fail
      </button>
    </div>
  ),
}));

const baseProps = {
  iframeUrl: "",
  title: "The Hunger Games",
  poster: undefined,
  onLoaded: vi.fn(),
  onError: vi.fn(),
};

// The shared setup mocks `react-router-dom` (including `Link`), so the player
// can be rendered without a Router.
const renderPlayer = (
  props: Partial<React.ComponentProps<typeof VideoPlayer>>
) => render(<VideoPlayer {...baseProps} isLoading={false} {...props} />);

describe("VideoPlayer stage states", () => {
  it("keeps resolving while the source list is still in flight", () => {
    renderPlayer({ isLoading: false, sourcesPending: true, iframeUrl: "" });

    expect(screen.getByRole("status")).toBeTruthy();
    expect(document.querySelector(".watch-progress")).toBeTruthy();
    // The bug: this panel used to appear for ~860ms before the iframe mounted.
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("resolves without the legacy spinner-over-void", () => {
    renderPlayer({ isLoading: true, iframeUrl: "" });
    expect(document.querySelector(".animate-spin")).toBeNull();
  });

  it("only claims failure once nothing is pending", () => {
    renderPlayer({ isLoading: false, sourcesPending: false, iframeUrl: "" });

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("This stream isn't playing")).toBeTruthy();
  });

  it("offers a working source instead of a scroll-to-nowhere CTA", () => {
    const onSelectSource = vi.fn();
    renderPlayer({
      sourcesPending: false,
      sources: [
        { key: "vidlink", name: "VidLink" },
        { key: "vidfast", name: "VidFast" },
      ],
      onSelectSource,
      detailsHref: "/movie/1300968",
    });

    // The old failure path scrolled to #video-sources, which is not rendered
    // when the source fetch fails, so it dead-ended.
    expect(screen.queryByText(/try another source/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Play on VidLink" }));
    expect(onSelectSource).toHaveBeenCalledWith("vidlink");
    fireEvent.click(screen.getByRole("button", { name: /or try VidFast/i }));
    expect(onSelectSource).toHaveBeenCalledWith("vidfast");

    // The shared setup mocks Link down to a bare fragment, so the href is not
    // observable here; assert the rendered recovery text instead.
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("More about this title");
    expect(alert.textContent).toContain("Browse something else");
  });

  it("states honestly that the source list itself failed to load", () => {
    renderPlayer({ sourcesPending: false, sources: [] });
    expect(
      screen.getByText("No source could be loaded for this title.")
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Play on/ })).toBeNull();
  });

  it("never offers the failed source as the way out", () => {
    const onSelectSource = vi.fn();
    renderPlayer({
      sourcesPending: false,
      sources: [
        { key: "thugtv", name: "ThugTV" },
        { key: "cineruv", name: "cineruv" },
        { key: "movienerds", name: "MovieNerds" },
      ],
      activeSourceKey: "thugtv",
      onSelectSource,
      detailsHref: "/movie/1300968",
    });

    // "Play on ThugTV" used to be the primary action for a ThugTV failure.
    fireEvent.click(screen.getByRole("button", { name: "Play on cineruv" }));
    expect(onSelectSource).toHaveBeenCalledWith("cineruv");
    expect(screen.queryByText(/or try ThugTV/)).toBeNull();
  });

  it("caps the alternate list instead of printing every source", () => {
    const onOpenSources = vi.fn();
    renderPlayer({
      sourcesPending: false,
      sources: [
        { key: "a", name: "A" },
        { key: "b", name: "B" },
        { key: "c", name: "C" },
        { key: "d", name: "D" },
        { key: "e", name: "E" },
        { key: "f", name: "F" },
      ],
      onSelectSource: vi.fn(),
      onOpenSources,
      detailsHref: "/movie/1",
    });

    expect(screen.getAllByText(/^or try /)).toHaveLength(3);
    // Opens the deck's source picker; the page no longer has a #video-sources
    // anchor for this to scroll to.
    fireEvent.click(screen.getByRole("button", { name: "All 6 sources" }));
    expect(onOpenSources).toHaveBeenCalledTimes(1);
  });

  it("clears a playback failure when another source is picked", async () => {
    const link = (url: string) => [
      { url, quality: "1080p", tier: "auto", label: "1080p" },
    ];
    const { rerender } = renderPlayer({
      isApiSource: true,
      streamLinks: link("https://a.example/stream.m3u8"),
    });

    // VideoJsPlayer is lazy, so the mocked player only appears after Suspense
    // resolves.
    fireEvent.click(await screen.findByRole("button", { name: "fail" }));
    expect(screen.getByRole("alert")).toBeTruthy();

    // Switching sources keeps this component mounted. Live sources surfaced the
    // bug: the panel from the failed stream stayed on top of a video that was
    // already playing (readyState 4) because the error was never scoped to a
    // stream.
    rerender(
      <VideoPlayer
        {...baseProps}
        isLoading={false}
        isApiSource
        streamLinks={link("https://b.example/stream.m3u8")}
      />
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("useKeyboardShortcuts guards", () => {
  const press = (
    target: Element | Window | Document,
    init: KeyboardEventInit = {}
  ) =>
    act(() => {
      fireEvent.keyDown(target, init);
    });

  it("fires a bare key when nothing is open", () => {
    const handler = vi.fn();
    renderHook(() => useKeyboardShortcuts([{ key: "f", handler }]));
    press(window, { key: "f" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("ignores modifiers that belong to the browser (Ctrl+B / Cmd+B)", () => {
    const handler = vi.fn();
    renderHook(() => useKeyboardShortcuts([{ key: "b", handler }]));
    press(window, { key: "b", ctrlKey: true });
    press(window, { key: "b", metaKey: true });
    press(window, { key: "b", altKey: true });
    expect(handler).not.toHaveBeenCalled();
  });

  it("does nothing while typing", () => {
    const handler = vi.fn();
    renderHook(() => useKeyboardShortcuts([{ key: "f", handler }]));
    const input = document.createElement("input");
    document.body.appendChild(input);
    press(input, { key: "f" });
    input.remove();
    expect(handler).not.toHaveBeenCalled();
  });

  it("does nothing while a page-blocking surface is open", () => {
    const handler = vi.fn();
    renderHook(() => useKeyboardShortcuts([{ key: "f", handler }]));
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("data-state", "open");
    document.body.appendChild(dialog);
    press(window, { key: "f" });
    dialog.remove();
    expect(handler).not.toHaveBeenCalled();
  });

  it("still works when a closed dialog stays mounted to animate", () => {
    const handler = vi.fn();
    renderHook(() => useKeyboardShortcuts([{ key: "f", handler }]));
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("data-state", "closed");
    document.body.appendChild(dialog);
    press(window, { key: "f" });
    dialog.remove();
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("does nothing while a combobox (season select) is focused", () => {
    const handler = vi.fn();
    renderHook(() => useKeyboardShortcuts([{ key: "w", handler }]));
    const trigger = document.createElement("button");
    trigger.setAttribute("role", "combobox");
    document.body.appendChild(trigger);
    press(trigger, { key: "w" });
    trigger.remove();
    expect(handler).not.toHaveBeenCalled();
  });
});
