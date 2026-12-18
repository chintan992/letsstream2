import { useEffect, useCallback, useMemo, useRef } from "react";

interface KeyboardShortcut {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  handler: () => void;
  description?: string;
}

/**
 * Page-level single-key shortcuts.
 *
 * Two guards that were missing on the watch page: shortcuts are ignored while
 * a modal surface (the episode Drawer, a Select, a menu) is open, and they are
 * ignored when a non-modifier key is already modified — so Cmd+B / Ctrl+B keeps
 * meaning "toggle browser UI", not "go back".
 *
 * The listener is re-subscribed only when a binding actually changes (not on
 * every render), so a keystroke is never dropped mid-handler.
 */
export const useKeyboardShortcuts = (shortcuts: KeyboardShortcut[]) => {
  const shortcutsRef = useRef(shortcuts);

  // A stable string identity for the bindings; handlers may change every
  // render, and only their identity, not their presence, needs an effect.
  const bindingKey = useMemo(
    () =>
      shortcuts
        .map(
          s =>
            `${s.ctrl ? "c" : ""}${s.shift ? "s" : ""}${s.alt ? "a" : ""}:${s.key.toLowerCase()}`
        )
        .join("|"),
    [shortcuts]
  );

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.defaultPrevented) return;

    // Typing context: a field, an editable region, or a composite widget
    // (combobox, menu, listbox, textbox) anywhere up the chain. The target can
    // be `window`/`document` (no `closest`), e.g. when nothing is focused, so
    // the element check must come first or every keypress throws.
    const target = event.target;
    const element =
      target instanceof Element
        ? target
        : (target as Node | null)?.parentElement;
    if (
      element &&
      (element.tagName === "INPUT" ||
        element.tagName === "TEXTAREA" ||
        element.tagName === "SELECT" ||
        (element as HTMLElement).isContentEditable ||
        element.closest(
          '[role="dialog"], [role="menu"], [role="listbox"], [role="combobox"], [role="textbox"]'
        ))
    ) {
      return;
    }

    // A page-blocking surface owns the keyboard while open. Checked by state,
    // not by presence: a closed drawer stays mounted (to animate), and a
    // site-wide popover (e.g. the navbar menu) is not this page's to defer to.
    if (document.querySelector('[data-state="open"][aria-modal="true"]')) {
      return;
    }

    // Alt/Meta chords belong to the browser and the OS, not to us.
    if (event.metaKey || event.altKey) return;

    for (const shortcut of shortcutsRef.current) {
      const ctrlMatch = shortcut.ctrl
        ? event.ctrlKey || event.metaKey
        : !event.ctrlKey && !event.metaKey;
      const shiftMatch = shortcut.shift ? event.shiftKey : !event.shiftKey;
      const altMatch = shortcut.alt ? event.altKey : !event.altKey;
      const keyMatch = event.key.toLowerCase() === shortcut.key.toLowerCase();

      if (ctrlMatch && shiftMatch && altMatch && keyMatch) {
        event.preventDefault();
        shortcut.handler();
        break;
      }
    }
  }, []);

  useEffect(() => {
    // The ref is only written inside an effect callback, never during render.
    shortcutsRef.current = shortcuts;
    const listener = (event: KeyboardEvent) => handleKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers are read through the ref
  }, [bindingKey, handleKeyDown]);
};
