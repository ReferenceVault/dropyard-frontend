// The seller Overview's state (BEFORE / DURING / AFTER) and its "Needs Your
// Attention" rows, as pure functions of the time and GET /api/items/overview.
// No imports, so `node --test tests/overviewState.test.mjs` runs them as is.
//
// States (times are Toronto instants from the endpoint):
//   DURING — the live Drop: liveStart ≤ now < closedStart. The last 3 hours
//            are "closing" (the closing-time row and note).
//   AFTER  — from the close (Sunday 7:00 PM) until Monday 6:00 PM (afterUntil:
//            the backend's afterDropDisplayUntil, the same rule as
//            lib/dropCycle.ts afterDropDisplayUntil), for every seller.
//            `tookPart` (the seller had items in that Drop's live pool, or a
//            sale in it) picks the full version or the simple one.
//   BEFORE — the rest; `preview` on the preview days (Thu–Fri).

export type OverviewStateName = "before" | "during" | "after";

export interface OverviewDrop {
  id: string | null;
  previewStart: string;
  liveStart: string;
  closedStart: string;
  /** Monday 6:00 PM Toronto after its close: when its AFTER state ends. */
  afterUntil: string;
  /** The seller had items in its live pool, or a sale in it. */
  hadActivity: boolean;
}

export interface OverviewStateInfo {
  state: OverviewStateName;
  /** BEFORE, on the preview days. */
  preview: boolean;
  /** DURING, in the last 3 hours. */
  closing: boolean;
  /** Which Drop the AFTER state is about ("current" once this week's has closed). */
  afterDrop: "current" | "closed" | null;
  /** AFTER: the seller took part in that Drop (the full version), else the simple one. */
  tookPart: boolean;
  /** The next moment the state (or its flags) can change, ms; null if none known. */
  changesAt: number | null;
}

export const CLOSING_WINDOW_MS = 3 * 3_600_000;

export function overviewState(now: number, drops: { current: OverviewDrop; closed: OverviewDrop }): OverviewStateInfo {
  const t = (iso: string) => Date.parse(iso);
  const cur = drops.current;
  const liveStart = t(cur.liveStart), closedStart = t(cur.closedStart);

  if (now >= liveStart && now < closedStart) {
    const closing = closedStart - now <= CLOSING_WINDOW_MS;
    return { state: "during", preview: false, closing, afterDrop: null, tookPart: false, changesAt: closing ? closedStart : closedStart - CLOSING_WINDOW_MS };
  }

  // The Drop that has closed most recently, as of now: this week's from its
  // close (even before the data is refetched), else the endpoint's "closed".
  const closedIsCurrent = now >= closedStart;
  const closed = closedIsCurrent ? cur : drops.closed;
  const until = t(closed.afterUntil);
  if (now >= t(closed.closedStart) && now < until) {
    return { state: "after", preview: false, closing: false, afterDrop: closedIsCurrent ? "current" : "closed", tookPart: closed.hadActivity, changesAt: until };
  }

  const previewStart = t(cur.previewStart);
  const preview = now >= previewStart && now < liveStart;
  const next = [previewStart, liveStart].filter((x) => x > now);
  return { state: "before", preview, closing: false, afterDrop: null, tookPart: false, changesAt: next.length ? Math.min(...next) : null };
}

// ── Needs Your Attention ─────────────────────────────────────────────────

export interface OverviewAttentionData {
  claims: Array<{ claimId: string; itemId: string; title: string; photo: string | null; proposedAt: string; amount: number; fullPrice: boolean; conversationId?: string | null }>;
  pickups: Array<{ claimId: string; itemId: string; title: string; photo: string | null; pickupSlot: string | null; acceptedAt: string; conversationId: string | null }>;
  missingDetails: Array<{ itemId: string; title: string; photo: string | null; missing: string[] }>;
  /** price: newer servers only (the fresh-start cards show it when it's there). */
  backOnShelf: Array<{ itemId: string; title: string; photo: string | null; price?: number }>;
  unsoldInCurrentDrop: number;
  messagesWaiting: number;
  drafts: number;
}

export type AttentionRow =
  | { kind: "closing"; key: string; count: number; closesAt: string }
  | { kind: "claim_review"; key: string; claimId: string; itemId: string; title: string; photo: string | null; proposedAt: string; amount: number; fullPrice: boolean; conversationId?: string | null }
  | { kind: "confirm_pickup"; key: string; claimId: string; itemId: string; title: string; photo: string | null; pickupSlot: string; conversationId: string | null }
  | { kind: "arrange_pickup"; key: string; claimId: string; itemId: string; title: string; photo: string | null; conversationId: string | null }
  | { kind: "back_on_shelf"; key: string; itemId: string; title: string; photo: string | null; price?: number }
  | { kind: "missing_details"; key: string; itemId: string; title: string; photo: string | null; missing: string[] }
  | { kind: "messages_waiting"; key: string; count: number }
  | { kind: "drafts"; key: string; count: number };

/** When a pickup is, by the buyer's suggested time (the page passes pickupWhen's kind). */
export type PickupKind = "today" | "past" | "upcoming" | "unscheduled";

/**
 * Every attention row, most urgent first: the closing-time row (DURING, last
 * 3 hours), claims to review, pickups to confirm (today or past), pickups
 * without a time, unsold items back on the Shelf (AFTER), listings missing
 * details, buyers waiting for a reply, drafts to finish. The page shows the
 * first 3 and a "See all" for the rest.
 */
export function buildAttention(
  info: Pick<OverviewStateInfo, "state" | "closing">,
  a: OverviewAttentionData,
  closesAt: string,
  pickupKind: (slot: string | null, acceptedAt: string) => PickupKind,
): AttentionRow[] {
  const rows: AttentionRow[] = [];
  if (info.state === "during" && info.closing && a.unsoldInCurrentDrop > 0) {
    rows.push({ kind: "closing", key: "closing", count: a.unsoldInCurrentDrop, closesAt });
  }
  for (const c of a.claims) rows.push({ kind: "claim_review", key: "claim-" + c.claimId, ...c });
  const confirm: AttentionRow[] = [], arrange: AttentionRow[] = [];
  for (const p of a.pickups) {
    const k = pickupKind(p.pickupSlot, p.acceptedAt);
    if (p.pickupSlot && (k === "today" || k === "past")) {
      confirm.push({ kind: "confirm_pickup", key: "confirm-" + p.claimId, claimId: p.claimId, itemId: p.itemId, title: p.title, photo: p.photo, pickupSlot: p.pickupSlot, conversationId: p.conversationId });
    } else if (!p.pickupSlot || k === "unscheduled") {
      arrange.push({ kind: "arrange_pickup", key: "arrange-" + p.claimId, claimId: p.claimId, itemId: p.itemId, title: p.title, photo: p.photo, conversationId: p.conversationId });
    }
    // An upcoming pickup needs nothing yet.
  }
  rows.push(...confirm, ...arrange);
  const onShelf = new Set<string>();
  if (info.state === "after") for (const s of a.backOnShelf) { onShelf.add(s.itemId); rows.push({ kind: "back_on_shelf", key: "shelf-" + s.itemId, ...s }); }
  // Once per item: an unsold item's "Improve Listing" covers missing details too.
  for (const m of a.missingDetails) if (!onShelf.has(m.itemId)) rows.push({ kind: "missing_details", key: "missing-" + m.itemId, ...m });
  if (a.messagesWaiting > 0) rows.push({ kind: "messages_waiting", key: "messages", count: a.messagesWaiting });
  if (a.drafts > 0) rows.push({ kind: "drafts", key: "drafts", count: a.drafts });
  return rows;
}

/**
 * The Needs Your Attention count (its badge, and the app's Selling tab badge too):
 * things to do, so the unsold "fresh start" group counts once however many
 * items it holds (8 unsold items + 1 draft = 2). Its own "See all N" still
 * shows the real number of items.
 */
export function attentionCount(rows: AttentionRow[]): number {
  const others = rows.filter((r) => r.kind !== "back_on_shelf").length;
  return others + (others === rows.length ? 0 : 1);
}
