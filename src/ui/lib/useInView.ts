import { useEffect, useRef, useState } from "react";

export interface UseInViewOptions {
  /** When false, skips observing and treats the element as immediately visible. */
  enabled?: boolean;
  /** Margin around the viewport to begin rendering slightly before entering view. */
  rootMargin?: string;
}

/**
 * Tracks whether a DOM element has scrolled into view at least once using
 * IntersectionObserver. Once visible, stays true so scrolled cards remain
 * mounted and do not re-fetch their artwork.
 */
export function useInView<T extends HTMLElement = HTMLDivElement>({
  enabled = true,
  rootMargin = "200px 0px",
}: UseInViewOptions = {}): {
  ref: React.RefObject<T>;
  isInView: boolean;
} {
  const ref = useRef<T>(null);
  const [hasEnteredView, setHasEnteredView] = useState(!enabled);
  const isInView = !enabled || hasEnteredView;

  useEffect(() => {
    if (!enabled || hasEnteredView) {
      return;
    }

    const element = ref.current;
    if (!element) {
      return;
    }

    // Fallback for environments without IntersectionObserver support
    if (typeof IntersectionObserver === "undefined") {
      setHasEnteredView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasEnteredView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled, hasEnteredView, rootMargin]);

  return { ref, isInView };
}
