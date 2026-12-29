"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { onSignedOut } from "@/api/client";
import { replacePage } from "./replacePage";
import { type Account, logOut } from "./session";
import { SessionGate } from "./SessionGate";
import styles from "./SignedInShell.module.css";

const PAGES = [
  { href: "/", label: "Today" },
  { href: "/calendar", label: "Calendar" },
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
  // Set for as long as logging out decides where to go.
  const loggingOut = useRef(false);

  useEffect(
    () =>
      onSignedOut(() => {
        // Logout treats this answer as success and goes to a plain /login.
        if (loggingOut.current) return;
        const here = window.location.pathname + window.location.search;
        setLeaveTo(`/login?next=${encodeURIComponent(here)}`);
      }),
    [],
  );

  // An effect runs after the render that removed the private content.
  useEffect(() => {
    if (leaveTo) replacePage(leaveTo);
  }, [leaveTo]);

  // The browser may keep this page and bring it back on Back, just as it was.
  // flushSync changes the screen at once, not at React's next chance.
  useEffect(() => {
    const hide = () => flushSync(() => setPutAway(true));
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      loggingOut.current = false;
      flushSync(() => {
        setAccount(null);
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
  }, []);

  async function handleLogOut() {
    if (loggingOut.current) return;
    loggingOut.current = true;
    setLogout("sending");

    if (await logOut()) {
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
      <main className={styles.main}>
        <SessionGate key={`${pathname} ${restores}`} onAccount={setAccount}>
          {children}
        </SessionGate>
      </main>
    </div>
  );
}
