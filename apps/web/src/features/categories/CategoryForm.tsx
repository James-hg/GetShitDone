import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import {
  emptyFieldErrors,
  readValues,
  useFocusFirstError,
} from "@/features/forms/fields";
import styles from "@/features/forms/forms.module.css";
import { GeneralFailure, StartingUp } from "@/features/forms/messages";
import { type Field, TextField } from "@/features/forms/TextField";
import { useSubmitOnce } from "@/features/forms/useSubmitOnce";
import type {
  CategoryValues,
  FieldErrors,
  SaveFailure,
  SaveOutcome,
} from "./categories";

const FIELDS: Field<"name" | "color">[] = [
  {
    name: "name",
    label: "Name",
    type: "text",
    autoComplete: "off",
    emptyMessage: "Enter a name",
  },
  {
    name: "color",
    label: "Color",
    type: "color",
    autoComplete: "off",
    emptyMessage: "Choose a color",
  },
];

// The fields of one category, for adding and for editing.
export function CategoryForm({
  label,
  initial,
  submitLabel,
  save,
  onSaved,
  onCancel,
}: {
  label: string;
  initial: CategoryValues;
  submitLabel: string;
  save: (values: CategoryValues) => Promise<SaveOutcome>;
  onSaved: (form: HTMLFormElement) => Promise<void>;
  // Given only when editing, which also moves focus into the form.
  onCancel?: () => void;
}) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<Exclude<
    SaveFailure,
    { kind: "invalidFields" }
  > | null>(null);
  const { sending, slow, busy, send } = useSubmitOnce();
  const formRef = useRef<HTMLFormElement>(null);
  const idPrefix = useId();
  const editing = onCancel !== undefined;

  useFocusFirstError(formRef, FIELDS, errors);

  useEffect(() => {
    if (!editing) return;
    const name = formRef.current?.elements.namedItem("name");
    if (name instanceof HTMLInputElement) name.focus();
  }, [editing]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy()) return;

    const form = event.currentTarget;
    const values = readValues(form, FIELDS);
    const empty = emptyFieldErrors(FIELDS, values);
    setErrors(empty);
    setFailure(null);
    if (Object.keys(empty).length > 0) return;
    const countsTowardWorkload = new FormData(form).has("countsTowardWorkload");

    send(async () => {
      const outcome = await save({ ...values, countsTowardWorkload });
      if (outcome.kind === "saved") await onSaved(form);
      else if (outcome.kind === "invalidFields") {
        setErrors(outcome.fieldErrors);
      } else setFailure(outcome);
      return true;
    });
  }

  const workloadId = `${idPrefix}countsTowardWorkload`;
  const workloadError = errors.countsTowardWorkload;

  return (
    <form
      ref={formRef}
      className={styles.form}
      aria-label={label}
      noValidate
      onSubmit={handleSubmit}
    >
      {FIELDS.map((field) => (
        <TextField
          key={field.name}
          field={field}
          idPrefix={idPrefix}
          defaultValue={initial[field.name]}
          messages={errors[field.name]}
        />
      ))}
      <div className={styles.field}>
        <label htmlFor={workloadId}>
          <input
            id={workloadId}
            name="countsTowardWorkload"
            type="checkbox"
            defaultChecked={initial.countsTowardWorkload}
            aria-describedby={workloadError ? `${workloadId}-error` : undefined}
          />{" "}
          Counts toward workload
        </label>
        {workloadError && (
          <span id={`${workloadId}-error`}>{workloadError.join(". ")}</span>
        )}
      </div>

      {failure?.kind === "notFound" && (
        <p role="alert">This category no longer exists.</p>
      )}
      {failure?.kind === "failed" && (
        <GeneralFailure requestId={failure.requestId} />
      )}

      {/* aria-disabled, unlike disabled, leaves the button focused. */}
      <button type="submit" aria-disabled={sending}>
        {sending ? "Saving…" : submitLabel}
      </button>
      {onCancel && (
        <button
          type="button"
          aria-disabled={sending}
          onClick={() => {
            if (!busy()) onCancel();
          }}
        >
          Cancel
        </button>
      )}

      <StartingUp slow={slow} />
    </form>
  );
}
