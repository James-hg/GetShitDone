import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { Category } from "@/features/categories/categories";
import { mondayOf } from "@/features/dates/dates";
import styles from "@/features/forms/forms.module.css";
import { GeneralFailure, StartingUp } from "@/features/forms/messages";
import { useSubmitOnce } from "@/features/forms/useSubmitOnce";
import { OCCURRENCES_KEY } from "@/features/occurrences/occurrences";
import { zoneChoices } from "@/features/preferences/preferences";
import { useOfferUndo } from "@/features/undo/OfferUndo";
import { EventFields, missingTimes } from "./EventFields";
import {
  changeItem,
  deleteItem,
  type FieldErrors,
  getItem,
  type Item,
} from "./events";
import { type Origin, returnHref } from "./pages";
import { rememberSaved } from "./SavedNotice";
import {
  changeOf,
  differingParts,
  editedParts,
  PART_NAMES,
  type Part,
  partWords,
  type Values,
  valuesOf,
  withParts,
} from "./values";

type Notice =
  // It has changed elsewhere. "saved" is how it is now.
  | { kind: "changed"; saved: Item; during: "save" | "delete" }
  | { kind: "deleted" }
  | { kind: "failed"; requestId?: string };

export function EventEditor({
  latest,
  categories,
  readCategories,
  from,
  week,
}: {
  // The event as last read, or null if reading found it gone.
  latest: Item | null;
  categories: Category[];
  readCategories: () => void;
  // Where it was opened from, to go back to.
  from: Origin;
  week: string | null;
}) {
  const [opened] = useState(latest!);
  // The version that the fields were filled from, which a save is made from.
  const [base, setBase] = useState(opened);
  const [values, setValues] = useState<Values>(() => valuesOf(opened));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  // The parts sent from "base" without an answer. The server may hold what was
  // sent, so they count as changed even if the old text has been put back.
  const [unanswered, setUnanswered] = useState<Part[]>([]);
  const [doing, setDoing] = useState<"save" | "delete">("save");
  const { sending, slow, busy, send } = useSubmitOnce();
  const offerUndo = useOfferUndo();
  const queryClient = useQueryClient();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const onScreen = useRef(true);

  // What the person has changed since the version the fields were filled from.
  const myParts = () => editedParts(valuesOf(base), values, unanswered);
  const untouched = myParts().length === 0;

  // A newer version is read only after an Undo. Fields that have been edited are
  // left alone: saving them will show what differs.
  if (latest && latest.version > base.version && untouched && !sending) {
    startFrom(latest, valuesOf(latest));
  }

  // Fills the fields from another version. What was sent from the one before
  // no longer matters.
  function startFrom(item: Item, filled: Values) {
    setBase(item);
    setValues(filled);
    setUnanswered([]);
  }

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

  // The person may be at the foot of the form, away from what has happened.
  useEffect(() => {
    if (notice && notice.kind !== "failed") noticeRef.current?.focus();
  }, [notice]);

  // Back to where it was opened from, or to its new week if it has moved.
  function leave(item: Item) {
    const before = mondayOf(opened.startLocal.slice(0, 10));
    const after = mondayOf(item.startLocal.slice(0, 10));
    // In place of this page, so that Back does not return to it.
    router.replace(
      returnHref(from, after === before ? (week ?? after) : after),
    );
  }

  const readAgain = () =>
    queryClient.invalidateQueries({ queryKey: OCCURRENCES_KEY });

  // How the event is now, after being refused as changed. Null if it has been
  // deleted, and undefined if it could not be read.
  async function current() {
    try {
      const item = await getItem(base.id);
      // The category may be one made since this page opened.
      if (item) readCategories();
      return item;
    } catch {
      return undefined;
    }
  }

  async function finishSave(item: Item) {
    await readAgain();
    if (!onScreen.current) return;
    rememberSaved(queryClient, from, item.title);
    leave(item);
  }

  // Sends what differs from "from_", from that version, and whatever was sent
  // from it without an answer.
  function save(from_: Item, filled: Values, unsure: Part[]) {
    if (busy()) return;
    const missing = missingTimes(filled);
    setErrors(missing);
    setNotice(null);
    if (Object.keys(missing).length > 0) return;

    const parts = editedParts(valuesOf(from_), filled, unsure);
    if (parts.length === 0) return leave(from_);

    setDoing("save");
    send(async () => {
      const outcome = await changeItem(
        from_.id,
        from_.version,
        changeOf(filled, parts),
      );
      if (outcome.kind === "saved") {
        const { item, undo } = outcome;
        // No undo when an earlier attempt, without an answer, had saved it.
        if (undo) {
          offerUndo({ ...undo, message: `${item.title} was changed.` });
          await readAgain();
          if (onScreen.current) leave(item);
        } else await finishSave(item);
        return false;
      }
      if (outcome.kind === "invalidFields") setErrors(outcome.fieldErrors);
      else if (outcome.kind === "notFound") setNotice({ kind: "deleted" });
      else if (outcome.kind === "changedSince") {
        const saved = await current();
        if (saved === undefined) setNotice({ kind: "failed" });
        else if (saved === null) setNotice({ kind: "deleted" });
        else if (
          // Already as the person wanted it.
          differingParts(valuesOf(saved), filled).every(
            (part) => !parts.includes(part),
          )
        ) {
          await finishSave(saved);
          return false;
        } else setNotice({ kind: "changed", saved, during: "save" });
      } else {
        if (outcome.kind === "noAnswer") setUnanswered(parts);
        setNotice({ kind: "failed", requestId: outcome.requestId });
      }
      return true;
    });
  }

  function remove(item: Item) {
    if (busy()) return;
    setNotice(null);
    setDoing("delete");
    send(async () => {
      const outcome = await deleteItem(item.id, item.version);
      if (outcome.kind === "changedSince") {
        const saved = await current();
        if (saved === undefined) setNotice({ kind: "failed" });
        // Gone already, which is what was asked for.
        else if (saved !== null) {
          setNotice({ kind: "changed", saved, during: "delete" });
        }
        if (saved !== null) return true;
      } else if (outcome.kind !== "deleted") {
        setNotice({ kind: "failed", requestId: outcome.requestId });
        return true;
      } else if (outcome.undo) {
        offerUndo({ ...outcome.undo, message: `${item.title} was deleted.` });
      }
      await readAgain();
      if (onScreen.current) leave(item);
      return false;
    });
  }

  // My fields on top of how it is now, sent from that version.
  function saveMine(saved: Item) {
    const merged = withParts(valuesOf(saved), values, myParts());
    startFrom(saved, merged);
    saveRef.current?.focus();
    save(saved, merged, []);
  }

  function takeSaved(saved: Item) {
    if (busy()) return;
    startFrom(saved, valuesOf(saved));
    setErrors({});
    setNotice(null);
    document.getElementById("title")?.focus();
  }

  function keep(saved: Item) {
    if (busy()) return;
    if (untouched) startFrom(saved, valuesOf(saved));
    setNotice(null);
    deleteRef.current?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save(base, values, unanswered);
  }

  const zones = zoneChoices(opened.timezone);
  if (!zones.includes(values.timezone)) zones.push(values.timezone);

  const line = (of: Values, part: Part) => (
    <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
      {partWords(of, part, categories)}
    </span>
  );

  // Where the fields that the person changed are not what is now saved, and
  // what else has changed since they opened it.
  function difference(saved: Item) {
    const now = valuesOf(saved);
    const mine = myParts();
    const theirs = differingParts(now, values).filter((part) =>
      mine.includes(part),
    );
    const others = differingParts(valuesOf(base), now).filter(
      (part) => !mine.includes(part),
    );
    return (
      <>
        {theirs.length > 0 && (
          <ul aria-label="Your changes">
            {theirs.map((part) => (
              <li key={part}>
                <strong>{PART_NAMES[part]}</strong>
                <div>Yours: {line(values, part)}</div>
                <div>Saved: {line(now, part)}</div>
              </li>
            ))}
          </ul>
        )}
        {others.length > 0 && (
          <>
            <p>Also changed:</p>
            <ul aria-label="Also changed">
              {others.map((part) => (
                <li key={part}>
                  <strong>{PART_NAMES[part]}</strong>: {line(now, part)}
                </li>
              ))}
            </ul>
          </>
        )}
      </>
    );
  }

  function changed(saved: Item, during: "save" | "delete") {
    const now = valuesOf(saved);
    return (
      <>
        <p id="changed">This event has changed since you opened it.</p>
        {during === "save" ? (
          <>
            {difference(saved)}
            <button type="button" onClick={() => saveMine(saved)}>
              Save my changes
            </button>{" "}
            <button type="button" onClick={() => takeSaved(saved)}>
              Use the saved version
            </button>
          </>
        ) : (
          <>
            <p>It is now:</p>
            <ul aria-label="The saved event">
              {(Object.keys(PART_NAMES) as Part[]).map((part) => (
                <li key={part}>
                  <strong>{PART_NAMES[part]}</strong>: {line(now, part)}
                </li>
              ))}
            </ul>
            <p>Delete it?</p>
            <button type="button" onClick={() => remove(saved)}>
              Delete this version
            </button>{" "}
            <button type="button" onClick={() => keep(saved)}>
              Keep it
            </button>
          </>
        )}
      </>
    );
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
        zones={zones}
        categories={categories}
      />

      {notice?.kind === "changed" && (
        <div
          ref={noticeRef}
          tabIndex={-1}
          role="group"
          aria-labelledby="changed"
        >
          {changed(notice.saved, notice.during)}
        </div>
      )}
      {notice?.kind === "deleted" && (
        <div ref={noticeRef} tabIndex={-1}>
          <p role="alert">This event was deleted.</p>
          <Link href={returnHref(from, week)}>
            Back to {from === "calendar" ? "Calendar" : "Today"}
          </Link>
        </div>
      )}
      {notice?.kind === "failed" && (
        <GeneralFailure requestId={notice.requestId} />
      )}

      {notice?.kind !== "deleted" && (
        <div>
          {/* aria-disabled, unlike disabled, leaves the button focused. */}
          <button ref={saveRef} type="submit" aria-disabled={sending}>
            {sending && doing === "save" ? "Saving…" : "Save"}
          </button>{" "}
          <button
            ref={deleteRef}
            type="button"
            aria-disabled={sending}
            onClick={() => remove(base)}
          >
            {sending && doing === "delete" ? "Deleting…" : "Delete"}
          </button>
        </div>
      )}

      <StartingUp slow={slow} />
    </form>
  );
}
