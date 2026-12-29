import type { Metadata } from "next";
import { LoginPage } from "@/features/login/LoginPage";

export const metadata: Metadata = { title: "Log in" };

export default function Page() {
  return (
    <main>
      <LoginPage />
    </main>
  );
}
