import styles from "./forms.module.css";

export type Field<Name extends string> = {
  name: Name;
  label: string;
  type: "email" | "text" | "password" | "color";
  autoComplete: string;
  emptyMessage: string;
  hint?: string;
  optional?: boolean;
};

export type Errors<Name extends string> = Partial<Record<Name, string[]>>;

export function TextField<Name extends string>({
  field,
  messages,
  idPrefix = "",
  defaultValue,
  value,
  onChange,
}: {
  field: Field<Name>;
  messages?: string[];
  // Needed where a page has more than one form with the same field names.
  idPrefix?: string;
  defaultValue?: string;
  // Given together, where the form holds what has been typed.
  value?: string;
  onChange?: (value: string) => void;
}) {
  const id = `${idPrefix}${field.name}`;
  const hintId = field.hint ? `${id}-hint` : undefined;
  const errorId = messages ? `${id}-error` : undefined;
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{field.label}</label>
      {field.hint && <span id={hintId}>{field.hint}</span>}
      <input
        id={id}
        name={field.name}
        type={field.type}
        defaultValue={defaultValue}
        value={value}
        onChange={onChange && ((event) => onChange(event.target.value))}
        autoComplete={field.autoComplete}
        required={!field.optional}
        aria-invalid={messages ? true : undefined}
        aria-describedby={
          [hintId, errorId].filter(Boolean).join(" ") || undefined
        }
      />
      {messages && <span id={errorId}>{messages.join(". ")}</span>}
    </div>
  );
}
