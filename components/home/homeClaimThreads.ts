"use client";

// itemId → conversationId of the signed-in buyer's claim in play on it
// (lib/claimThreads.ts), for the homepage cards: such a card shows the
// envelope to that thread instead of the heart. Provided by HomeContent from
// useHomeData; empty when signed out or outside it, so cards keep the heart.
// No unread dot here: the homepage has no inbox loaded, and a request per
// page just for the dot isn't worth it (the dashboard's cards have it).

import { createContext, useContext } from "react";

export const HomeClaimThreads = createContext<ReadonlyMap<string, string>>(new Map());

export function useHomeClaimThread(itemId: string): string | null {
  return useContext(HomeClaimThreads).get(itemId) ?? null;
}
