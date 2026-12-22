"use client";
import { useCallback, useSyncExternalStore } from "react";

const never = () => false;
/** Whether a media query matches, kept up to date. False on the server. */
export function useMedia(query: string): boolean {
  const listen = useCallback(
    (tell: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", tell);
      return () => list.removeEventListener("change", tell);
    },
    [query],
  );
  return useSyncExternalStore(listen, () => window.matchMedia(query).matches, never);
}

/** Below this width the panel comes up from below. The same number stands in the style sheet. */
export const narrow = "(max-width: 919px)";
