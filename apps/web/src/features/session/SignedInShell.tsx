"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { onSignedOut } from "@/api/client";
import { type Offer, OfferUndo } from "@/features/undo/OfferUndo";
import { UndoMessage } from "@/features/undo/UndoMessage";
import { newQueryClient } from "./queryClient";
import { replacePage } from "./replacePage";
import { type Account, logOut } from "./session";
import { SessionGate } from "./SessionGate";
import styles from "./SignedInShell.module.css";

const PAGES = [
  { href: "/", label: "Today" },
  { href: "/calendar", label: "Calendar" },
  { href: "/settings", label: "Settings" },
];

// The frame around every page that needs a session: header, navigation, and the
// checks that keep private content away from anyone who is signed out.
export function SignedInShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [account, setAccount] = useState<Account | null>(null);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const [putAway, setPutAway] = useState(false);
  const [restores, setRestores] = useState(0);
  const [logout, setLogout] = useState<"idle" | "sending" | "failed">("idle");
  // The latest change that can be undone. It names what changed, so it is
  // dropped wherever private content is.
  const [offer, setOffer] = useState<Offer | null>(null);
  // Set for as long as logging out decides where to go.
  const loggingOut = useRef(false);
  // Everything read from the server is held here, and nowhere that outlives the
  // page. It is emptied whenever private content leaves the screen.
  const [queryClient] = useState(newQueryClient);
  const accountId = useRef<string | null>(null);

  const handleAccount = useCallback(
    (next: Account) => {
      // Someone else may have logged in from another tab since the last check.
      if (accountId.current && accountId.current !== next.id) {
        queryClient.clear();
        setOffer(null);
      }
      accountId.current = next.id;
      setAccount(next);
    },
    [queryClient],
  );

  useEffect(
    () =>
      onSignedOut(() => {
        // Logout treats this answer as success and goes to a plain /login.
        if (loggingOut.current) return;
        const here = window.location.pathname + window.location.search;
        setOffer(null);
        setLeaveTo(`/login?next=${encodeURIComponent(here)}`);
      }),
    [],
  );

  // An effect runs after the render that removed the private content.
  useEffect(() => {
    if (!leaveTo) return;
    queryClient.clear();
    replacePage(leaveTo);
  }, [leaveTo, queryClient]);

  // The browser may keep this page and bring it back on Back, just as it was.
  // flushSync changes the screen at once, not at React's next chance.
  useEffect(() => {
    // Removed from the screen first, so that nothing is left watching the cache.
    const hide = () => {
      flushSync(() => {
        setOffer(null);
        setPutAway(true);
      });
      queryClient.clear();
    };
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      loggingOut.current = false;
      // Before anything shows again, in case there was no pagehide.
      queryClient.clear();
      flushSync(() => {
        setAccount(null);
        setOffer(null);
        setLeaveTo(null);
        setLogout("idle");
        setPutAway(false);
        setRestores((count) => count + 1);
      });
    };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, [queryClient]);

  async function handleLogOut() {
    if (loggingOut.current) return;
    loggingOut.current = true;
    setLogout("sending");

    if (await logOut()) {
      setOffer(null);
      setLeaveTo("/login");
    } else {
      // The session still works, so the person stays logged in.
      loggingOut.current = false;
      setLogout("failed");
    }
  }

  if (leaveTo || putAway) {
    return (
      <main>
        <p role="status">Loading…</p>
      </main>
    );
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        {account && (
          <>
            <span>{account.displayName}</span>
            {/* aria-disabled, unlike disabled, leaves the button focused. */}
            <button
              type="button"
              aria-disabled={logout === "sending"}
              onClick={handleLogOut}
            >
              {logout === "sending" ? "Logging out…" : "Log out"}
            </button>
            {logout === "failed" && (
              <p role="alert">
                Could not log out. You are still logged in. Try again.
              </p>
            )}
          </>
        )}
      </header>
      <nav aria-label="Main" className={styles.nav}>
        {PAGES.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <QueryClientProvider client={queryClient}>
        {/* Before the content, so that the keyboard reaches it early. */}
        <UndoMessage offer={offer} />
        <main className={styles.main}>
          <OfferUndo.Provider value={setOffer}>
            <SessionGate
              key={`${pathname} ${restores}`}
              onAccount={handleAccount}
            >
              {children}
            </SessionGate>
          </OfferUndo.Provider>
        </main>
      </QueryClientProvider>
    </div>
  );
}
