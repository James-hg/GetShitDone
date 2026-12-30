import { useRef, useState } from "react";

export const STARTING_UP_AFTER_MS = 5000;

// Lets one request be out at a time, and says when it has taken long enough to
// explain that the server is starting up.
export function useSubmitOnce() {
  const [sending, setSending] = useState(false);
  const [slow, setSlow] = useState(false);
  // State updates too late to stop two presses in a row. A ref does not.
  const busyRef = useRef(false);

  const busy = () => busyRef.current;

  // The task answers whether the form may be sent again. It may not once the
  // person is on the way to another page.
  async function send(task: () => Promise<boolean>) {
    busyRef.current = true;
    setSending(true);
    const timer = setTimeout(() => setSlow(true), STARTING_UP_AFTER_MS);

    const again = await task();

    clearTimeout(timer);
    setSlow(false);
    if (again) {
      busyRef.current = false;
      setSending(false);
    }
  }

  return { sending, slow, busy, send };
}
