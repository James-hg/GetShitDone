// Where each event of one day is drawn in the grid. Times are minutes after
// midnight.

export const DAY_MINUTES = 24 * 60;
// Anything shorter is drawn as if it were this long, to be read and selected.
export const SHORTEST_DRAWN = 30;

export type Span = { start: number; end: number };
export type Place = {
  // Where the box begins, and how tall it is.
  top: number;
  length: number;
  // Which of the side by side columns it is in, and how many share the space.
  column: number;
  columns: number;
};

// Kept inside the day, and never shorter than can be read. An end that is not
// after its start, as in a repeated hour, is treated as very short.
function box({ start, end }: Span) {
  const top = Math.min(start, DAY_MINUTES - SHORTEST_DRAWN);
  const bottom = Math.min(Math.max(end, top + SHORTEST_DRAWN), DAY_MINUTES);
  return { top, bottom };
}

// Answers in the order given. Boxes that would cover each other go side by side.
// A group of them that touch, directly or through others, has equal columns.
export function placeEvents(spans: Span[]): Place[] {
  const boxes = spans
    .map((span, index) => ({ ...box(span), index }))
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom);
  const places: Place[] = [];
  // Where each column of the current group is free again.
  let free: number[] = [];
  let group: Place[] = [];
  const close = () => {
    for (const place of group) place.columns = free.length;
    free = [];
    group = [];
  };

  for (const { top, bottom, index } of boxes) {
    if (free.every((end) => end <= top)) close();
    const found = free.findIndex((end) => end <= top);
    const column = found === -1 ? free.length : found;
    free[column] = bottom;
    const place = { top, length: bottom - top, column, columns: 1 };
    group.push(place);
    places[index] = place;
  }
  close();
  return places;
}
