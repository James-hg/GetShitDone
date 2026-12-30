import { useSyncExternalStore } from "react";

// Wide enough for seven columns side by side.
const WIDE = "(min-width: 64rem)";

const media = () => window.matchMedia?.(WIDE);

function subscribe(changed: () => void) {
  const found = media();
  found?.addEventListener("change", changed);
  return () => found?.removeEventListener("change", changed);
}

export const useWide = () =>
  useSyncExternalStore(
    subscribe,
    () => media()?.matches ?? false,
    () => false,
  );
