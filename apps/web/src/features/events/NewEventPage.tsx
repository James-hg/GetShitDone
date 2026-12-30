"use client";

import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import {
  CATEGORIES_KEY,
  listCategories,
} from "@/features/categories/categories";
import { LoadFailure } from "@/features/forms/LoadFailure";
import {
  getPreferences,
  PREFERENCES_KEY,
} from "@/features/preferences/preferences";
import { EventForm } from "./EventForm";

export function NewEventPage() {
  const preferences = useQuery({
    queryKey: PREFERENCES_KEY,
    queryFn: getPreferences,
  });
  const categories = useQuery({
    queryKey: CATEGORIES_KEY,
    queryFn: listCategories,
  });
  const headingRef = useRef<HTMLHeadingElement>(null);
  const failed = preferences.isError ? preferences : categories;
  // Read since the page opened: an older copy could offer a zone that has been
  // changed, or a category that has been deleted.
  const fresh = [preferences, categories].every(
    (query) => query.isSuccess && query.isFetchedAfterMount,
  );

  // The button disappears while the next try is out, so focus moves first.
  function retry() {
    headingRef.current?.focus();
    if (preferences.isError) preferences.refetch();
    if (categories.isError) categories.refetch();
  }

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        Add event
      </h1>
      {fresh && preferences.data && categories.data ? (
        <EventForm
          zone={preferences.data.timezone}
          categories={categories.data}
        />
      ) : failed.isError ? (
        <LoadFailure error={failed.error} onRetry={retry} />
      ) : (
        <p role="status">Loading…</p>
      )}
    </>
  );
}
