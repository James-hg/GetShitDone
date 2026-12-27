import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./layout.module.css";

export default function NavigationLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      <nav className={styles.nav}>
        <Link href="/">Today</Link>
        <Link href="/calendar">Calendar</Link>
      </nav>
      <main>{children}</main>
    </>
  );
}
