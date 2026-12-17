// The item share image's rules (app/item/[id]/og/route.tsx and the item
// page's metadata): which card it is, the version that goes in its URL, and
// the Sneak Peek's opening text. No imports, so tests/ogImage.test.mjs runs
// it directly.

export interface OgItem {
  id: string;
  title: string;
  price: number;
  photos?: string[] | null;
  status: string;
  dropPlacement?: string | null;
}

/**
 *   photo    the first photo, the title and the price
 *   queued   a Sneak Peek (queued for the Drop): a branded card, "Opens Sat 8:00 AM ET"
 *   gone     sold, or taken down: a branded card, "No longer available"
 *   nophoto  a branded card with the title and the price
 * (Not public at all, or removed: the generic DropYard card, no item.)
 */
export type OgCard = "photo" | "queued" | "gone" | "nophoto";

export function ogCard(item: OgItem): OgCard {
  if (item.status === "SOLD" || item.status === "ARCHIVED" || item.status === "REMOVED") return "gone";
  if (item.dropPlacement === "queued" || item.status === "DRAFT") return "queued";
  return item.photos?.find(Boolean) ? "photo" : "nophoto";
}

/**
 * A short version of what the image shows (photo, title, price, status), for
 * its URL: a change makes a new URL, so the image can be cached for long and
 * a share after a change never gets the old picture.
 */
export function ogVersion(item: OgItem): string {
  const s = [item.photos?.find(Boolean) ?? "", item.title, item.price, item.status, item.dropPlacement ?? ""].join("|");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

/** "Opens Sat 8:00 AM ET" (Toronto); null when the time isn't known. */
export function ogOpensText(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", weekday: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `Opens ${get("weekday")} ${get("hour")}:${get("minute")} ${get("dayPeriod").toUpperCase()} ET`;
}

/** "Free" or "$80". */
export function ogPrice(price: number): string {
  return price === 0 ? "Free" : `$${price}`;
}

/** The title, cut at a word to fit two lines on the card (with an ellipsis). */
export function ogTitle(title: string, max = 64): string {
  const t = title.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:·-]+$/, "") + "…";
}
