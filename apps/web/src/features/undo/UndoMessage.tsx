import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { CATEGORIES_KEY } from "@/features/categories/categories";
import { ITEM_KEY } from "@/features/events/events";
import { OCCURRENCES_KEY } from "@/features/occurrences/occurrences";
import type { Offer } from "./OfferUndo";
import { sendUndo, type UndoOutcome } from "./undo";
import styles from "./UndoMessage.module.css";

// How long the word on what became of it stays.
export const OUTCOME_SECONDS = 10;

type Phase = "offered" | "sending" | UndoOutcome;

const fresh = (offer: Offer | null) => ({
  offer,
  phase: "offered" as Phase,
  expired: false,
});

// Offers to undo the latest change. It goes after a while, but never from under
// the pointer or the keyboard's focus.
export function UndoMessage({ offer }: { offer: Offer | null }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState(() => fresh(offer));
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const busy = useRef<Offer | null>(null);

  // A newer offer takes the place of the one before, within this same element,
  // so that its words are announced.
  if (state.offer !== offer) setState(fresh(offer));
  const { phase, expired } = state.offer === offer ? state : fresh(offer);

  useEffect(() => {
    if (!offer || phase === "sending") return;
    const seconds =
      phase === "offered" || phase === "failed"
        ? offer.seconds
        : OUTCOME_SECONDS;
    const timer = setTimeout(
      () => setState((current) => ({ ...current, expired: true })),
      seconds * 1000,
    );
    return () => clearTimeout(timer);
  }, [offer, phase]);

  const shown =
    offer !== null && (!expired || hovered || focused || phase === "sending");
  const hasButton =
    phase === "offered" || phase === "sending" || phase === "failed";

  // The button goes once it has done its work. If it had the focus, the message
  // takes it, so that it is not lost.
  const keepFocus = useRef(false);
  useEffect(() => {
    if (!keepFocus.current) return;
    keepFocus.current = false;
    boxRef.current?.focus();
  }, [phase]);

  async function undo() {
    if (!offer || busy.current === offer) return;
    busy.current = offer;
    setState({ offer, phase: "sending", expired: false });

    const outcome = await sendUndo(offer.token);
    busy.current = null;

    if (outcome !== "failed") {
      keepFocus.current =
        boxRef.current?.contains(document.activeElement) ?? false;
    }
    // Not if a newer offer has taken its place meanwhile.
    setState((current) =>
      current.offer === offer
        ? { offer, phase: outcome, expired: false }
        : current,
    );
    // Read again even without an answer, as it may have happened.
    await Promise.all(
      [OCCURRENCES_KEY, CATEGORIES_KEY, ITEM_KEY].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  }

  const words = {
    offered: offer?.message,
    sending: offer?.message,
    undone: "Undone.",
    unavailable: "This can no longer be undone.",
    failed: "Could not undo. Check your connection.",
  }[phase];

  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      className={shown ? styles.message : styles.empty}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false);
        }
      }}
    >
      {/* Always present, so that screen readers announce what appears in it.
          Not a "status", which the pages have of their own. */}
      <p aria-live="polite" aria-atomic="true">
        {shown && words}
      </p>
      {shown && hasButton && (
        <button
          type="button"
          aria-disabled={phase === "sending"}
          onClick={undo}
        >
          {phase === "sending"
            ? "Undoing…"
            : phase === "failed"
              ? "Try again"
              : "Undo"}
        </button>
      )}
    </div>
  );
}
