import { type ReactNode, useEffect, useState } from "react";
import { type Account, getAccount } from "./session";

type Check =
  | { kind: "pending" }
  | { kind: "passed" }
  | { kind: "failed"; requestId?: string };

// Holds back its content until the API has confirmed the session. Mounted again
// for each page, so each one is checked.
export function SessionGate({
  onAccount,
  children,
}: {
  onAccount: (account: Account) => void;
  children: ReactNode;
}) {
  const [check, setCheck] = useState<Check>({ kind: "pending" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    getAccount().then((outcome) => {
      if (!current) return;
      if (outcome.kind === "signedIn") {
        onAccount(outcome.account);
        setCheck({ kind: "passed" });
      } else if (outcome.kind === "failed") {
        setCheck(outcome);
      }
      // Signed out: the shell hears of it from the client and leaves.
    });
    return () => {
      current = false;
    };
  }, [attempt, onAccount]);

  if (check.kind === "passed") return children;

  if (check.kind === "pending") return <p role="status">Loading…</p>;

  return (
    <>
      <p role="alert">
        Could not reach the server. Check your connection and try again.
        {check.requestId && ` Reference: ${check.requestId}`}
      </p>
      <button
        type="button"
        onClick={() => {
          setCheck({ kind: "pending" });
          setAttempt((count) => count + 1);
        }}
      >
        Try again
      </button>
    </>
  );
}
