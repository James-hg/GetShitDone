// Saving what was dragged, and saying what became of it.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { dayName } from "@/features/dates/dates";
import {
  type ChangeOutcome,
  changeItem,
  ITEM_KEY,
} from "@/features/events/events";
import {
  type Occurrence,
  OCCURRENCES_KEY,
} from "@/features/occurrences/occurrences";
import type { Shown } from "@/features/occurrences/useOccurrences";
import { read } from "@/features/occurrences/words";
import { useOfferUndo } from "@/features/undo/OfferUndo";
import type { Timed, Times } from "./drag";

type Refusal = Exclude<ChangeOutcome, { kind: "saved" }>;

function wordsFor(outcome: Refusal, item: Timed, zone: string): string {
  const { title, timezone } = item;
  switch (outcome.kind) {
    case "changedSince":
      return `${title} had changed, so your change was not saved. It is shown as it is now.`;
    case "notFound":
      return `${title} had been deleted, so your change was not saved.`;
    case "noAnswer":
      return `No answer. Your change to ${title} may not have been saved.`;
    case "failed":
      return `${title} was not changed. Something went wrong.${
        outcome.requestId ? ` Reference: ${outcome.requestId}` : ""
      }`;
    case "invalidFields": {
      const errors = Object.values(outcome.fieldErrors);
      // Given only for a time that the clocks skip.
      const next = errors.find((one) => one.suggestion)?.suggestion;
      if (!next) {
        // The start and the end are often refused in the same words.
        const why = [...new Set(errors.flatMap((one) => one.messages))].join(
          ". ",
        );
        return `${title} was not changed. ${why}.`;
      }
      const { date, time } = read(next);
      // Its own clock, which may not be the one the grid is drawn by.
      const where = timezone === zone ? "" : ` (${timezone})`;
      return `${title} was not changed, because the clocks skip that time. The next time they show is ${time} on ${dayName(date)}${where}.`;
    }
  }
}

// "place" is what Calendar shows, and "zone" the device's.
export function useMoves(place: string, zone: string) {
  const queryClient = useQueryClient();
  const offerUndo = useOfferUndo();
  // Dropped, and not yet answered: each is shown where it was dropped.
  const [pending, setPending] = useState<{ itemId: string; times: Times }[]>(
    [],
  );
  // Said where the answer arrived, and not carried to another view.
  const [refused, setRefused] = useState<{ at: string; words: string }>();
  // Settled once whatever is in hand is let go.
  const hand = useRef<{ letGo: Promise<void>; release: () => void }>(null);
  const placeNow = useRef(place);
  useEffect(() => {
    placeNow.current = place;
  }, [place]);

  function hold(holding: boolean) {
    if (holding) {
      let release = () => {};
      const letGo = new Promise<void>((resolve) => (release = resolve));
      hand.current = { letGo, release };
    } else {
      hand.current?.release();
      hand.current = null;
    }
  }

  async function move(
    item: Timed,
    times: Times,
    change: Parameters<typeof changeItem>[2],
  ) {
    const { itemId, title, version } = item;
    setPending((all) => [...all, { itemId, times }]);
    setRefused(undefined);
    const outcome = await changeItem(itemId, version, change);
    if (outcome.kind === "saved") {
      // Shown as saved even if it cannot be read again.
      queryClient.setQueriesData<Occurrence[]>(
        { queryKey: OCCURRENCES_KEY },
        (all) =>
          all?.map((one) =>
            one.itemId === itemId
              ? ({
                  ...one,
                  ...times,
                  version: outcome.item.version,
                } as Occurrence)
              : one,
          ),
      );
    }
    // What is saved may no longer be what is on screen.
    if (outcome.kind !== "invalidFields" && outcome.kind !== "failed") {
      await Promise.all(
        [OCCURRENCES_KEY, ITEM_KEY].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    }
    // Nothing appears or moves while something else is in hand.
    await hand.current?.letGo;
    setPending((all) => all.filter((one) => one.itemId !== itemId));
    if (outcome.kind !== "saved") {
      setRefused({
        at: placeNow.current,
        words: wordsFor(outcome, item, zone),
      });
    } else if (outcome.undo) {
      offerUndo({ ...outcome.undo, message: `${title} was changed.` });
    }
  }

  return {
    hold,
    move,
    saving: new Set(pending.map((one) => one.itemId)),
    refusal: refused?.at === place ? refused.words : undefined,
    // The events with what is being saved where it was dropped.
    applied: (events: Shown[] | undefined) =>
      events?.map((event) => {
        const found = pending.find((one) => one.itemId === event.itemId);
        return found ? ({ ...event, ...found.times } as Shown) : event;
      }),
  };
}
