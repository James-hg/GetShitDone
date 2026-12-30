import { RequestFailed } from "@/api/problem";
import { GeneralFailure } from "./messages";

// A failed read, with a way to try again.
export function LoadFailure({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <>
      <GeneralFailure
        requestId={error instanceof RequestFailed ? error.requestId : undefined}
      />
      <button type="button" onClick={onRetry}>
        Try again
      </button>
    </>
  );
}
