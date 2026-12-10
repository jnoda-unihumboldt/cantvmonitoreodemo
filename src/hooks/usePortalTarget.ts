import { useState, useEffect } from "react";

/**
 * Returns the DOM element with the given ID, re-checking after mount.
 * This ensures portal targets that exist in the header are found even on
 * the initial login render, when the DOM may not be fully settled yet.
 */
export function usePortalTarget(id: string): HTMLElement | null {
  const [target, setTarget] = useState<HTMLElement | null>(() =>
    typeof document !== "undefined" ? document.getElementById(id) : null
  );

  useEffect(() => {
    const el = document.getElementById(id);
    if (el) {
      setTarget(el);
      return;
    }

    // If not found immediately, observe DOM mutations until it appears
    const observer = new MutationObserver(() => {
      const found = document.getElementById(id);
      if (found) {
        setTarget(found);
        observer.disconnect();
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, [id]);

  return target;
}
