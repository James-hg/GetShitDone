import Link from "next/link";
import type { Place } from "@/features/dates/places";
import { addEventHref, type Origin } from "./pages";

export function AddEventLink({
  from,
  shown,
}: {
  from: Origin;
  // What Calendar is showing.
  shown?: Place;
}) {
  return (
    <p>
      <Link href={addEventHref(from, shown)}>Add</Link>
    </p>
  );
}
