import { useEffect, useId, useRef, useState } from "react";
import { GeneralFailure, StartingUp } from "@/features/forms/messages";
import { useSubmitOnce } from "@/features/forms/useSubmitOnce";
import { useOfferUndo } from "@/features/undo/OfferUndo";
import { type Category, changeCategory, deleteCategory } from "./categories";
import { CategoryForm } from "./CategoryForm";

type Mode = "view" | "edit" | "confirmDelete";

export function CategoryRow({
  category,
  refresh,
  onRemoved,
}: {
  category: Category;
  // Reads the list again.
  refresh: () => Promise<void>;
  // Said once this category is gone from the server.
  onRemoved: () => void;
}) {
  const [mode, setMode] = useState<Mode>("view");
  // Set when editing finds that the category has been deleted elsewhere.
  const gone = useRef(false);
  // The button to give focus back to, once it is on screen again.
  const returnTo = useRef<"edit" | "delete" | null>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (mode !== "view" || !returnTo.current) return;
    // Focus is lost when the form that held it goes. If the person has moved
    // somewhere else meanwhile, leave them there.
    if (document.activeElement === document.body) {
      (returnTo.current === "edit" ? editRef : deleteRef).current?.focus();
    }
    returnTo.current = null;
  }, [mode]);

  function close(button: "edit" | "delete") {
    returnTo.current = button;
    setMode("view");
  }

  async function remove() {
    await refresh();
    onRemoved();
  }

  if (mode === "edit") {
    return (
      <li data-category={category.id}>
        <CategoryForm
          label={`Edit ${category.name}`}
          initial={category}
          submitLabel="Save"
          save={async (values) => {
            const outcome = await changeCategory(category.id, values);
            if (outcome.kind === "notFound") gone.current = true;
            return outcome;
          }}
          onSaved={async () => {
            await refresh();
            close("edit");
          }}
          onCancel={() => {
            close("edit");
            // Only now, so that the message and what was typed stayed to read.
            if (gone.current) remove();
          }}
        />
      </li>
    );
  }

  return (
    <li data-category={category.id}>
      {/* The color is never the only clue: the name is always beside it. */}
      <span
        aria-hidden="true"
        style={{
          display: "inline-block",
          width: "1em",
          height: "1em",
          border: "1px solid",
          background: category.color,
        }}
      />{" "}
      <strong>{category.name}</strong> <span>{category.color}</span>{" "}
      <span>
        {category.countsTowardWorkload
          ? "Counts toward workload"
          : "Does not count toward workload"}
      </span>{" "}
      {mode === "view" ? (
        <>
          <button
            ref={editRef}
            type="button"
            aria-label={`Edit ${category.name}`}
            onClick={() => setMode("edit")}
          >
            Edit
          </button>{" "}
          <button
            ref={deleteRef}
            type="button"
            aria-label={`Delete ${category.name}`}
            onClick={() => setMode("confirmDelete")}
          >
            Delete
          </button>
        </>
      ) : (
        <ConfirmDelete
          category={category}
          onDeleted={async () => {
            await remove();
            // Still here only if the list could not be read again.
            close("delete");
          }}
          onCancel={() => close("delete")}
        />
      )}
    </li>
  );
}

function ConfirmDelete({
  category,
  onDeleted,
  onCancel,
}: {
  category: Category;
  onDeleted: () => Promise<void>;
  onCancel: () => void;
}) {
  const [failure, setFailure] = useState<{ requestId?: string } | null>(null);
  const { sending, slow, busy, send } = useSubmitOnce();
  const questionId = useId();
  const offerUndo = useOfferUndo();

  function confirm() {
    if (busy()) return;
    setFailure(null);

    send(async () => {
      const outcome = await deleteCategory(category.id);
      if (outcome.kind === "deleted") {
        const { undo } = outcome;
        if (undo) {
          offerUndo({ ...undo, message: `${category.name} was deleted.` });
        }
        await onDeleted();
      } else setFailure(outcome);
      return true;
    });
  }

  return (
    <div role="group" aria-labelledby={questionId}>
      <p id={questionId}>Delete “{category.name}”?</p>
      {failure && <GeneralFailure requestId={failure.requestId} />}
      <button type="button" aria-disabled={sending} onClick={confirm}>
        {sending ? "Deleting…" : "Yes, delete"}
      </button>{" "}
      {/* Focus starts on the choice that loses nothing. */}
      <button
        type="button"
        autoFocus
        aria-describedby={questionId}
        aria-disabled={sending}
        onClick={() => {
          if (!busy()) onCancel();
        }}
      >
        Cancel
      </button>
      <StartingUp slow={slow} />
    </div>
  );
}
