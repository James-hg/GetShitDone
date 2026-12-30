// The fields of an item, shared by the form that adds one and the page that
// changes one.
import type { Dispatch, SetStateAction } from "react";
import type { Category } from "@/features/categories/categories";
import type { DateAndTime } from "@/features/dates/dates";
import styles from "@/features/forms/forms.module.css";
import { type Field, TextField } from "@/features/forms/TextField";
import {
  canBeAllDay,
  type Kind,
  KIND_MEANINGS,
  KIND_NAMES,
  KINDS,
} from "@/features/kinds/kinds";
import type { FieldError, FieldErrors, FieldName } from "./events";
import type { Values } from "./values";
import { changeDays, changeTimes, isAllDay, settle, switched } from "./when";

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

// The fields on screen for these values, which a message can sit beside.
function shownFields(values: Values): FieldName[] {
  const fields: FieldName[] = [
    "type",
    "title",
    "categoryId",
    "location",
    "description",
  ];
  if (canBeAllDay(values.type)) fields.push("allDay");
  if (isAllDay(values)) {
    fields.push("startDate");
    if (values.type !== "REMINDER") fields.push("endDate");
  } else {
    fields.push("startLocal", "timezone");
    if (values.type !== "REMINDER") fields.push("endLocal");
  }
  return fields;
}

const only = (errors: FieldErrors, fields: FieldName[]): FieldErrors =>
  Object.fromEntries(
    Object.entries(errors).filter(([name]) =>
      fields.includes(name as FieldName),
    ),
  );

// The server's messages, each beside a field that is on screen. Empty if none
// of them can be shown.
export function placedErrors(errors: FieldErrors, values: Values): FieldErrors {
  const placed = { ...errors };
  // A reminder's one day is also where it ends.
  if (isAllDay(values) && values.type === "REMINDER") {
    placed.startDate ??= placed.endDate;
  }
  // A kind that has no "All day" to say it beside.
  if (!canBeAllDay(values.type)) placed.type ??= placed.allDay;
  return only(placed, shownFields(values));
}

const emptyParts = (value: DateAndTime) =>
  (["date", "time"] as const).filter((part) => !value[part]);

// Without these there is no request to make. The server owns the rest.
export function missingWhen(values: Values): FieldErrors {
  const missing: FieldErrors = {};
  if (isAllDay(values)) {
    const one = values.type === "REMINDER";
    if (!values.firstDay) {
      missing.startDate = {
        messages: [one ? "Enter a date" : "Enter the first day"],
      };
    }
    if (!one && !values.lastDay) {
      missing.endDate = { messages: ["Enter the last day"] };
    }
    return missing;
  }
  const one = values.type === "REMINDER";
  const startEmpty = emptyParts(values.start);
  if (startEmpty.length > 0) {
    missing.startLocal = {
      messages: [one ? "Enter a date and time" : "Enter a start date and time"],
      parts: startEmpty,
    };
  }
  const endEmpty = emptyParts(values.end);
  if (!one && endEmpty.length > 0) {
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
  const allDay = isAllDay(values);
  const reminder = values.type === "REMINDER";
  const set = (name: "title" | "location" | "timezone" | "categoryId") => {
    return (value: string) =>
      setValues((current) => ({ ...current, [name]: value }));
  };

  // Messages go with the fields that are no longer there.
  function switchTo(change: Partial<Pick<Values, "type" | "allDay">>) {
    const next = switched(values, change);
    setValues(next);
    setErrors((current) => {
      const shown = only(current, shownFields(next));
      // What was wrong with the kind was about the one that was chosen.
      if (change.type) delete shown.type;
      return shown;
    });
  }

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

  function timeFields(
    side: Side,
    names: { date: string; time: string },
    error?: FieldError,
  ) {
    const value = values[side];
    const errorId = `${side}-error`;
    const suggestion = error?.suggestion;
    return (
      <div className={styles.field}>
        {(["date", "time"] as const).map((part) => {
          // The API refuses both together. Only an empty one is wrong alone.
          const invalid = error && (error.parts?.includes(part) ?? true);
          return (
            <div key={part} className={styles.field}>
              <label htmlFor={`${side}-${part}`}>{names[part]}</label>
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
            {side === "end" ? "End" : reminder ? "Set" : "Start"} at{" "}
            {suggestion.startsWith(`${value.date}T`)
              ? suggestion.slice(value.date.length + 1)
              : suggestion.replace("T", " ")}
          </button>
        )}
      </div>
    );
  }

  function dayField(side: "first" | "last", label: string) {
    const name = side === "first" ? "startDate" : "endDate";
    const error = errors[name];
    return (
      <div className={styles.field}>
        <label htmlFor={name}>{label}</label>
        <input
          id={name}
          type="date"
          value={side === "first" ? values.firstDay : values.lastDay}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${name}-error` : undefined}
          onBlur={() => setValues(settle)}
          onChange={(event) => {
            const date = event.target.value;
            setValues((current) => changeDays(current, side, date));
          }}
        />
        {error && <span id={`${name}-error`}>{error.messages.join(". ")}</span>}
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

  const errorOf = (
    name: "type" | "allDay" | "timezone" | "categoryId" | "description",
  ) =>
    errors[name] && (
      <span id={`${name}-error`}>{errors[name].messages.join(". ")}</span>
    );

  return (
    <>
      <div className={styles.field}>
        <label htmlFor="type">Kind</label>
        <select
          id="type"
          name="type"
          value={values.type}
          aria-invalid={errors.type ? true : undefined}
          aria-describedby={
            errors.type ? "type-meaning type-error" : "type-meaning"
          }
          onChange={(event) => switchTo({ type: event.target.value as Kind })}
        >
          {KINDS.map((one) => (
            <option key={one} value={one}>
              {KIND_NAMES[one]}
            </option>
          ))}
        </select>
        <span id="type-meaning">{KIND_MEANINGS[values.type]}</span>
        {errorOf("type")}
      </div>
      <TextField
        field={TITLE}
        messages={errors.title?.messages}
        value={values.title}
        onChange={set("title")}
      />
      {canBeAllDay(values.type) && (
        <div className={styles.field}>
          <label>
            <input
              type="checkbox"
              checked={values.allDay}
              aria-invalid={errors.allDay ? true : undefined}
              aria-describedby={errors.allDay ? "allDay-error" : undefined}
              onChange={(event) => switchTo({ allDay: event.target.checked })}
            />{" "}
            All day
          </label>
          {errorOf("allDay")}
        </div>
      )}
      {allDay ? (
        reminder ? (
          dayField("first", "Date")
        ) : (
          <>
            {dayField("first", "First day")}
            {dayField("last", "Last day")}
          </>
        )
      ) : reminder ? (
        timeFields("start", { date: "Date", time: "Time" }, errors.startLocal)
      ) : (
        <>
          {timeFields(
            "start",
            { date: "Start date", time: "Start time" },
            errors.startLocal,
          )}
          {timeFields(
            "end",
            { date: "End date", time: "End time" },
            errors.endLocal,
          )}
        </>
      )}
      {!allDay && (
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
      )}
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
