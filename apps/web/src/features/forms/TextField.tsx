import styles from "./forms.module.css";

export type Field<Name extends string> = {
  name: Name;
  label: string;
  type: "email" | "text" | "password";
  autoComplete: string;
  emptyMessage: string;
  hint?: string;
};

export type Errors<Name extends string> = Partial<Record<Name, string[]>>;

export function TextField<Name extends string>({
  field,
  messages,
}: {
  field: Field<Name>;
  messages?: string[];
}) {
  const hintId = field.hint ? `${field.name}-hint` : undefined;
  const errorId = messages ? `${field.name}-error` : undefined;
  return (
    <div className={styles.field}>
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
}
