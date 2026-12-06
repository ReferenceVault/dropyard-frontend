// My items' order (client feedback): items with an active claim first, the
// most urgent first, then everything else in the order it already had.
//   0 · needs your action    an offer or claim waiting on the seller
//   1 · pickup today         an accepted sale whose pickup is today (or overdue)
//   2 · pickup pending       any other accepted sale
//   3 · waiting for the buyer the seller countered; the buyer's turn
// No import, so `node --test tests/claimOrder.test.mjs` runs it as is.

export const CLAIM_URGENCY = { action: 0, pickupToday: 1, pickupPending: 2, waitingForBuyer: 3 } as const;
export type ClaimUrgency = (typeof CLAIM_URGENCY)[keyof typeof CLAIM_URGENCY];

/**
 * Items with an urgency first (lowest first), then those without (null).
 * Stable: items of the same urgency, and the rest, keep their order in `items`.
 */
export function orderByUrgency<T>(items: readonly T[], urgencyOf: (item: T) => number | null): T[] {
  return items
    .map((item, index) => ({ item, index, u: urgencyOf(item) }))
    .sort((a, b) => (a.u ?? Infinity) - (b.u ?? Infinity) || a.index - b.index)
    .map((x) => x.item);
}

/**
 * The order to show while the seller is in the middle of something (a card
 * focused or hovered, a dialog open, a request on its way): the order they
 * were looking at (`shown`), so no card moves under their pointer. Items that
 * left the list are dropped; new ones go at the end, so nothing above shifts.
 * Once they're done, the page shows `desired` again.
 */
export function holdOrder(shown: readonly string[], desired: readonly string[]): string[] {
  const present = new Set(desired);
  const kept = shown.filter((id) => present.has(id));
  const keptSet = new Set(kept);
  return [...kept, ...desired.filter((id) => !keptSet.has(id))];
}
