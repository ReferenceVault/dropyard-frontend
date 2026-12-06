"use client";

// GET /api/items/overview for the seller Overview, kept current:
//   · refetched on claim and message events (a new claim, an accept, a
//     pickup, a buyer's message), so rows and numbers update live;
//   · refetched when the Overview's state is due to change (changesAt), so
//     it switches BEFORE → DURING → AFTER → BEFORE without a reload (the
//     close, Sunday 7:00 PM, and Monday 6:00 PM included);
//   · refetched when the page asks (`refreshKey`, e.g. after a confirmed pickup).
// With the dashboard's simulated clock on, the time is sent along (`?at=`, a
// development aid the server ignores in production).

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { useDropCycle } from "@/context/DropCycleContext";
import { useSocketEvent } from "@/context/SocketContext";
import { useClaimsVersion } from "@/context/useClaimsVersion";
import type { OverviewAttentionData, OverviewDrop } from "./overviewState";

// sold_elsewhere: the seller marked it sold outside DropYard. Not a DropYard
// sale: no Overview number counts it.
export type ListingStatus = "sold" | "sold_elsewhere" | "pickup_pending" | "claimed" | "queued" | "live" | "shelf" | "back_on_shelf";
// soldPrice: on a completed sale ("sold"), the amount the claim was agreed at;
// null otherwise (sold elsewhere was not a DropYard sale).
export interface ListingCard { id: string; title: string; price: number; photo: string | null; status: ListingStatus; soldPrice?: number | null }
export interface SnapshotPeriod { sold: number; lb: number; neighbours: number }

export interface SellerOverviewData {
  at: string;
  drops: { current: OverviewDrop; closed: OverviewDrop; next: { liveStart: string; closedStart: string } };
  stats: { activeListings: number; itemsClaimed: number; awaitingPickup: number; completedSales: number; itemsSoldClosedDrop: number; inCurrentDrop: number };
  attention: OverviewAttentionData;
  listings: { recent: ListingCard[]; liveDrop: ListingCard[]; postDrop: ListingCard[]; postDropCount: number };
  snapshot: { last30Days: SnapshotPeriod; currentDrop: { claimed: number; lb: number; neighbours: number }; closedDrop: SnapshotPeriod };
}

export function useSellerOverview(accessToken: string | null, refreshKey: number, changesAt: number | null) {
  const { simulatedDate, effectiveNow } = useDropCycle();
  const [data, setData] = useState<SellerOverviewData | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  // Claim changes (the seller's own actions anywhere, the buyer's, a
  // returning tab): the shared claims version (lib/claimSync).
  const claimsVersion = useClaimsVersion();
  useSocketEvent("message:new", refresh);

  // The (simulated) time at fetch time: read from a ref, since it ticks.
  const nowRef = useRef(effectiveNow);
  useEffect(() => { nowRef.current = effectiveNow; });
  const simulated = !!simulatedDate;

  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    const at = simulated ? "?at=" + encodeURIComponent(nowRef.current.toISOString()) : "";
    apiRequest<SellerOverviewData>("/api/items/overview" + at, { token: accessToken })
      .then((d) => { if (!cancelled) { setData(d); setFailed(false); } })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [accessToken, tick, refreshKey, simulated, claimsVersion]);

  // Refetch when the state changes (the Drop opening, closing...), once per
  // change, read off the running clock. Two ways a change shows:
  //   - the page's next change time moves on from one that has passed: the
  //     page switches state in the very render the clock crosses it (the
  //     Drop opens → "during", whose next change is the close), so the old
  //     "refetch at changesAt + 1 s" timer was cleared before it fired, and
  //     the Overview said "Live Drop Listings · Nothing listed" with the
  //     pre-Drop data until something else refetched;
  //   - the clock passes the change time and the state stays (the data
  //     decides, e.g. pickups after a close).
  // No timer set in advance: one armed from the clock's first reading also
  // missed under the dev clock and stalls while a laptop sleeps.
  const nowMs = effectiveNow.getTime();
  const refreshedFor = useRef<number | null>(null);
  const fire = useCallback((boundary: number) => {
    if (refreshedFor.current === boundary) return;
    refreshedFor.current = boundary;
    refresh();
  }, [refresh]);
  const prevChangesAt = useRef<number | null>(changesAt);
  useEffect(() => {
    const prev = prevChangesAt.current;
    prevChangesAt.current = changesAt;
    if (prev !== null && prev !== changesAt && nowMs >= prev) fire(prev);
    // Only when the target moves; nowMs is read as it is then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changesAt, fire]);
  const due = changesAt !== null && nowMs >= changesAt + 1000;
  useEffect(() => {
    if (due && changesAt !== null) fire(changesAt);
  }, [due, changesAt, fire]);

  return { data, failed, now: effectiveNow, refresh };
}
