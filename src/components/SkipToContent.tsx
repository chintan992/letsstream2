import React from "react";

/**
 * Keyboard/screen-reader users land in the navbar on every page and have to tab
 * through every nav item to reach the content. This link is the first focusable
 * element in the document and jumps to the page's main landmark.
 *
 * The main landmark is focused imperatively rather than through a plain
 * fragment link, because not every page renders `<main>` with an id and React
 * Router would otherwise treat the hash as a route change.
 */
export function SkipToContent() {
  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();

    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;

    if (!main.id) main.id = "main-content";
    if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");

    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: "start" });
  };

  return (
    <a
      href="#main-content"
      onClick={handleClick}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-accent"
    >
      Skip to main content
    </a>
  );
}

export default SkipToContent;
