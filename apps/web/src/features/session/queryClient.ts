import { QueryClient } from "@tanstack/react-query";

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
        // any other moment could take away a row someone is editing.
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
    },
  });
}
