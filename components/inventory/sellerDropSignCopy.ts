// What the seller's My items sign says (components/inventory/SellerDropSign.jsx),
// as pure functions of the time and the seller's counts. No imports, so
// `node --test tests/sellerDropSignCopy.test.mjs` runs them as is.
//
// How listings really behave (backend: routes/items.ts, lib/phaseTransitions.ts,
// lib/dropSeeder.ts), which every sentence below has to match:
//   · A Shelf item is LIVE from the moment it's listed: buyers can claim it in
//     every phase. While the Drop is live, Discover shows Shelf and Drop items
//     together as one live pool, so a Shelf item is in the Drop with nothing
//     to do. It is never moved: it stays on the Shelf after the Drop.
//   · A queued item (listed "for the Drop") is DRAFT until the Drop opens:
//     buyers can preview it from Thursday (Sneak Peek) but can't claim it.
//     At Saturday 8:00 AM it goes LIVE. Queued while the Drop is live, it goes
//     live at once. Queued after the close, it carries forward to next week's.
//   · At Sunday 7:00 PM, unsold Drop items move to the Shelf (LIVE), still
//     for sale. Shelf items stay where they are.
// So "anything you list before Saturday 8:00 AM" is in the Drop either way:
// a Shelf listing is already selling, a queued one opens with the Drop.

export type SignState = "before" | "live" | "closing" | "after";

export interface SignCounts {
  /** On the Shelf now (between Drops). */
  shelf: number;
  /** Queued for the next Drop. */
  queued: number;
  /** In the live Drop: its Drop items and Shelf items (during the Drop). */
  live: number;
  /** Private drafts (not queued). */
  draft: number;
  /** Accepted claims waiting to be picked up. */
  pickups: number;
}

export interface SignTimes {
  /** "Saturday" / "8:00 AM": the next opening (Toronto). */
  openDay: string;
  openTime: string;
  /** "Sunday" / "7:00 PM": the current Drop's close (Toronto). */
  closeDay: string;
  closeTime: string;
}

export interface SignCopy {
  /** The handwritten title beside the countdown. */
  hand: string;
  /** What the countdown counts to, for screen readers ("Drop opens in"). */
  lead: string;
  /** The bold line. */
  line: string;
  /** The smaller line under it. */
  sub: string;
  /** The closing-time price tools are shown (last 3 hours, unsold items). */
  tools: boolean;
}

/** Hours from Sunday 7:00 PM to Tuesday 00:00: the "after the Drop" window. */
export const AFTER_WINDOW_HOURS = 29;

/**
 * Which face the sign shows. `phase` is My items' coarse Drop phase
 * ("between" | "live" | "closing"); `hoursSinceClose` is the time since the
 * most recent Drop closed. After the close until the end of the Monday that
 * follows (the seller Overview's AFTER window), it's "after".
 */
export function signState(phase: string, hoursSinceClose: number): SignState {
  if (phase === "live") return "live";
  if (phase === "closing") return "closing";
  if (hoursSinceClose >= 0 && hoursSinceClose < AFTER_WINDOW_HOURS) return "after";
  return "before";
}

const n = (count: number, one: string, many: string) => (count === 1 ? one : many);

export function signCopy(state: SignState, c: SignCounts, t: SignTimes, { preview = false } = {}): SignCopy {
  const opens = t.openDay + " " + t.openTime;         // "before Saturday 8:00 AM"
  const opensOn = t.openTime + " on " + t.openDay;    // "at / from 8:00 AM on Saturday"
  const drop = t.openDay + "’s Drop";    // "Saturday's Drop"

  if (state === "live" || state === "closing") {
    const closes = t.closeDay + " " + t.closeTime; // "Sunday 7:00 PM"
    const hand = "Drop closes in";
    if (c.live === 0) {
      return {
        hand, lead: hand, tools: false,
        line: "None of your items are in this Drop.",
        sub: "Anything you list before " + closes + " goes live in it right away.",
      };
    }
    if (state === "closing") {
      return {
        hand, lead: hand, tools: true,
        line: "Last call: " + c.live + " " + n(c.live, "item", "items") + " still unsold.",
        sub: "Lower a price or make something free to sell it now. Anything unsold at " + t.closeTime + " ends up on your Shelf, still for sale.",
      };
    }
    return {
      hand, lead: hand, tools: false,
      line: "Your " + c.live + " " + n(c.live, "item is", "items are") + " live in the Drop.",
      sub: "Buyers can claim " + n(c.live, "it", "them") + " now. Anything unsold at " + closes + " ends up on your Shelf, still for sale.",
    };
  }

  const hand = "Next Drop opens in";

  if (state === "after") {
    const nextDrop = "next " + drop; // "next Saturday's Drop"
    const queuedLine = c.queued > 0
      ? "Your " + c.queued + " queued " + n(c.queued, "item opens", "items open") + " in " + nextDrop + "."
      : "Queue items now for " + nextDrop + ".";
    const pickups = c.pickups > 0
      ? " " + c.pickups + " " + n(c.pickups, "pickup", "pickups") + " still to hand over."
      : "";
    return {
      hand, lead: hand, tools: false,
      line: c.shelf > 0
        ? "The Drop has closed. Your " + c.shelf + " Shelf " + n(c.shelf, "item is", "items are") + " still for sale."
        : "The Drop has closed.",
      sub: queuedLine + pickups,
    };
  }

  // Before the next Drop.
  const s = c.shelf, q = c.queued;
  if (s > 0 && q > 0) {
    return {
      hand, lead: hand, tools: false,
      line: "Your " + s + " Shelf " + n(s, "item", "items") + " and " + q + " queued " + n(q, "item", "items") + " will all be in " + drop + ".",
      sub: preview
        ? "Shelf items are selling now. Buyers can preview your queued " + n(q, "item", "items") + " and claim " + n(q, "it", "them") + " from " + opensOn + "."
        : "Shelf items are selling now. Queued items go live at " + opensOn + ".",
    };
  }
  if (s > 0) {
    return {
      hand, lead: hand, tools: false,
      line: s === 1
        ? "Your Shelf item rolls into " + drop + " automatically."
        : "Your " + s + " Shelf items roll into " + drop + " automatically.",
      sub: "Nothing queued yet. Anything you list before " + opens + " joins " + n(s, "it", "them") + ".",
    };
  }
  if (q > 0) {
    return {
      hand, lead: hand, tools: false,
      line: "Your " + q + " queued " + n(q, "item opens", "items open") + " in " + drop + ".",
      sub: (preview ? "Buyers can preview " + n(q, "it", "them") + " now" : "Buyers can preview " + n(q, "it", "them") + " from Thursday")
        + " and claim " + n(q, "it", "them") + " from " + opensOn + ".",
    };
  }
  return {
    hand, lead: hand, tools: false,
    line: "Nothing in " + drop + " yet.",
    sub: c.draft > 0
      ? "You have " + c.draft + " " + n(c.draft, "draft", "drafts") + ". Queue " + n(c.draft, "it", "them") + ", or list something new, before " + opens + "."
      : "Anything you list before " + opens + " will be in it.",
  };
}
