"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import {
  CATEGORIES_KEY,
  listCategories,
} from "@/features/categories/categories";
import { readWeek } from "@/features/dates/dates";
import { LoadFailure } from "@/features/forms/LoadFailure";
import { EventEditor } from "./EventEditor";
import { getItem, ITEM_KEY } from "./events";
import { originOf, returnHref } from "./pages";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One event, ready to edit.
export function EventPage() {
  const { id } = useParams<{ id: string }>();
  const address = useSearchParams();
  const from = originOf(address.get("from"));
  const week = readWeek(address.get("week"));
  const valid = UUID.test(id);
  // Read when the page opens. Nothing reads it again while it is edited, except
  // the person's own Undo.
  const item = useQuery({
    queryKey: [...ITEM_KEY, id],
    queryFn: () => getItem(id),
    enabled: valid,
  });
  const categories = useQuery({
    queryKey: CATEGORIES_KEY,
    queryFn: listCategories,
  });
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Read since the page opened: an older copy could offer old values to edit.
  const fresh = [item, categories].every(
    (query) => query.isSuccess && query.isFetchedAfterMount,
  );
  const [opened, setOpened] = useState(false);
  if (fresh && item.data && !opened) setOpened(true);

  const missing =
    !valid || (!opened && item.isFetchedAfterMount && item.data === null);
  const failed = item.isError ? item : categories;

  // The button disappears while the next try is out, so focus moves first.
  function retry() {
    headingRef.current?.focus();
    if (item.isError) item.refetch();
    if (categories.isError) categories.refetch();
  }

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        {missing ? "Event not found" : "Edit event"}
      </h1>
      {missing ? (
        <>
          <p>It may have been deleted.</p>
          <p>
            <Link href={returnHref(from, week)}>
              Back to {from === "calendar" ? "Calendar" : "Today"}
            </Link>
          </p>
        </>
      ) : opened && categories.data ? (
        <EventEditor
          // A new one for each event.
          key={id}
          latest={item.data!}
          categories={categories.data}
          readCategories={() => categories.refetch()}
          from={from}
          week={week}
        />
      ) : failed.isError ? (
        <LoadFailure error={failed.error} onRetry={retry} />
      ) : (
        <p role="status">Loading…</p>
      )}
    </>
  );
}
