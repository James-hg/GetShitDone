import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useRef, useState } from "react";
import styles from "@/features/forms/forms.module.css";
import { LoadFailure } from "@/features/forms/LoadFailure";
import { GeneralFailure, StartingUp } from "@/features/forms/messages";
import { useSubmitOnce } from "@/features/forms/useSubmitOnce";
import {
  changeZone,
  getPreferences,
  PREFERENCES_KEY,
  type SaveOutcome,
  zoneChoices,
} from "./preferences";

export function TimeZoneSettings() {
  const { data, error, isError, refetch } = useQuery({
    queryKey: PREFERENCES_KEY,
    queryFn: getPreferences,
  });
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The button disappears while the next try is out, so focus moves first.
  function retry() {
    headingRef.current?.focus();
    refetch();
  }

  return (
    <section aria-labelledby="time-zone-heading">
      <h2 id="time-zone-heading" ref={headingRef} tabIndex={-1}>
        Time zone
      </h2>
      {isError && <LoadFailure error={error} onRetry={retry} />}
      {data ? (
        <ZoneForm saved={data.timezone} />
      ) : (
        !isError && <p role="status">Loading…</p>
      )}
    </section>
  );
}

function ZoneForm({ saved }: { saved: string }) {
  // What was picked and not yet saved.
  const [picked, setPicked] = useState<string | null>(null);
  const [failure, setFailure] = useState<Exclude<
    SaveOutcome,
    { kind: "saved" }
  > | null>(null);
  // Whether the last save is confirmed and nothing has been picked since.
  const [confirmed, setConfirmed] = useState(false);
  // Counts the picks, to tell whether there was one while a save was out.
  const picks = useRef(0);
  const { sending, slow, busy, send } = useSubmitOnce();
  const queryClient = useQueryClient();
  const selected = picked ?? saved;
  const messages =
    failure?.kind === "invalidFields" ? failure.messages : undefined;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy()) return;
    setFailure(null);
    setConfirmed(false);
    const picksBefore = picks.current;

    send(async () => {
      const outcome = await changeZone(selected);
      if (outcome.kind !== "saved") {
        setFailure(outcome);
        return true;
      }
      await queryClient.invalidateQueries({ queryKey: PREFERENCES_KEY });
      // If the zone could not be read back, the choice stays on screen.
      const state = queryClient.getQueryState(PREFERENCES_KEY);
      if (state?.status === "success") {
        setPicked((current) => (current === selected ? null : current));
        setConfirmed(picks.current === picksBefore);
      }
      return true;
    });
  }

  return (
    <form className={styles.form} noValidate onSubmit={handleSubmit}>
      <div className={styles.field}>
        <label htmlFor="timezone">Time zone</label>
        <select
          id="timezone"
          value={selected}
          onChange={(event) => {
            picks.current += 1;
            setConfirmed(false);
            setPicked(event.target.value);
          }}
          aria-invalid={messages ? true : undefined}
          aria-describedby={messages ? "timezone-error" : undefined}
        >
          {zoneChoices(saved).map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
        {messages && (
          <span id="timezone-error" role="alert">
            {messages.join(". ")}
          </span>
        )}
      </div>

      {failure?.kind === "failed" && (
        <GeneralFailure requestId={failure.requestId} />
      )}

      <button type="submit" aria-disabled={sending}>
        {sending ? "Saving…" : "Save time zone"}
      </button>

      <StartingUp
        slow={slow}
        meanwhile={confirmed ? "Time zone saved." : undefined}
      />
    </form>
  );
}
