import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState, useSyncExternalStore } from "react";
import {
  emptyFieldErrors,
  readValues,
  useFocusFirstError,
} from "@/features/forms/fields";
import styles from "@/features/forms/forms.module.css";
import { GeneralFailure, StartingUp } from "@/features/forms/messages";
import { type Errors, type Field, TextField } from "@/features/forms/TextField";
import { useSubmitOnce } from "@/features/forms/useSubmitOnce";
import { nextPath } from "@/features/session/nextPath";
import { logIn, type LoginOutcome } from "@/features/session/session";

type FieldName = "email" | "password";

const FIELDS: Field<FieldName>[] = [
  {
    name: "email",
    label: "Email",
    type: "email",
    autoComplete: "username",
    emptyMessage: "Enter your email address",
  },
  {
    name: "password",
    label: "Password",
    type: "password",
    autoComplete: "current-password",
    emptyMessage: "Enter your password",
  },
];

type Failure = Exclude<LoginOutcome, { kind: "loggedIn" }>;

// Rounded up, so that waiting as long as it says is always enough.
function howLong(seconds: number) {
  const [count, unit] =
    seconds < 60 ? [seconds, "second"] : [Math.ceil(seconds / 60), "minute"];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

// False while the page is only the server's HTML, with no script behind it yet.
const useHydrated = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

export function LoginForm() {
  const [errors, setErrors] = useState<Errors<FieldName>>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const { sending, slow, busy, send } = useSubmitOnce();
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const hydrated = useHydrated();

  useFocusFirstError(formRef, FIELDS, errors);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy()) return;

    const values = readValues(event.currentTarget, FIELDS);
    const empty = emptyFieldErrors(FIELDS, values);
    setErrors(empty);
    setFailure(null);
    if (Object.keys(empty).length > 0) return;

    send(async () => {
      const outcome = await logIn(values);
      if (outcome.kind !== "loggedIn") {
        setFailure(outcome);
        return true;
      }
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(nextPath(next));
      return false;
    });
  }

  return (
    <form
      ref={formRef}
      className={styles.form}
      method="post"
      noValidate
      onSubmit={handleSubmit}
    >
      {FIELDS.map((field) => (
        <TextField
          key={field.name}
          field={field}
          messages={errors[field.name]}
        />
      ))}

      {failure?.kind === "badCredentials" && (
        <p role="alert">The email or password is wrong.</p>
      )}
      {failure?.kind === "tooManyAttempts" && (
        <p role="alert">
          Too many failed attempts.{" "}
          {failure.retryAfterSeconds
            ? `Try again in ${howLong(failure.retryAfterSeconds)}.`
            : "Wait a few minutes and try again."}
        </p>
      )}
      {failure?.kind === "failed" && (
        <GeneralFailure requestId={failure.requestId} />
      )}

      {/* Disabled until the script runs, which stops the browser posting the
          form itself. */}
      <button type="submit" disabled={!hydrated} aria-disabled={sending}>
        {sending ? "Logging in…" : "Log in"}
      </button>

      <StartingUp slow={slow} />
    </form>
  );
}
