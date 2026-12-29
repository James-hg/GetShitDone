export function GeneralFailure({ requestId }: { requestId?: string }) {
  return (
    <p role="alert">
      Something went wrong. Check your connection and try again.
      {requestId && ` Reference: ${requestId}`}
    </p>
  );
}

export function StartingUp({ slow }: { slow: boolean }) {
  // Always present, so that screen readers announce what appears in it.
  return (
    <p role="status">
      {slow && "The server is starting up. This can take a minute."}
    </p>
  );
}
