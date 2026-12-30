import type { Metadata } from "next";
import { NewEventPage } from "@/features/events/NewEventPage";

export const metadata: Metadata = { title: "Add" };

export default function Page() {
  return <NewEventPage />;
}
