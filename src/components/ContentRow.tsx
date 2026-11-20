import { useState, useRef, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Media } from "@/utils/types";
import MediaCard from "./MediaCard";
import { ChevronLeft, ChevronRight } from "lucide-react";
import styles from "./ContentRow.module.css";
import { triggerHapticFeedback } from "@/utils/haptic-feedback";
import { useHorizontalScrollRestoration } from "@/hooks";

interface ContentRowProps {
  title: string;
  media: Media[];
  featured?: boolean;
  isLoadingMore?: boolean;
  loadMoreRef?: React.RefObject<HTMLDivElement>;
  rowId?: string; // Optional unique identifier for the row to ensure unique storage keys
}

const ContentRow = ({
  title,
  media,
  featured = false,
  isLoadingMore,
  loadMoreRef,
  rowId,
}: ContentRowProps) => {
  const location = useLocation();
  const rowRef = useRef<HTMLDivElement>(null);
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  // Measured, not assumed: a row that fits on screen must not render a
  // right-hand arrow that scrolls nowhere.
  const [showRightArrow, setShowRightArrow] = useState(false);

  // Generate unique storage key for horizontal scroll restoration
  const sanitizedTitle = encodeURIComponent(title);
  const storageKey = rowId
    ? `scroll-horizontal-${location.pathname}-${sanitizedTitle}-${rowId}`
    : `scroll-horizontal-${location.pathname}-${sanitizedTitle}`;

  // Initialize horizontal scroll restoration and get the save function
  const { saveScrollPosition } = useHorizontalScrollRestoration(
    rowRef,
    storageKey
  );

  // Previous scroll position to detect direction and boundaries
  const lastScrollPosition = useRef(0);
  const scrollEndTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasScrolledRecently = useRef(false);
  const scrollSaveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (scrollSaveTimeout.current) clearTimeout(scrollSaveTimeout.current);
      if (scrollEndTimeout.current) clearTimeout(scrollEndTimeout.current);
      scrollSaveTimeout.current = null;
      scrollEndTimeout.current = null;
    };
  }, []);

  // Arrow visibility depends on overflow, which is only known after layout and
  // changes with viewport size and with the number of loaded items.
  useEffect(() => {
    const measure = () => {
      const el = rowRef.current;
      if (!el) return;
      setShowLeftArrow(el.scrollLeft > 1);
      setShowRightArrow(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    };

    measure();
    const frame = requestAnimationFrame(measure);
    const el = rowRef.current;
    const observer = el ? new ResizeObserver(measure) : null;
    if (el && observer) observer.observe(el);
    window.addEventListener("resize", measure);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [media.length]);

  if (!media || media.length === 0) return null;

  // Handle scroll position to show/hide arrows and save scroll position
  const handleScroll = () => {
    if (!rowRef.current) return;

    const { scrollLeft, scrollWidth, clientWidth } = rowRef.current;
    const wasAtLeft = lastScrollPosition.current === 0;
    const wasAtRight =
      lastScrollPosition.current >= scrollWidth - clientWidth - 1;

    // Check if we're at edges
    const isAtLeft = scrollLeft === 0;
    const isAtRight = scrollLeft >= scrollWidth - clientWidth - 1;

    // Detect edge arrivals for haptic feedback
    if (!wasAtLeft && isAtLeft && !hasScrolledRecently.current) {
      // We just reached the left edge
      triggerHapticFeedback(15);
      hasScrolledRecently.current = true;
      setTimeout(() => {
        hasScrolledRecently.current = false;
      }, 500);
    } else if (!wasAtRight && isAtRight && !hasScrolledRecently.current) {
      // We just reached the right edge
      triggerHapticFeedback(15);
      hasScrolledRecently.current = true;
      setTimeout(() => {
        hasScrolledRecently.current = false;
      }, 500);
    }

    // Update last position
    lastScrollPosition.current = scrollLeft;

    // Update arrow visibility
    setShowLeftArrow(scrollLeft > 0);
    setShowRightArrow(scrollLeft < scrollWidth - clientWidth - 10); // 10px buffer

    // Debounce scroll position saving - only save after scrolling stops
    if (scrollSaveTimeout.current) {
      clearTimeout(scrollSaveTimeout.current);
    }
    scrollSaveTimeout.current = setTimeout(() => {
      saveScrollPosition(false); // Use debounced save
    }, 150);
  };

  // Scroll functions
  const scrollLeft = () => {
    if (!rowRef.current) return;
    triggerHapticFeedback(10); // Light haptic feedback when pressing button
    const scrollAmount = rowRef.current.clientWidth * 0.75;
    rowRef.current.scrollBy({ left: -scrollAmount, behavior: "smooth" });
  };

  const scrollRight = () => {
    if (!rowRef.current) return;
    triggerHapticFeedback(10); // Light haptic feedback when pressing button
    const scrollAmount = rowRef.current.clientWidth * 0.75;
    rowRef.current.scrollBy({ left: scrollAmount, behavior: "smooth" });
  };

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>{title}</h2>
      <div className={styles.scrollContainer}>
        {/* Left scroll button */}
        {showLeftArrow && (
          <button
            className={`${styles.scrollButton} ${styles.scrollButtonLeft} ${styles.scrollButtonHiddenLeft}`}
            onClick={scrollLeft}
            aria-label="Scroll left"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}
        {/* Content row */}
        <div
          ref={rowRef}
          className={styles.contentRow}
          onScroll={handleScroll}
          onTouchStart={() => {
            // Reset scroll position on touch start for edge detection
            if (rowRef.current) {
              lastScrollPosition.current = rowRef.current.scrollLeft;
            }
          }}
        >
          {media.map((item, index) => (
            <div
              key={`${item.media_type}-${item.id}`}
              className={`${styles.mediaItem} ${featured ? styles.mediaItemFeatured : styles.mediaItemRegular}`}
              style={{
                animationDelay: `${index * 0.05}s`,
              }}
            >
              <MediaCard media={item} featured={featured} />
            </div>
          ))}
        </div>
        {/* Infinite Scroll Trigger Only (no button) */}
        {loadMoreRef && (
          <div ref={loadMoreRef} className={styles.loadMoreTrigger} />
        )}
        {/* The scroll trigger is a 16px sentinel, so it gave no feedback while
            the next page was in flight. */}
        {isLoadingMore && (
          <div
            className="mt-2 flex justify-center py-2"
            role="status"
            aria-live="polite"
          >
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-white/70" />
            <span className="sr-only">Loading more titles</span>
          </div>
        )}
        {/* Right scroll button */}
        {showRightArrow && (
          <button
            className={`${styles.scrollButton} ${styles.scrollButtonRight} ${styles.scrollButtonHiddenRight}`}
            onClick={scrollRight}
            aria-label="Scroll right"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>
    </div>
  );
};

export default ContentRow;
