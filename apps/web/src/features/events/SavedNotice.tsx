import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Origin } from "./pages";

// Long enough for the empty live region to be noticed before it is filled.
export const ANNOUNCE_AFTER_MS = 100;

const key = (page: Origin) => ["savedNotice", page];

// A title is private. It is carried to the next page in the query cache, which
// is memory only and is emptied whenever private content leaves the screen.
export function rememberSaved(
  queryClient: QueryClient,
  page: Origin,
  title: string,
) {
  queryClient.setQueryData(key(page), title);
}

// Says once that an event was saved.
export function SavedNotice({ page }: { page: Origin }) {
  const queryClient = useQueryClient();
  const [title] = useState(() => queryClient.getQueryData<string>(key(page)));
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (title === undefined) return;
    queryClient.removeQueries({ queryKey: key(page) });
    const timer = setTimeout(() => setShown(true), ANNOUNCE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [page, queryClient, title]);

  // Always present, so that screen readers announce what appears in it.
  return <p role="status">{shown && `${title} was saved.`}</p>;
}
