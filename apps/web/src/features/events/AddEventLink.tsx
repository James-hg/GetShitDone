import Link from "next/link";
import { addEventHref, type Origin } from "./pages";

export function AddEventLink({ from }: { from: Origin }) {
  return (
    <p>
      <Link href={addEventHref(from)}>Add event</Link>
    </p>
  );
}
