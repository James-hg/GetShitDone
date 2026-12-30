import { useQuery } from "@tanstack/react-query";
import {
  CATEGORIES_KEY,
  type Category,
  listCategories,
} from "@/features/categories/categories";
import {
  listOccurrences,
  type Occurrence,
  OCCURRENCES_KEY,
} from "./occurrences";

export type Shown = Occurrence & { category?: Category };

// The events between two dates, each with its category. Unlike Settings, these
// are read again when the window gets focus, as nothing here is being edited.
// The events last read stay on screen meanwhile, and after a failed read.
export function useOccurrences(from: string, to: string, zone: string) {
  const occurrences = useQuery({
    queryKey: [...OCCURRENCES_KEY, from, to, zone],
    queryFn: () => listOccurrences(from, to, zone),
    refetchOnWindowFocus: true,
  });
  const categories = useQuery({
    queryKey: CATEGORIES_KEY,
    queryFn: listCategories,
    refetchOnWindowFocus: true,
  });
  const failed = occurrences.isError ? occurrences : categories;

  // Without categories the events are still worth showing.
  const events: Shown[] | undefined = categories.isFetched
    ? occurrences.data?.map((one) => ({
        ...one,
        category: categories.data?.find(({ id }) => id === one.categoryId),
      }))
    : undefined;

  return {
    events,
    isError: failed.isError,
    error: failed.error,
    retry() {
      if (occurrences.isError) occurrences.refetch();
      if (categories.isError) categories.refetch();
    },
  };
}
