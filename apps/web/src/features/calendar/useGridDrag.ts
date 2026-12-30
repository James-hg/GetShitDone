// Dragging in the hour grid, with a mouse or a pen. A finger is left to scroll.
import {
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  changed,
  keyOf,
  moveBy,
  resizeBy,
  type Timed,
  type Times,
} from "./drag";
import { DAY_MINUTES } from "./placeEvents";

// A pointer that moves less than this far, in pixels, is still a click.
const THRESHOLD = 5;
// How much of a box, from its foot, drags its end. The shortest box is drawn
// four times as tall, so most of it still moves it.
const EDGE = 8;
// Near the grid's upper or lower edge it scrolls, this far each frame.
const NEAR = 40;
const SPEED = 8;

export type Held = {
  key: string;
  // The item as it would be if it were dropped now.
  preview: Timed;
  mode: "move" | "resize";
};

export function useGridDrag({
  scroller,
  enabled,
  items,
  saving,
  onHold,
  onDrop,
}: {
  scroller: RefObject<HTMLDivElement | null>;
  enabled: boolean;
  items: Timed[];
  // The items whose drop has not been answered, which cannot be moved.
  saving: Set<string>;
  // Something has been picked up, or let go.
  onHold: (holding: boolean) => void;
  onDrop: (item: Timed, times: Times) => void;
}) {
  const [held, setHeld] = useState<Held | null>(null);
  // Puts down what is in hand, if anything is.
  const abandon = useRef<(() => void) | null>(null);

  // The page or the view changing, or the grid going, ends a drag.
  useEffect(() => () => abandon.current?.(), []);
  useEffect(() => {
    if (!enabled) abandon.current?.();
  }, [enabled]);

  function onPointerDown(down: PointerEvent) {
    const { pointerId, pointerType, button, isPrimary } = down;
    if (!enabled || !isPrimary || button !== 0 || pointerType === "touch") {
      return;
    }
    // With a key held, a click means something else to the browser.
    if (down.ctrlKey || down.metaKey || down.shiftKey || down.altKey) return;
    const link = (down.target as Element).closest("a");
    const slot = link?.closest<HTMLElement>("[data-item]");
    const item = items.find((one) => keyOf(one) === slot?.dataset.item);
    if (!link || !slot || !item) return;

    const box = scroller.current!;
    // Dragging one that is being saved does nothing, and opens nothing.
    const fixed = saving.has(item.itemId);
    const columns = () => [
      ...box.querySelectorAll<HTMLElement>("[data-hours]"),
    ];
    const from = columns().indexOf(slot.parentElement!);
    const grabbed = columns()[from]!.dataset.date!;
    const minutesAt = (y: number) => {
      const day = columns()[0]!.getBoundingClientRect();
      return ((y - day.top) / day.height) * DAY_MINUTES;
    };
    // Below the day names, which cover the hours scrolled past.
    const headEnds = () =>
      box.getBoundingClientRect().top +
      box.querySelector<HTMLElement>("[data-corner]")!.offsetHeight;
    const mode =
      slot.dataset.resizable !== undefined &&
      down.clientY >= link.getBoundingClientRect().bottom - EDGE
        ? "resize"
        : "move";
    const pressed = { x: down.clientX, y: down.clientY };
    const pressedMinutes = minutesAt(pressed.y);

    let at = pressed;
    let dragging = false;
    let by = 0;
    let frame = 0;

    // Shows where it would go from where the pointer is now.
    function follow() {
      const all = columns();
      const across = all.findIndex(
        (column) => at.x < column.getBoundingClientRect().right,
      );
      const days = (across === -1 ? all.length - 1 : across) - from;
      const y = Math.min(
        Math.max(at.y, headEnds()),
        box.getBoundingClientRect().bottom,
      );
      const minutes = minutesAt(y) - pressedMinutes;
      by =
        mode === "move"
          ? moveBy(item!.startAt, grabbed, days, minutes)
          : resizeBy(item!.startAt, item!.endAt!, grabbed, days, minutes);
      setHeld({
        key: keyOf(item!),
        preview: { ...item!, ...changed(item!, mode, by) },
        mode,
      });
    }

    // Only the way the pointer has gone, so that picking up a box that is
    // already near an edge does not move the grid.
    function scroll() {
      const { bottom } = box.getBoundingClientRect();
      const up = at.y < pressed.y && at.y < Math.max(headEnds(), 0) + NEAR;
      const down =
        at.y > pressed.y && at.y > Math.min(bottom, window.innerHeight) - NEAR;
      if (up || down) {
        box.scrollTop += up ? -SPEED : SPEED;
      }
      frame = requestAnimationFrame(scroll);
    }

    function move(event: globalThis.PointerEvent) {
      if (event.pointerId !== pointerId) return;
      // Let go of where the page could not hear it.
      if (event.buttons === 0) return end("released", false);
      at = { x: event.clientX, y: event.clientY };
      if (!dragging) {
        const far = Math.hypot(at.x - pressed.x, at.y - pressed.y);
        if (far < THRESHOLD) return;
        dragging = true;
        // Held by the grid, which stays while the box moves between days.
        box.setPointerCapture(pointerId);
        // The press gave the box focus, which would otherwise stay with it, and
        // after any use of the keyboard show as a ring, and widen it.
        (document.activeElement as HTMLElement | null)?.blur();
        if (!fixed) {
          onHold(true);
          // However the grid is scrolled, the box stays under the pointer.
          window.addEventListener("scroll", follow, true);
          frame = requestAnimationFrame(scroll);
        }
      }
      if (!fixed) follow();
    }
    function up(event: globalThis.PointerEvent) {
      if (event.pointerId === pointerId) end("released", true);
    }
    function cancel(event: globalThis.PointerEvent) {
      if (event.pointerId === pointerId) end("cancelled", false);
    }
    function lost(event: globalThis.PointerEvent) {
      if (event.pointerId === pointerId) end("down", false);
    }
    function key(event: KeyboardEvent) {
      if (event.key !== "Escape" || !dragging) return;
      event.preventDefault();
      end("down", false);
    }

    // "button" is what has become of the mouse button.
    function end(button: "down" | "released" | "cancelled", drop: boolean) {
      abandon.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", follow, true);
      box.removeEventListener("lostpointercapture", lost);
      cancelAnimationFrame(frame);
      if (!dragging) return;
      dragging = false;
      if (box.hasPointerCapture(pointerId)) {
        box.releasePointerCapture(pointerId);
      }
      // A cancelled pointer is followed by no click.
      if (button !== "cancelled") swallowClick(button === "released");
      setHeld(null);
      // Before the grid is free to change, so that the box never jumps back.
      if (drop && by !== 0) onDrop(item!, changed(item!, mode, by));
      if (!fixed) onHold(false);
    }

    abandon.current?.();
    abandon.current = () => end("down", false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
    box.addEventListener("lostpointercapture", lost);
  }

  return { held, onPointerDown };
}

// The click that ends a drag must not open the item.
function swallowClick(released: boolean) {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const stop = () => {
    window.removeEventListener("click", swallow, true);
    window.removeEventListener("pointerdown", stop, true);
    window.removeEventListener("pointerup", soon, true);
    window.removeEventListener("keydown", pressed, true);
  };
  // Nor the one after it, should the release never be heard: a click from the
  // keyboard is someone else's.
  const pressed = (event: KeyboardEvent) => {
    if (event.key === "Enter") stop();
  };
  // The click follows the release at once, before any timer.
  const soon = () => void setTimeout(stop);
  window.addEventListener("click", swallow, true);
  window.addEventListener("pointerdown", stop, true);
  window.addEventListener("keydown", pressed, true);
  if (released) soon();
  else window.addEventListener("pointerup", soon, true);
}
