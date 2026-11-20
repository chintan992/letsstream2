import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import usePageStatePersistence from "@/hooks/usePageStatePersistence";

function Probe({
  storageKey,
  debounceTime,
}: {
  storageKey: string;
  debounceTime?: number;
}) {
  const [state, setState] = usePageStatePersistence(
    storageKey,
    { count: 0 },
    { debounceTime }
  );

  return (
    <button type="button" onClick={() => setState({ count: 7 })}>
      {state.count}
    </button>
  );
}

function ClearProbe() {
  const [, setState, clearState] = usePageStatePersistence(
    "clear-test",
    { count: 0 },
    { debounceTime: 5000 }
  );

  return (
    <>
      <button type="button" onClick={() => setState({ count: 3 })}>
        set
      </button>
      <button type="button" onClick={clearState}>
        clear
      </button>
    </>
  );
}

function RestoreProbe() {
  const [state] = usePageStatePersistence("restore-test", { count: 0 });
  return <span data-testid="value">{state.count}</span>;
}

describe("usePageStatePersistence", () => {
  it("flushes a pending debounced write when unmounted", () => {
    sessionStorage.clear();

    const { getByRole, unmount } = render(
      <Probe storageKey="flush-test" debounceTime={5000} />
    );

    fireEvent.click(getByRole("button"));
    // Unmount well before the 5s debounce elapses; the value must still persist.
    unmount();

    expect(sessionStorage.getItem("flush-test")).toContain('"count":7');
  });

  it("does not resurrect a value after clearState", () => {
    sessionStorage.clear();

    const { getByText, unmount } = render(<ClearProbe />);

    fireEvent.click(getByText("set"));
    fireEvent.click(getByText("clear"));
    unmount();

    expect(sessionStorage.getItem("clear-test")).toBeNull();
  });

  it("restores a previously stored value", () => {
    sessionStorage.clear();
    sessionStorage.setItem(
      "restore-test",
      JSON.stringify({ data: { count: 5 }, timestamp: Date.now() })
    );

    const { getByTestId } = render(<RestoreProbe />);

    expect(getByTestId("value").textContent).toBe("5");
  });
});
