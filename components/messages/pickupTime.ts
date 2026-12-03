// The pickup time saved on a claim, for every place that shows one (My items
// cards, the seller Overview, Messages banners, the buyer's Claims tab).
// Re-exported from claimStatus.ts. No imports, so `node --test
// tests/pickupTime.test.mjs` loads it as is.
const TZ = "America/Toronto";
const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

// ── A pickup time saved on the claim ─────────────────────────────────────────
// Either person can save the agreed time (the app's "Set time", PATCH
// /api/claims/:id/pickup-time). It is stored as pickupAt, and as text in
// pickupSlot, "Tue Dec 1, 6:00 PM" (Toronto), replacing the buyer's
// suggestion there. So wherever pickupAt is known, it decides; where only the
// text is known (the seller Overview), that exact format marks a saved time:
// a buyer's suggestion always has a " · " ("Saturday · 9 am - 12 pm").
const SAVED_SLOT_RE = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}, (\d{1,2}:\d{2} [AP]M)$/;
const SAVED_PARTS = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

/** The saved pickup time, or null (none, or not a date). */
export function savedPickupAt(pickupAt: string | Date | null | undefined): Date | null {
  if (!pickupAt) return null;
  const at = new Date(pickupAt);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** A saved time as text: { day: "Tue Dec 1", clock: "6:00 PM", text: "Tue Dec 1, 6:00 PM" }, Toronto. */
export function savedPickupText(at: Date): { day: string; clock: string; text: string } {
  const parts = SAVED_PARTS.formatToParts(at);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((x) => x.type === type)?.value ?? "";
  const day = get("weekday") + " " + get("month") + " " + get("day");
  const clock = get("hour") + ":" + get("minute") + " " + get("dayPeriod").toUpperCase();
  return { day, clock, text: day + ", " + clock };
}

/** The clock time ("6:00 PM") when pickupSlot holds a saved time's text; null for a suggestion. */
export function savedSlotClock(slot: string | null | undefined): string | null {
  const m = SAVED_SLOT_RE.exec(String(slot || "").trim());
  return m ? m[3] : null;
}

/** Whether two moments fall on the same Toronto calendar day. */
export function sameTorontoDay(a: Date, b: Date): boolean {
  return DAY_KEY.format(a) === DAY_KEY.format(b);
}
