import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./layout.module.css";

export const metadata: Metadata = {
  title: "GetShitDone",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className={styles.nav}>
          <Link href="/">Today</Link>
          <Link href="/calendar">Calendar</Link>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
