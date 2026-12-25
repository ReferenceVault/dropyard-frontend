"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { shortName, type ResolvedAvatar } from "@/lib/avatar";
import { useClaimsVersion } from "@/context/useClaimsVersion";
import { claimThreadsByItem } from "@/lib/claimThreads";
import { neighbourhoodLabel } from "@/lib/neighbourhoodLabel";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

interface ApiItem {
  id: string;
  title: string;
  price: number;
  photos?: string[];
  status: string;
  placement: string;
  queuedAt?: string | null;
  seller?: { id?: string; name?: string | null; neighborhood?: string | null; avatar?: ResolvedAvatar | null } | null;
  _count?: { watchlist?: number };
}

export interface HomeItem {
  id: string;
  title: string;
  price: number;
  photo: string | null;
  neighbourhood: string;
  sellerId: string | null;
  /** "First L." — the homepage is public, so never a full surname. */
  sellerName: string;
  /** DROP (this week's Drop) or SHELF (claimable any time). */
  placement: string;
  sellerAvatar: ResolvedAvatar | null;
}

export interface DropStats {
  items: number;
  saves: number;
  sellers: number;
}

export type LoadState = "loading" | "ready" | "error";

const NO_SAVED_ITEMS = new Set<string>();
const NO_CLAIM_THREADS: ReadonlyMap<string, string> = new Map();

function toHomeItem(api: ApiItem): HomeItem {
  return {
    id:            api.id,
    title:         api.title || "Item",
    price:         Number(api.price) || 0,
    photo:         api.photos?.find(Boolean) ?? null,
    neighbourhood: neighbourhoodLabel(api.seller?.neighborhood) || "Nearby",
    sellerId:      api.seller?.id ?? null,
    sellerName:    shortName(api.seller?.name),
    sellerAvatar:  api.seller?.avatar ?? null,
    placement:     api.placement,
  };
}

/** "Worth a closer look" holds up to 12 (three rows of four on desktop; the
 *  grid shows the first 8, four rows of two, below 1024px). */
export const FEATURED_MAX = 12;

/** Each item once, first occurrence kept. */
function uniqueById(items: ApiItem[]): ApiItem[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)));
}

/** Real subscriber count, only once the backend says it's worth showing. */
export function useNeighbourCount() {
  const [neighbourCount, setNeighbourCount] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch(`${BASE_URL}/api/email-subscriptions/count`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!cancelled && j?.showProof && typeof j.total === "number") setNeighbourCount(j.total);
      })
      .catch(() => { /* the line just stays hidden */ });
    return () => { cancelled = true; };
  }, []);
  return neighbourCount;
}

export function useHomeData() {
  const router = useRouter();
  const { user } = useAuth();
  const [state, setState] = useState<LoadState>("loading");
  const [featured, setFeatured] = useState<HomeItem[]>([]);
  const [liveFeatured, setLiveFeatured] = useState<HomeItem[]>([]);
  const [shelf, setShelf] = useState<HomeItem[]>([]);
  const [liveItems, setLiveItems] = useState<HomeItem[]>([]);
  const [feedPhase, setFeedPhase] = useState<string | null>(null);
  const [dropStats, setDropStats] = useState<DropStats | null>(null);
  const neighbourCount = useNeighbourCount();
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [claimedIds, setClaimedIds] = useState<Set<string>>(new Set());
  // itemId → conversationId of my claim in play on it (lib/claimThreads.ts).
  const [claimThreads, setClaimThreads] = useState<ReadonlyMap<string, string>>(new Map());
  const [loadCount, setLoadCount] = useState(0);
  const reload = useCallback(() => setLoadCount((n) => n + 1), []);

  // One page of the feed feeds every surface, split by placement. The feed is
  // empty of Drop items until PREVIEW, so sneak-peek fills "this week's finds"
  // Monday to Wednesday.
  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      apiRequest<{ items?: ApiItem[]; phase?: string }>("/api/items?limit=100"),
      apiRequest<{ items?: ApiItem[] }>("/api/items/sneak-peek"),
    ]).then(([feedResult, peekResult]) => {
      if (cancelled) return;
      if (feedResult.status === "rejected") { setState("error"); return; }
      const feed = feedResult.value.items ?? [];
      const peek = peekResult.status === "fulfilled" ? peekResult.value.items ?? [] : [];

      // During PREVIEW the feed's Drop branch doesn't exclude private drafts,
      // so only items the seller committed to the Drop are shown here (BUG-093).
      const dropItems = feed.filter((i) => i.placement === "DROP" && (i.status !== "DRAFT" || i.queuedAt));
      const seen = new Set(dropItems.map((i) => i.id));
      const upcoming = uniqueById([...dropItems, ...peek.filter((i) => !seen.has(i.id))]);

      // Between Drops: this week's Drop items (the Shelf has its own section).
      setFeatured(upcoming.slice(0, FEATURED_MAX).map(toHomeItem));
      // During the live Drop: everything claimable, Drop and Shelf alike, in
      // the feed's order (newest first, as the buyer dashboard's default).
      // The Shelf section isn't on the page then, so this is where Shelf items
      // show. LIVE only: a RESERVED item in the feed is the viewer's own
      // accepted claim, not something to claim.
      setLiveFeatured(uniqueById(feed.filter((i) => i.status === "LIVE" && (i.placement === "DROP" || i.placement === "SHELF"))).slice(0, FEATURED_MAX).map(toHomeItem));
      setShelf(feed.filter((i) => i.placement === "SHELF").slice(0, 12).map(toHomeItem));
      setLiveItems(dropItems.filter((i) => i.status === "LIVE").map(toHomeItem));
      setFeedPhase(feedResult.value.phase ?? null);
      setDropStats({
        items:   dropItems.length,
        saves:   dropItems.reduce((sum, i) => sum + (i._count?.watchlist ?? 0), 0),
        sellers: new Set(dropItems.map((i) => i.seller?.id).filter(Boolean)).size,
      });
      setState("ready");
    });
    return () => { cancelled = true; };
  }, [loadCount]);

  const claimsVersion = useClaimsVersion();
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    apiRequest<{ items?: Array<{ id: string }> }>("/api/watchlist")
      .then((data) => { if (!cancelled) setSavedIds(new Set((data.items ?? []).map((i) => i.id))); })
      .catch(() => { /* hearts stay empty; saving still works */ });
    // A claim leaves the item LIVE for everyone, so the feed can't say which
    // ones are this buyer's. If this fails the backend still refuses a repeat.
    apiRequest<{ claims?: Array<{ id: string; itemId: string; status: string; conversationId?: string | null }> }>("/api/claims/mine", { dedupe: true })
      .then((data) => {
        if (cancelled) return;
        setClaimedIds(new Set((data.claims ?? []).filter((c) => c.status === "PROPOSED").map((c) => c.itemId)));
        setClaimThreads(new Map([...claimThreadsByItem(data.claims)].map(([itemId, t]) => [itemId, t.conversationId])));
      })
      .catch(() => { /* cards just offer the claim */ });
    return () => { cancelled = true; };
    // Again whenever a claim changes (lib/claimSync): an offer withdrawn or
    // declined elsewhere stops marking its card here.
  }, [user, claimsVersion]);

  // BUG-076 — real watchlist with optimistic UI; signed-out visitors go to
  // sign in instead.
  const toggleSaved = useCallback(async (id: string) => {
    if (!user) { router.push("/join?mode=signin"); return; }
    const flip = (set: Set<string>) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    };
    const wasSaved = savedIds.has(id);
    setSavedIds(flip);
    try {
      await apiRequest(`/api/watchlist/${encodeURIComponent(id)}`, { method: wasSaved ? "DELETE" : "POST" });
    } catch {
      setSavedIds(flip);
    }
  }, [user, router, savedIds]);

  return {
    state, featured, liveFeatured, shelf, liveItems, feedPhase, reload, dropStats, neighbourCount, toggleSaved,
    savedIds:   user ? savedIds : NO_SAVED_ITEMS,
    claimedIds: user ? claimedIds : NO_SAVED_ITEMS,
    claimThreads: user ? claimThreads : NO_CLAIM_THREADS,
    userId:     user?.id ?? null,
  };
}
