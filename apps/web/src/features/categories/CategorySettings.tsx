import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { LoadFailure } from "@/features/forms/LoadFailure";
import { CATEGORIES_KEY, createCategory, listCategories } from "./categories";
import { CategoryForm } from "./CategoryForm";
import { CategoryRow } from "./CategoryRow";

const NEW_CATEGORY = {
  name: "",
  color: "#2563eb",
  countsTowardWorkload: false,
};

export function CategorySettings() {
  const { data, error, isError, refetch } = useQuery({
    queryKey: CATEGORIES_KEY,
    queryFn: listCategories,
  });
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
  // The category that was removed, and the one that was beside it.
  const [removed, setRemoved] = useState<{ id: string; beside?: string }>();
  // The removal that focus has already been dealt with for.
  const handled = useRef<typeof removed>(undefined);
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Waits until the row is off the screen, then gives focus, which went with it,
  // to the next category, or else to the form for a new one.
  useEffect(() => {
    if (!removed || handled.current === removed) return;
    if (data?.some((category) => category.id === removed.id)) return;
    handled.current = removed;
    if (document.activeElement === document.body) {
      const section = sectionRef.current;
      const next =
        section?.querySelector<HTMLElement>(
          `[data-category="${removed.beside}"] button`,
        ) ??
        section?.querySelector<HTMLElement>(
          'form[aria-label="Add a category"] input[name="name"]',
        );
      (next ?? headingRef.current)?.focus();
    }
  }, [removed, data]);

  // The button disappears while the next try is out, so focus moves first.
  function retry() {
    headingRef.current?.focus();
    refetch();
  }

  return (
    <section ref={sectionRef} aria-labelledby="categories-heading">
      <h2 id="categories-heading" ref={headingRef} tabIndex={-1}>
        Categories
      </h2>
      {isError && <LoadFailure error={error} onRetry={retry} />}
      {!data && !isError && <p role="status">Loading…</p>}
      {data && (
        <>
          {data.length === 0 && <p>You have no categories.</p>}
          <ul aria-labelledby="categories-heading">
            {data.map((category, index) => (
              <CategoryRow
                key={category.id}
                category={category}
                refresh={refresh}
                onRemoved={() =>
                  setRemoved({
                    id: category.id,
                    beside: (data[index + 1] ?? data[index - 1])?.id,
                  })
                }
              />
            ))}
          </ul>
          <h3>Add a category</h3>
          <CategoryForm
            label="Add a category"
            initial={NEW_CATEGORY}
            submitLabel="Add category"
            save={createCategory}
            onSaved={async (form) => {
              await refresh();
              form.reset();
              // Ready for the next one, unless the person has moved elsewhere.
              const focused = document.activeElement;
              if (focused === document.body || form.contains(focused)) {
                form.querySelector<HTMLInputElement>('[name="name"]')?.focus();
              }
            }}
          />
        </>
      )}
    </section>
  );
}
