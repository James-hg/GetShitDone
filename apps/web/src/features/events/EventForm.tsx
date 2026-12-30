import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { Category } from "@/features/categories/categories";
import styles from "@/features/forms/forms.module.css";
import { GeneralFailure, StartingUp } from "@/features/forms/messages";
import { useSubmitOnce } from "@/features/forms/useSubmitOnce";
import { OCCURRENCES_KEY } from "@/features/occurrences/occurrences";
import { zoneChoices } from "@/features/preferences/preferences";
import { startingTimes } from "@/features/dates/dates";
import { type Place, placeOn, readPlace } from "@/features/dates/places";
import { useDevice } from "@/features/dates/useDevice";
import { KIND_NOUNS } from "@/features/kinds/kinds";
import { EventFields, missingWhen, placedErrors } from "./EventFields";
import { createEvent, type FieldErrors } from "./events";
import { originOf, returnHref } from "./pages";
import { returnPlace } from "./returnPlace";
import { rememberSaved } from "./SavedNotice";
import type { Values } from "./values";
import { isAllDay, lastDayOf, spanOf, whenOf } from "./when";

type Failure =
  // Where to look for the earlier version, if it is known.
  | { kind: "alreadySaved"; place: Place | null }
  | { kind: "failed"; requestId?: string };

export function EventForm({
  zone,
  categories,
}: {
  zone: string;
  categories: Category[];
}) {
  const address = useSearchParams();
  const from = originOf(address.get("from"));
  // What Calendar was showing, when it was a day or a month.
  const shown = readPlace(address);
  const device = useDevice();
  const [values, setValues] = useState<Values>(() => {
    const day = shown?.view === "day" ? shown.date : address.get("date");
    const { start, end } = startingTimes(new Date(), day);
    const lastDay = lastDayOf(start, end);
    return {
      type: "EVENT",
      title: "",
      allDay: false,
      start,
      end,
      length: 60,
      timezone: zone,
      firstDay: start.date,
      lastDay,
      days: spanOf(start.date, lastDay),
      categoryId: "",
      location: "",
      description: "",
    };
  });
  // One for this form, sent with every attempt, so that it is saved only once.
  const [key] = useState(() => crypto.randomUUID());
  // Where the first attempt that got no answer would be found.
  const unanswered = useRef<Place | null>(null);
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

    const { location, description } = values;
    const missing = missingWhen(values);
    setErrors(missing);
    setFailure(null);
    if (Object.keys(missing).length > 0) return;

    const day = isAllDay(values) ? values.firstDay : values.start.date;
    const body = {
      type: values.type,
      title: values.title,
      ...whenOf(values),
      categoryId: values.categoryId || null,
      ...(location && { location }),
      ...(description && { description }),
    };

    send(async () => {
      const outcome = await createEvent(key, body);
      if (outcome.kind === "saved") {
        await queryClient.invalidateQueries({ queryKey: OCCURRENCES_KEY });
        // Someone who has moved on is left where they are.
        if (onScreen.current) {
          rememberSaved(queryClient, from, outcome.item.title);
          // In place of the form, so that Back does not return to it.
          const place =
            from === "calendar"
              ? await returnPlace(shown, outcome.item, device.zone)
              : null;
          if (onScreen.current) router.replace(returnHref(from, place));
        }
        return false;
      }
      if (outcome.kind === "invalidFields") {
        const placed = placedErrors(outcome.fieldErrors, values);
        setErrors(placed);
        if (Object.keys(placed).length === 0) {
          setFailure({ kind: "failed", requestId: outcome.requestId });
        }
      } else if (outcome.kind === "alreadySaved") {
        await queryClient.invalidateQueries({ queryKey: OCCURRENCES_KEY });
        setFailure({ kind: "alreadySaved", place: unanswered.current });
      } else {
        if (outcome.kind === "noAnswer") {
          unanswered.current ??= placeOn(shown?.view ?? "week", day);
        }
        setFailure({ kind: "failed", requestId: outcome.requestId });
      }
      return true;
    });
  }

  return (
    <form
      ref={formRef}
      className={styles.form}
      noValidate
      onSubmit={handleSubmit}
    >
      <EventFields
        values={values}
        setValues={setValues}
        errors={errors}
        setErrors={setErrors}
        zones={zoneChoices(zone)}
        categories={categories}
      />

      {failure?.kind === "alreadySaved" && (
        <p role="alert">
          An earlier version of this {KIND_NOUNS[values.type]} was already
          saved.{" "}
          <Link href={returnHref("calendar", failure.place)}>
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
