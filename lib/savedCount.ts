// The Saved count: how many of the buyer's saved items they can still get.
// The website header's Saved badge (and its Saved page summary) and the
// phone app's Saved tab badge use it. The app has a copy of this file, kept identical
// (dropyard-mobile src/lib/savedCount.ts), so the two numbers always match.
//
// Counted: items in the live Drop, on the Shelf, or queued for a Drop (the
// Sneak Peek). Not counted, though they stay on the Saved page in its
// unavailable group: sold, taken down (ARCHIVED), removed by the seller
// (`unavailable`), and reserved or claimed by another buyer.
//
// Worked out from each item of GET /api/watchlist: its status and the
// backend's `dropPlacement` (lib/dropPlacement.ts there). The time doesn't
// matter: as the Drop opens and closes, an item only moves between queued,
// live and Shelf, all three counted. A sale or a takedown shows up when
// Saved is next fetched.

export interface SavedItemLike {
  status?: string | null;
  placement?: string | null;
  dropPlacement?: string | null;
  unavailable?: boolean | null;
}

/** Whether a saved item still counts: live, on the Shelf, or queued for a Drop. */
export function isSavedAvailable(item: SavedItemLike | null | undefined): boolean {
  if (!item || item.unavailable) return false;
  // LIVE: in the live Drop or on the Shelf. DRAFT: queued for a Drop (the
  // server leaves private drafts out of Saved). Everything else is gone or
  // taken by another buyer: SOLD, ARCHIVED, REMOVED, RESERVED, CLAIMED.
  if (item.status !== "LIVE" && item.status !== "DRAFT") return false;
  const placed = item.dropPlacement;
  if (placed) return placed === "live" || placed === "queued" || placed === "shelf";
  // An older API without dropPlacement: a queued item is a DRAFT in a Drop.
  return item.status === "LIVE" || item.placement === "DROP";
}

export type SavedUnavailableReason = "Sold" | "Taken down" | "Removed" | "Reserved" | "Unavailable";

/**
 * Why a saved item no longer counts, for its "No longer available" card, or
 * null while it's available (isSavedAvailable). Reserved: another buyer's
 * claim was accepted (the page can say when the claim is the viewer's own).
 */
export function savedUnavailableReason(item: SavedItemLike | null | undefined): SavedUnavailableReason | null {
  if (isSavedAvailable(item)) return null;
  if (!item) return "Unavailable";
  if (item.status === "REMOVED" || item.unavailable) return "Removed";
  if (item.status === "SOLD") return "Sold";
  if (item.status === "ARCHIVED") return "Taken down";
  if (item.status === "RESERVED" || item.status === "CLAIMED") return "Reserved";
  return "Unavailable";
}

/** How many saved items still count (isSavedAvailable). */
export function savedAvailableCount(items: readonly (SavedItemLike | null | undefined)[] | null | undefined): number {
  return (items ?? []).filter(isSavedAvailable).length;
}

/**
 * The Saved page's summary: "6 saved" when everything is available,
 * "1 available · 6 saved", or "Nothing available · 6 saved".
 */
export function savedSummary(available: number, total: number): string {
  const saved = `${total} saved`;
  if (available >= total) return saved;
  return `${available > 0 ? `${available} available` : "Nothing available"} · ${saved}`;
}
