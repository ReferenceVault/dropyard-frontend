// Where an item sits in the Drop cycle for the buyer looking at it right now,
// and so which badge it wears: "Sneak Peek" (queued for a Drop that hasn't
// opened), "Live Drop" (claimable in the open Drop) or "On the Shelf".
//
// The rule is the backend's (src/lib/dropPlacement.ts, dropPlacementOf): the
// buyer routes send each item's `dropPlacement`, worked out when the page
// asked, with the item's own Drop window (`dropOpensAt`, `dropClosesAt`) for
// queued and Drop items. This moves it on by the page's clock, so the badge
// and the claim button switch at the second the Drop opens (Saturday 8:00 AM
// ET) or closes, without a reload:
//   - a queued or Drop item follows its window: before the opening it's
//     queued, during the Drop it's live, after the close it's on the Shelf;
//   - a Shelf item joins the live pool while any Drop is live.
// The item's `placement` column alone can't say this: a queued item already
// has placement DROP days before its Drop opens, which is how the item page
// came to show "LIVE DROP" on a Sneak Peek item.
//
// Items without the server's fields (the demo data, an older API) fall back
// to their status and pool: DRAFT ("preview") is queued, a Shelf item is live
// only during a Drop, a Drop item is live.

export type BuyerPlacement = "live" | "queued" | "shelf" | "draft" | "off";

export interface PlaceableBuyerItem {
  /** The API's dropPlacement, when it sent one. */
  dropPlacement?: string | null;
  dropOpensAt?: string | null;
  dropClosesAt?: string | null;
  /** The buyer adapter's pool: "drop" | "shelf". */
  layer?: string | null;
  /** The buyer adapter's status: "live" | "preview" | "claimed". */
  status?: string | null;
}

const KNOWN = new Set(["live", "queued", "shelf", "draft", "off"]);

function ms(iso: string | null | undefined): number {
  if (!iso) return NaN;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : NaN;
}

/**
 * The item's placement at `nowMs`. `dropIsLive` is the page's own reading of
 * the Drop schedule (useDropSchedule), used for Shelf items and for items
 * without a window. With no clock (`nowMs` null) the API's placement stands
 * as it was sent.
 */
export function placementAt(item: PlaceableBuyerItem | null | undefined, nowMs: number | null, dropIsLive: boolean): BuyerPlacement {
  if (!item) return "off";
  const server = typeof item.dropPlacement === "string" && KNOWN.has(item.dropPlacement)
    ? (item.dropPlacement as BuyerPlacement)
    : null;

  if (server === "draft" || server === "off") return server;

  if (server) {
    if (nowMs === null || !Number.isFinite(nowMs)) return server;
    const opens = ms(item.dropOpensAt);
    const closes = ms(item.dropClosesAt);
    if ((server === "queued" || server === "live") && Number.isFinite(opens) && Number.isFinite(closes)) {
      if (nowMs < opens) return "queued";
      if (nowMs < closes) return "live";
      return dropIsLive ? "live" : "shelf";
    }
    if (server === "queued") return "queued";
    // A Shelf item, or a Drop item with no window: the live pool is the
    // Drop's and every Shelf item while one is open.
    return dropIsLive ? "live" : "shelf";
  }

  if (item.status === "preview") return "queued";
  if (item.layer === "shelf") return dropIsLive ? "live" : "shelf";
  return "live";
}

/** "Opens Saturday 8:00 AM ET" for a queued item's Drop, or null without one. */
export function opensLabel(iso: string | null | undefined, nowMs?: number | null): string | null {
  const t = ms(iso);
  if (!Number.isFinite(t)) return null;
  const tz = "America/Toronto";
  const weekday = new Intl.DateTimeFormat("en-CA", { timeZone: tz, weekday: "long" }).format(t);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true }).format(t);
  // More than six days away a weekday alone would name the wrong week.
  const far = typeof nowMs === "number" && t - nowMs > 6 * 24 * 3600 * 1000;
  const day = far
    ? weekday + ", " + new Intl.DateTimeFormat("en-CA", { timeZone: tz, month: "short", day: "numeric" }).format(t)
    : weekday;
  return "Opens " + day + " " + time + " ET";
}
