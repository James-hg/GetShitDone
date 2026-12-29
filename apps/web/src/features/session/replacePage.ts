// Loads another page afresh in place of this one, which drops everything held in
// memory. Kept apart so that tests can watch it: jsdom cannot load pages.
export function replacePage(url: string) {
  window.location.replace(url);
}
