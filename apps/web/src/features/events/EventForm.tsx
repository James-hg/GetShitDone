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
import { mondayOf, startingTimes } from "@/features/dates/dates";
import { EventFields, missingTimes } from "./EventFields";
import { createEvent, type FieldErrors } from "./events";
import { originOf, returnHref } from "./pages";
import { rememberSaved } from "./SavedNotice";
import { joined, type Values } from "./values";

type Failure =
  // The week to look in for the earlier version, if it is known.
  | { kind: "alreadySaved"; week: string | null }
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
  const [values, setValues] = useState<Values>(() => ({
    title: "",
    ...startingTimes(new Date(), address.get("date")),
    length: 60,
    timezone: zone,
    categoryId: "",
    location: "",
    description: "",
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

    const { start, end, location, description } = values;
    const missing = missingTimes(values);
    setErrors(missing);
    setFailure(null);
    if (Object.keys(missing).length > 0) return;

    const body = {
      type: "EVENT" as const,
      title: values.title,
      timezone: values.timezone,
      startLocal: joined(start),
      endLocal: joined(end),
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
