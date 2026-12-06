// Which of the buyer's items have a claim in play with a Messages thread.
//
// While one does, the item's "Save" and "Ask a question" give way to Messages
// (the client's call: buyer and seller talk there). Cards show an envelope
// that opens the thread instead of the heart, and the item page hides Save,
// Ask and the Q&A "Ask a question" prompt. The backend refuses a new question
// from such a buyer with the same rule (routes/questions.ts).
//
// In play: the offer or claim is pending, accepted (pickup to come), on the
// waitlist, or picked up (kept after the pickup: the item is theirs). Ended
// claims (declined, withdrawn/cancelled, expired) give Save and Ask back.
// A claim with no conversation (an old waitlisted one) keeps them: there is
// no thread to send the buyer to.
//
// Read from GET /api/claims/mine, which every claims view refetches on the
// shared claims version (lib/claimSync.ts), so the switch happens at once.

export const ONGOING_CLAIM_STATUSES: ReadonlySet<string> = new Set(["PROPOSED", "ACCEPTED", "WAITLISTED", "PICKED_UP"]);

export interface ClaimThread {
  conversationId: string;
  claimId: string;
  status: string;
}

type ClaimRow = {
  id?: string | null;
  status?: string | null;
  conversationId?: string | null;
  itemId?: string | null;
  item?: { id?: string | null } | null;
};

/**
 * itemId → the thread of the buyer's claim in play on it. `claims` is
 * /api/claims/mine's list, newest first: the newest claim on an item decides
 * (an older declined offer doesn't matter once a new one is pending, and a
 * withdrawn one ends it even if an older one had a thread).
 */
export function claimThreadsByItem(claims: readonly ClaimRow[] | null | undefined): Map<string, ClaimThread> {
  const out = new Map<string, ClaimThread>();
  const seen = new Set<string>();
  for (const c of claims ?? []) {
    const itemId = c?.itemId ?? c?.item?.id ?? null;
    if (!itemId || seen.has(itemId)) continue;
    seen.add(itemId);
    if (c.status && ONGOING_CLAIM_STATUSES.has(c.status) && c.conversationId && c.id) {
      out.set(itemId, { conversationId: c.conversationId, claimId: c.id, status: c.status });
    }
  }
  return out;
}

/** The thread's deep link: the buyer dashboard opens it on load. */
export function buyerThreadHref(conversationId: string): string {
  return "/buyer?mode=buyer&tab=messages&conversation=" + encodeURIComponent(conversationId);
}
