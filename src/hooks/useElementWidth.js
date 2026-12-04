import { useEffect, useState } from "react";

/**
 * Width of an element, kept current as it resizes (window resize, sidebar
 * collapsing, ...). Returns [ref, width]: pass `ref` as the element's ref (a
 * callback ref, so it follows the element if it unmounts and comes back).
 * Width is null until measured, and stays null where ResizeObserver doesn't
 * exist (e.g. jsdom).
 */
export default function useElementWidth() {
  const [element, setElement] = useState(null);
  const [width, setWidth] = useState(null);
  useEffect(() => {
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [setElement, width];
}
