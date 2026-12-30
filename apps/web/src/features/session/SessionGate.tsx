import { type ReactNode, useEffect, useState } from "react";
import { StartingUp } from "@/features/forms/messages";
import { STARTING_UP_AFTER_MS } from "@/features/forms/useSubmitOnce";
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
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => setSlow(true), STARTING_UP_AFTER_MS);
    getAccount().then((outcome) => {
      if (!current) return;
      clearTimeout(timer);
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
      clearTimeout(timer);
    };
  }, [attempt, onAccount]);

  if (check.kind === "passed") return children;

  if (check.kind === "pending") {
    return <StartingUp slow={slow} meanwhile="Loading…" />;
  }

  return (
    <>
      <p role="alert">
        Could not reach the server. Check your connection and try again.
        {check.requestId && ` Reference: ${check.requestId}`}
      </p>
      <button
        type="button"
        onClick={() => {
          setSlow(false);
          setCheck({ kind: "pending" });
          setAttempt((count) => count + 1);
        }}
      >
        Try again
      </button>
    </>
  );
}
