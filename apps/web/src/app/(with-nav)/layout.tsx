import type { ReactNode } from "react";
import { SignedInShell } from "@/features/session/SignedInShell";

export default function NavigationLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <SignedInShell>{children}</SignedInShell>;
}
