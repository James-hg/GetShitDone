import { useEffect, useState } from "react";

// Takes the token out of an "#invite=…" address and holds it in memory only.
// Returns undefined until the address has been read, and null if it has none.
export function useInvitationToken(): string | null | undefined {
  const [token, setToken] = useState<string | null>();

  useEffect(() => {
    function takeFromAddress() {
      const { hash, pathname, search } = window.location;
      const invite = new URLSearchParams(hash.slice(1)).get("invite");
      if (invite !== null) {
        // Replaces the history entry, so Back cannot bring the token up again.
        window.history.replaceState(null, "", pathname + search);
      }
      setToken((current) => invite || (current ?? null));
    }

    // On a first load, Next.js starts watching replaceState just after this
    // effect runs. Waiting until then lets its router see the new address.
    // Otherwise it keeps the old one and can write the token back.
    const take = () => queueMicrotask(takeFromAddress);

    take();
    // A new link pasted into this tab changes the address without a reload.
    window.addEventListener("hashchange", take);
    return () => window.removeEventListener("hashchange", take);
  }, []);

  return token;
}
