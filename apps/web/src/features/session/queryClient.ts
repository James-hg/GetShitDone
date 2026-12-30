import { focusManager, QueryClient } from "@tanstack/react-query";

// The library only notices a page that was hidden. A window can also lose focus
// to another and get it back while staying in view.
focusManager.setEventListener((onFocus) => {
  // Pages are also rendered on the server, which has no window.
  if (typeof window === "undefined") return;
  const events = ["focus", "visibilitychange"];
  const listener = () => onFocus();
  events.forEach((name) => window.addEventListener(name, listener));
  return () =>
    events.forEach((name) => window.removeEventListener(name, listener));
});

export function newQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // A sleeping API answers slowly; it does not fail. Retrying would only
        // hide real errors.
        retry: false,
        // Otherwise TanStack Query waits, silently, while the browser believes
        // it is offline, instead of failing with a way to try again.
        networkMode: "always",
        // Data is read again when a page opens and after a change. A refetch at
        // any other moment could take away a row someone is editing. Today and
        // Calendar, where nothing is edited, ask for it on focus themselves.
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
    },
  });
}
