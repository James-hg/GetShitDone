import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  type FieldErrors,
  type FieldName,
  type Outcome,
  register,
} from "./register";
import styles from "./RegisterForm.module.css";

const STARTING_UP_AFTER_MS = 5000;

type Field = {
  name: FieldName;
  label: string;
  type: "email" | "text" | "password";
  autoComplete: string;
  emptyMessage: string;
  hint?: string;
};

// In the order they appear, which decides where focus goes after an error.
const FIELDS: Field[] = [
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
  const [sending, setSending] = useState(false);
  const [slow, setSlow] = useState(false);
  const [created, setCreated] = useState(false);
  // State updates too late to stop two presses in a row. A ref does not.
  const sendingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const createdRef = useRef<HTMLHeadingElement>(null);

  // Runs once the messages are on screen, so they are read out with the field.
  useEffect(() => {
    const first = FIELDS.find((field) => errors[field.name]);
    if (!first) return;
    const input = formRef.current?.elements.namedItem(first.name);
    if (input instanceof HTMLInputElement) input.focus();
  }, [errors]);

  // The button that had focus is gone, so move focus to the result.
  useEffect(() => {
    if (created) createdRef.current?.focus();
  }, [created]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sendingRef.current) return;

    const data = new FormData(event.currentTarget);
    const values: Record<FieldName, string> = {
      email: String(data.get("email")),
      displayName: String(data.get("displayName")),
      password: String(data.get("password")),
    };

    // The server owns every other rule.
    const empty: FieldErrors = {};
    for (const field of FIELDS) {
      if (values[field.name] === "") empty[field.name] = [field.emptyMessage];
    }
    setErrors(empty);
    setFailure(null);
    if (Object.keys(empty).length > 0) return;

    sendingRef.current = true;
    setSending(true);
    const timer = setTimeout(() => setSlow(true), STARTING_UP_AFTER_MS);

    const outcome = await register({ ...values, invitationToken });

    clearTimeout(timer);
    sendingRef.current = false;
    setSending(false);
    setSlow(false);

    if (outcome.kind === "created") setCreated(true);
    else if (outcome.kind === "invalidFields") setErrors(outcome.fieldErrors);
    else setFailure(outcome);
  }

  if (created) {
    return (
      <h2 ref={createdRef} tabIndex={-1}>
        Account created
      </h2>
    );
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
      {FIELDS.map((field) => {
        const messages = errors[field.name];
        const hintId = field.hint ? `${field.name}-hint` : undefined;
        const errorId = messages ? `${field.name}-error` : undefined;
        return (
          <div key={field.name} className={styles.field}>
            <label htmlFor={field.name}>{field.label}</label>
            {field.hint && <span id={hintId}>{field.hint}</span>}
            <input
              id={field.name}
              name={field.name}
              type={field.type}
              autoComplete={field.autoComplete}
              required
              aria-invalid={messages ? true : undefined}
              aria-describedby={
                [hintId, errorId].filter(Boolean).join(" ") || undefined
              }
            />
            {messages && <span id={errorId}>{messages.join(". ")}</span>}
          </div>
        );
      })}

      {failure?.kind === "invitationInvalid" && (
        <p role="alert">
          This invitation link may have expired or already been used. Ask for a
          new one.
        </p>
      )}
      {failure?.kind === "failed" && (
        <p role="alert">
          Something went wrong. Check your connection and try again.
          {failure.requestId && ` Reference: ${failure.requestId}`}
        </p>
      )}

      {/* aria-disabled, unlike disabled, leaves the button focused. */}
      <button type="submit" aria-disabled={sending}>
        {sending ? "Creating account…" : "Create account"}
      </button>

      {/* Always present, so that screen readers announce what appears in it. */}
      <p role="status">
        {slow && "The server is starting up. This can take a minute."}
      </p>
    </form>
  );
}
