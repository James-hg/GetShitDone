import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import {
  emptyFieldErrors,
  readValues,
  useFocusFirstError,
} from "@/features/forms/fields";
import styles from "@/features/forms/forms.module.css";
import { GeneralFailure, StartingUp } from "@/features/forms/messages";
import { type Field, TextField } from "@/features/forms/TextField";
import { useSubmitOnce } from "@/features/forms/useSubmitOnce";
import { logIn } from "@/features/session/session";
import {
  type FieldErrors,
  type FieldName,
  type Outcome,
  register,
} from "./register";

// In the order they appear, which decides where focus goes after an error.
const FIELDS: Field<Exclude<FieldName, "timezone">>[] = [
  {
    name: "email",
    label: "Email",
    type: "email",
    autoComplete: "email",
    emptyMessage: "Enter your email address",
  },
  {
    name: "displayName",
    label: "Display name",
    type: "text",
    autoComplete: "name",
    emptyMessage: "Enter a display name",
  },
  {
    name: "password",
    label: "Password",
    type: "password",
    autoComplete: "new-password",
    emptyMessage: "Enter a password",
    hint: "Use at least 15 characters. A short phrase works well.",
  },
];

type Failure = Extract<Outcome, { kind: "invitationInvalid" | "failed" }>;

export function RegisterForm({ invitationToken }: { invitationToken: string }) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const { sending, slow, busy, send } = useSubmitOnce();
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  // The form is only ever rendered in the browser, so this is the device's zone.
  const [timezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  );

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
      const outcome = await register({ ...values, invitationToken, timezone });
      if (outcome.kind === "created") {
        const { email, password } = values;
        const login = await logIn({ email, password });
        // The account exists either way. If this fails, they can log in by hand.
        router.replace(login.kind === "loggedIn" ? "/" : "/login");
        return false;
      }
      if (outcome.kind === "invalidFields") setErrors(outcome.fieldErrors);
      else setFailure(outcome);
      return true;
    });
  }

  return (
    // noValidate: the browser's own checks would differ from the server's.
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

      <p>
        Time zone: {timezone}. You can change it later in Settings.
        {errors.timezone && (
          <span role="alert"> {errors.timezone.join(". ")}</span>
        )}
      </p>

      {failure?.kind === "invitationInvalid" && (
        <p role="alert">
          This invitation link may have expired or already been used. Ask for a
          new one.
        </p>
      )}
      {failure?.kind === "failed" && (
        <GeneralFailure requestId={failure.requestId} />
      )}

      {/* aria-disabled, unlike disabled, leaves the button focused. */}
      <button type="submit" aria-disabled={sending}>
        {sending ? "Creating account…" : "Create account"}
      </button>

      <StartingUp slow={slow} />
    </form>
  );
}
