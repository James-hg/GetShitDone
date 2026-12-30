// The fields of an event, shared by the form that adds one and the page that
// changes one.
import type { Dispatch, SetStateAction } from "react";
import type { Category } from "@/features/categories/categories";
import { addMinutes, type DateAndTime } from "@/features/dates/dates";
import styles from "@/features/forms/forms.module.css";
import { type Field, TextField } from "@/features/forms/TextField";
import type { FieldError, FieldErrors } from "./events";
import { lengthOf, type Values } from "./values";

// What is typed here is private: the browser should not keep it to suggest
// later.
const TITLE: Field<"title"> = {
  name: "title",
  label: "Title",
  type: "text",
  autoComplete: "off",
  emptyMessage: "Enter a title",
};
const LOCATION: Field<"location"> = {
  name: "location",
  label: "Location",
  type: "text",
  autoComplete: "off",
  emptyMessage: "",
  optional: true,
};

type Side = "start" | "end";

function changeTimes(values: Values, side: Side, value: DateAndTime): Values {
  if (side === "start") {
    const end =
      values.length === null ? null : addMinutes(value, values.length);
    return { ...values, start: value, end: end ?? values.end };
  }
  return { ...values, end: value, length: lengthOf(values.start, value) };
}

// Moving the start can put it back before an end that was left behind. That
// length counts only once the field is left: a half typed year is not one.
function settle(values: Values): Values {
  return values.length === null
    ? { ...values, length: lengthOf(values.start, values.end) }
    : values;
}

const emptyParts = (value: DateAndTime) =>
  (["date", "time"] as const).filter((part) => !value[part]);

// Without these there is no request to make. The server owns the rest.
export function missingTimes({ start, end }: Values): FieldErrors {
  const missing: FieldErrors = {};
  const startEmpty = emptyParts(start);
  if (startEmpty.length > 0) {
    missing.startLocal = {
      messages: ["Enter a start date and time"],
      parts: startEmpty,
    };
  }
  const endEmpty = emptyParts(end);
  if (endEmpty.length > 0) {
    missing.endLocal = {
      messages: ["Enter an end date and time"],
      parts: endEmpty,
    };
  }
  return missing;
}

export function EventFields({
  values,
  setValues,
  errors,
  setErrors,
  zones,
  categories,
}: {
  values: Values;
  setValues: Dispatch<SetStateAction<Values>>;
  errors: FieldErrors;
  setErrors: Dispatch<SetStateAction<FieldErrors>>;
  zones: string[];
  categories: Category[];
}) {
  const set = (name: "title" | "location" | "timezone" | "categoryId") => {
    return (value: string) =>
      setValues((current) => ({ ...current, [name]: value }));
  };

  // The button goes with the message, so focus moves to what it filled in.
  function applySuggestion(side: Side, suggestion: string) {
    const [date = "", time = ""] = suggestion.split("T");
    setValues((current) => changeTimes(current, side, { date, time }));
    document.getElementById(`${side}-time`)?.focus();
    setErrors((current) => {
      const rest = { ...current };
      delete rest[side === "start" ? "startLocal" : "endLocal"];
      return rest;
    });
  }

  function timeFields(side: Side, label: string, error?: FieldError) {
    const value = values[side];
    const errorId = `${side}-error`;
    const inputs = [
      { part: "date" as const, name: `${label} date` },
      { part: "time" as const, name: `${label} time` },
    ];
    const suggestion = error?.suggestion;
    return (
      <div className={styles.field}>
        {inputs.map(({ part, name }) => {
          // The API refuses both together. Only an empty one is wrong alone.
          const invalid = error && (error.parts?.includes(part) ?? true);
          return (
            <div key={part} className={styles.field}>
              <label htmlFor={`${side}-${part}`}>{name}</label>
              <input
                id={`${side}-${part}`}
                type={part}
                value={value[part]}
                required
                aria-invalid={invalid ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onBlur={() => setValues(settle)}
                onChange={(event) => {
                  const next = event.target.value;
                  setValues((current) =>
                    changeTimes(current, side, {
                      ...current[side],
                      [part]: next,
                    }),
                  );
                }}
              />
            </div>
          );
        })}
        {error && <span id={errorId}>{error.messages.join(". ")}</span>}
        {suggestion && (
          <button
            type="button"
            onClick={() => applySuggestion(side, suggestion)}
          >
            {label} at{" "}
            {suggestion.startsWith(`${value.date}T`)
              ? suggestion.slice(value.date.length + 1)
              : suggestion.replace("T", " ")}
          </button>
        )}
      </div>
    );
  }

  function inputProps(name: "timezone" | "categoryId" | "description") {
    const error = errors[name];
    return {
      id: name,
      name,
      value: values[name],
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${name}-error` : undefined,
    };
  }

  const errorOf = (name: "timezone" | "categoryId" | "description") =>
    errors[name] && (
      <span id={`${name}-error`}>{errors[name].messages.join(". ")}</span>
    );

  return (
    <>
      <TextField
        field={TITLE}
        messages={errors.title?.messages}
        value={values.title}
        onChange={set("title")}
      />
      {timeFields("start", "Start", errors.startLocal)}
      {timeFields("end", "End", errors.endLocal)}
      <div className={styles.field}>
        <label htmlFor="timezone">Time zone</label>
        <select
          {...inputProps("timezone")}
          onChange={(event) => set("timezone")(event.target.value)}
        >
          {zones.map((one) => (
            <option key={one} value={one}>
              {one}
            </option>
          ))}
        </select>
        {errorOf("timezone")}
      </div>
      <div className={styles.field}>
        <label htmlFor="categoryId">Category</label>
        <select
          {...inputProps("categoryId")}
          onChange={(event) => set("categoryId")(event.target.value)}
        >
          <option value="">None</option>
          {categories.map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </select>
        {errorOf("categoryId")}
      </div>
      <TextField
        field={LOCATION}
        messages={errors.location?.messages}
        value={values.location}
        onChange={set("location")}
      />
      <div className={styles.field}>
        <label htmlFor="description">Description</label>
        <textarea
          {...inputProps("description")}
          rows={4}
          autoComplete="off"
          onChange={(event) => {
            const description = event.target.value;
            setValues((current) => ({ ...current, description }));
          }}
        />
        {errorOf("description")}
      </div>
    </>
  );
}
