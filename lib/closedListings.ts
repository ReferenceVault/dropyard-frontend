// Closed listings in the seller's My items: listings nobody can claim any
// more that aren't sales. The backend's placement rule (lib/dropPlacement.ts
// there) puts SOLD, ARCHIVED and REMOVED items "off"; sales keep their own
// place (a DropYard sale is in History, a "sold elsewhere" under Sold), so
// here "closed" is:
//   ARCHIVED: taken down by DropYard (an admin). The seller can't relist or
//             delete it (PATCH and DELETE /api/items/:id answer 409);
//   REMOVED:  deleted by the seller after buyers had touched it. GET
//             /api/items/mine leaves these out, so they only show if an
//             older API sends them.
// My items lists them under their own "Closed" filter, greyed out and
// newest first, and never in All or any other filter or count. The phone
// app has the same rule (dropyard-mobile src/lib/closedListings.ts).

export type ClosedReason = "Taken down" | "Removed";

const REASONS: Record<string, ClosedReason> = { ARCHIVED: "Taken down", REMOVED: "Removed" };

/** Why the listing is closed, from its backend status, or null while it's open (or sold). */
export function closedReason(item: { status?: string | null } | null | undefined): ClosedReason | null {
  return (item && item.status && REASONS[item.status]) || null;
}

type Dated = { removedAt?: string | null; updatedAt?: string | null; createdAt?: string | null };

/** When it closed, as best the API says: removedAt, else the last change (the takedown), else when it was listed. */
export function closedAt(item: Dated): number {
  const t = Date.parse(item.removedAt || item.updatedAt || item.createdAt || "");
  return Number.isFinite(t) ? t : 0;
}

/** Closed listings, newest first. */
export function sortClosed<T extends Dated>(items: T[]): T[] {
  return [...items].sort((a, b) => closedAt(b) - closedAt(a));
}
