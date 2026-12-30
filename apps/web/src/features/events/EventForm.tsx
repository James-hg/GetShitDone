import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { Category } from "@/features/categories/categories";
import styles from "@/features/forms/forms.module.css";
import { GeneralFailure, StartingUp } from "@/features/forms/messages";
import { type Field, TextField } from "@/features/forms/TextField";
import { useSubmitOnce } from "@/features/forms/useSubmitOnce";
import { OCCURRENCES_KEY } from "@/features/occurrences/occurrences";
import { zoneChoices } from "@/features/preferences/preferences";
import {
  addMinutes,
  type DateAndTime,
  minutesBetween,
  mondayOf,
  startingTimes,
} from "@/features/dates/dates";
import { createEvent, type FieldError, type FieldErrors } from "./events";
import { originOf, returnHref } from "./pages";
import { rememberSaved } from "./SavedNotice";

const TITLE: Field<"title"> = {
  name: "title",
  label: "Title",
  type: "text",
  // A title is private: the browser should not keep it to suggest later.
  autoComplete: "off",
  emptyMessage: "Enter a title",
};

type Side = "start" | "end";
type Times = {
  start: DateAndTime;
  end: DateAndTime;
  // How long the event is, which a new start keeps. Null while the end is empty
  // or not after the start, when there is no length to keep.
  length: number | null;
};
type Failure =
  // The week to look in for the earlier version, if it is known.
  | { kind: "alreadySaved"; week: string | null }
  | { kind: "failed"; requestId?: string };

const emptyParts = (value: DateAndTime) =>
  (["date", "time"] as const).filter((part) => !value[part]);

function lengthOf(start: DateAndTime, end: DateAndTime): number | null {
  const minutes = minutesBetween(start, end);
  return minutes !== null && minutes > 0 ? minutes : null;
}

function changeTimes(times: Times, side: Side, value: DateAndTime): Times {
  if (side === "start") {
    const end = times.length === null ? null : addMinutes(value, times.length);
    return { ...times, start: value, end: end ?? times.end };
  }
  return { ...times, end: value, length: lengthOf(times.start, value) };
}

// Moving the start can put it back before an end that was left behind. That
// length counts only once the field is left: a half typed year is not one.
function settle(times: Times): Times {
  return times.length === null
    ? { ...times, length: lengthOf(times.start, times.end) }
    : times;
}

export function EventForm({
  zone,
  categories,
}: {
  zone: string;
  categories: Category[];
}) {
  const address = useSearchParams();
  const from = originOf(address.get("from"));
  const [times, setTimes] = useState<Times>(() => ({
    ...startingTimes(new Date(), address.get("date")),
    length: 60,
  }));
  // One for this form, sent with every attempt, so that it is saved only once.
  const [key] = useState(() => crypto.randomUUID());
  // The week of the first attempt that got no answer.
  const unansweredWeek = useRef<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const { sending, slow, busy, send } = useSubmitOnce();
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const queryClient = useQueryClient();
  const onScreen = useRef(true);

  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  // Runs once the messages are on screen, so they are read out with the field.
  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [errors]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy()) return;

    const values = new FormData(event.currentTarget);
    const { start, end } = times;
    // Without these there is no request to make. The server owns the rest.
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
    setErrors(missing);
    setFailure(null);
    if (Object.keys(missing).length > 0) return;

    const body = {
      type: "EVENT" as const,
      title: String(values.get("title")),
      timezone: String(values.get("timezone")),
      startLocal: `${start.date}T${start.time}`,
      endLocal: `${end.date}T${end.time}`,
      categoryId: String(values.get("categoryId")) || null,
    };

    send(async () => {
      const outcome = await createEvent(key, body);
      if (outcome.kind === "saved") {
        await queryClient.invalidateQueries({ queryKey: OCCURRENCES_KEY });
        // Someone who has moved on is left where they are.
        if (onScreen.current) {
          rememberSaved(queryClient, from, outcome.title);
          // In place of the form, so that Back does not return to it.
          router.replace(returnHref(from, mondayOf(start.date)));
        }
        return false;
      }
      if (outcome.kind === "invalidFields") setErrors(outcome.fieldErrors);
      else if (outcome.kind === "alreadySaved") {
        await queryClient.invalidateQueries({ queryKey: OCCURRENCES_KEY });
        setFailure({ kind: "alreadySaved", week: unansweredWeek.current });
      } else {
        if (outcome.kind === "noAnswer") {
          unansweredWeek.current ??= mondayOf(start.date);
        }
        setFailure({ kind: "failed", requestId: outcome.requestId });
      }
      return true;
    });
  }

  // The button goes with the message, so focus moves to what it filled in.
  function applySuggestion(side: Side, suggestion: string) {
    const [date = "", time = ""] = suggestion.split("T");
    setTimes((current) => changeTimes(current, side, { date, time }));
    document.getElementById(`${side}-time`)?.focus();
    setErrors((current) => {
      const rest = { ...current };
      delete rest[side === "start" ? "startLocal" : "endLocal"];
      return rest;
    });
  }

  function timeFields(side: Side, label: string, error?: FieldError) {
    const value = times[side];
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
                onBlur={() => setTimes(settle)}
                onChange={(event) => {
                  const next = event.target.value;
                  setTimes((current) =>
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

  function selectProps(name: "timezone" | "categoryId") {
    const error = errors[name];
    return {
      id: name,
      name,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${name}-error` : undefined,
    };
  }

  const selectError = (name: "timezone" | "categoryId") =>
    errors[name] && (
      <span id={`${name}-error`}>{errors[name].messages.join(". ")}</span>
    );

  return (
    <form
      ref={formRef}
      className={styles.form}
      noValidate
      onSubmit={handleSubmit}
    >
      <TextField field={TITLE} messages={errors.title?.messages} />
      {timeFields("start", "Start", errors.startLocal)}
      {timeFields("end", "End", errors.endLocal)}
      <div className={styles.field}>
        <label htmlFor="timezone">Time zone</label>
        <select {...selectProps("timezone")} defaultValue={zone}>
          {zoneChoices(zone).map((one) => (
            <option key={one} value={one}>
              {one}
            </option>
          ))}
        </select>
        {selectError("timezone")}
      </div>
      <div className={styles.field}>
        <label htmlFor="categoryId">Category</label>
        <select {...selectProps("categoryId")} defaultValue="">
          <option value="">None</option>
          {categories.map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </select>
        {selectError("categoryId")}
      </div>

      {failure?.kind === "alreadySaved" && (
        <p role="alert">
          An earlier version of this event was already saved.{" "}
          <Link href={returnHref("calendar", failure.week)}>
            See it in Calendar
          </Link>
        </p>
      )}
      {failure?.kind === "failed" && (
        <GeneralFailure requestId={failure.requestId} />
      )}

      {/* aria-disabled, unlike disabled, leaves the button focused. */}
      <button type="submit" aria-disabled={sending}>
        {sending ? "Saving…" : "Save"}
      </button>

      <StartingUp slow={slow} />
    </form>
  );
}
