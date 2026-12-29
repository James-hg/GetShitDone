import { type RefObject, useEffect } from "react";
import type { Errors, Field } from "./TextField";

export function readValues<Name extends string>(
  form: HTMLFormElement,
  fields: Field<Name>[],
) {
  const data = new FormData(form);
  return Object.fromEntries(
    fields.map((field) => [field.name, String(data.get(field.name))]),
  ) as Record<Name, string>;
}

// The server owns every other rule.
export function emptyFieldErrors<Name extends string>(
  fields: Field<Name>[],
  values: Record<Name, string>,
): Errors<Name> {
  const errors: Errors<Name> = {};
  for (const field of fields) {
    if (values[field.name] === "") errors[field.name] = [field.emptyMessage];
  }
  return errors;
}

// Runs once the messages are on screen, so they are read out with the field.
// "fields" is in the order they appear, which decides where focus goes.
export function useFocusFirstError<Name extends string>(
  formRef: RefObject<HTMLFormElement | null>,
  fields: Field<Name>[],
  errors: Errors<Name>,
) {
  useEffect(() => {
    const first = fields.find((field) => errors[field.name]);
    if (!first) return;
    const input = formRef.current?.elements.namedItem(first.name);
    if (input instanceof HTMLInputElement) input.focus();
  }, [formRef, fields, errors]);
}
