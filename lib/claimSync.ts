// One "claims changed" signal for every view that shows claims.
//
// The Claims tab, the Messages banner and inbox pills, the seller's My items,
// orders count, history and overview each keep their own copy of claim data
// (their own fetch of /api/claims/mine, /api/claims/incoming or
// /api/items/mine). They used to refresh only on their own actions and on the
// claim:new / claim:updated socket events, so a counter sent from the Messages
// banner left the Claims card on the old amount until something else happened:
// in production the websocket never connects, so nothing else happened.
//
// Now they all follow one version number (useClaimsVersion, in
// context/useClaimsVersion.ts) and refetch when it moves. It moves:
//   - straight after any claim action of this user succeeds: apiRequest calls
//     notifyClaimsChanged() for every successful POST/PATCH/PUT/DELETE under
//     /api/claims/ or /api/items/:id/..., so no view depends on the socket to
//     learn about the user's own action;
//   - when the same user acts in another tab (BroadcastChannel);
//   - on a claim socket event (the other person's action), on reconnect, when
//     the tab comes back into view, and on a modest poll while a claim is
//     active and the socket is down (see useClaimsVersion).
// Triggers that land together are merged into one bump, and the views ask for
// their data with apiRequest's `dedupe`, so one bump costs one request per URL.

type Listener = () => void;

let version = 0;
const listeners = new Set<Listener>();

/** The current version. Views put it in their fetch effect's dependencies. */
export function getClaimsVersion(): number {
  return version;
}

/** useSyncExternalStore's subscribe. */
export function subscribeClaimsVersion(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function bump() {
  version += 1;
  lastBumpAt = Date.now();
  for (const l of [...listeners]) l();
}

let lastBumpAt = 0;
/** When the version last moved (ms since epoch), for focus throttling. */
export function lastClaimsRefreshAt(): number {
  return lastBumpAt;
}

// ── Background triggers: merged over a short window ────────────────────────
// A socket event, a focus and a poll tick can arrive within a few ms of each
// other; one refetch covers them all.
const MERGE_MS = 200;
let mergeTimer: ReturnType<typeof setTimeout> | null = null;

/** Something outside this tab may have changed a claim: refetch soon. */
export function requestClaimsRefresh(): void {
  if (typeof window === "undefined") return;
  if (mergeTimer) return;
  mergeTimer = setTimeout(() => {
    mergeTimer = null;
    bump();
  }, MERGE_MS);
}

// ── The user's own actions: at once ────────────────────────────────────────
// The server echoes every claim change back to both people over the socket.
// The echo of an action this tab just made is already covered by the bump
// below, so it's remembered here and skipped when it arrives (matched on
// claim id, status and amount, so the other person's next move on the same
// claim still refreshes).
const ECHO_MS = 5000;
type OwnChange = { id: string; status?: string; amount?: number; at: number };
let ownChanges: OwnChange[] = [];
let bumpQueued = false;

export type ClaimChange = { id?: string | null; status?: string | null; amount?: number | null };

function remember(change: ClaimChange | null | undefined) {
  const now = Date.now();
  ownChanges = ownChanges.filter((c) => now - c.at < ECHO_MS);
  if (change?.id) {
    ownChanges.push({
      id: change.id,
      status: change.status ?? undefined,
      amount: typeof change.amount === "number" ? change.amount : undefined,
      at: now,
    });
  }
}

let channel: BroadcastChannel | null = null;
let channelReady = false;
function getChannel(): BroadcastChannel | null {
  if (channelReady) return channel;
  channelReady = true;
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  try {
    channel = new BroadcastChannel("dropyard:claims");
    // The same user acting in another tab: that tab's views refresh at once;
    // this one catches up straight after.
    channel.onmessage = () => requestClaimsRefresh();
    // Node (tests) only: don't hold the process open. Browsers have no unref.
    (channel as unknown as { unref?: () => void }).unref?.();
  } catch {
    channel = null;
  }
  return channel;
}
// Listen from the start, not only once this tab has sent something itself.
if (typeof window !== "undefined") getChannel();

/** A claim action of this user just succeeded: every view refetches now. */
export function notifyClaimsChanged(change?: ClaimChange | null): void {
  if (typeof window === "undefined") return;
  remember(change);
  // A background refresh waiting to fire is covered by this one.
  if (mergeTimer) { clearTimeout(mergeTimer); mergeTimer = null; }
  // Several notifies in one tick (an action and its follow-up) bump once.
  if (!bumpQueued) {
    bumpQueued = true;
    queueMicrotask(() => { bumpQueued = false; bump(); });
  }
  try { getChannel()?.postMessage({ at: Date.now() }); } catch { /* another tab will catch up on focus */ }
}

/** A claim:new / claim:updated socket event. Skips the echo of our own action. */
// Every view listens, and socket.io hands each listener the same payload
// object: handle each event once, or the second view would miss the echo
// the first one just consumed.
const seenEvents = new WeakSet<object>();
export function onClaimSocketEvent(payload: unknown): void {
  if (payload && typeof payload === "object") {
    if (seenEvents.has(payload)) return;
    seenEvents.add(payload);
  }
  const p =(payload && typeof payload === "object" ? payload : {}) as { claimId?: unknown; status?: unknown; amount?: unknown };
  const id = typeof p.claimId === "string" ? p.claimId : null;
  if (id) {
    const now = Date.now();
    const echo = ownChanges.find((c) =>
      c.id === id
      && now - c.at < ECHO_MS
      && (typeof p.status !== "string" || c.status === undefined || c.status === p.status)
      && (typeof p.amount !== "number" || c.amount === undefined || c.amount === p.amount));
    if (echo) {
      // One echo per action: a second event with the same details is news.
      ownChanges = ownChanges.filter((c) => c !== echo);
      return;
    }
  }
  requestClaimsRefresh();
}

// ── Which requests are claim actions ───────────────────────────────────────
// Every claim route (/api/claims/:id/accept, decline, cancel, amount,
// picked-up, confirm-receipt, pickup-time, review...) and every item route
// that can create or close a claim (/api/items/:id/claim, sold-elsewhere,
// withdraw, delete...). Item edits that don't touch claims also match; the
// cost is one extra refetch after an edit, which is cheap and rare.
const CLAIM_ACTION = /^\/api\/(claims|items)\/[^/?#]+/;
const MUTATING = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export function isClaimAction(method: string, path: string): boolean {
  return MUTATING.has(method) && CLAIM_ACTION.test(path);
}

/** Pull the claim a claim route answered with, for echo matching. */
export function claimFromResponse(data: unknown): ClaimChange | null {
  const claim = (data && typeof data === "object" ? (data as { claim?: unknown }).claim : null) as
    { id?: unknown; status?: unknown; amount?: unknown } | null | undefined;
  if (!claim || typeof claim !== "object" || typeof claim.id !== "string") return null;
  return {
    id: claim.id,
    status: typeof claim.status === "string" ? claim.status : null,
    amount: typeof claim.amount === "number" ? claim.amount : null,
  };
}
