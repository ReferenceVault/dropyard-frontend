// Blocking members, for both dashboards (the backend's routes/blocks.ts and
// lib/blocks.ts). The same words and steps as the phone app
// (dropyard-mobile src/components/SafetySheets.tsx).
//
// After a block or unblock every view refreshes without a reload: the shared
// claim sync moves (lib/claimSync.ts: the feeds, Sneak Peek, Saved, claims,
// My items and Overview follow its version), and onBlocksChanged listeners
// (the conversation list in NotificationsContext) refetch. Other tabs follow
// through the claim sync's BroadcastChannel and the server's blocks:changed
// socket event.

import { apiRequest } from "@/lib/api";
import { FORMER_MEMBER, isDeletedMember } from "@/lib/memberName";
import { notifyClaimsChanged } from "@/lib/claimSync";

/** What blocking does, in the confirmation. */
export const BLOCK_EXPLAINER =
  "You won’t see each other’s listings, profiles or conversations, and neither of you can message, claim, offer on, ask about or save the other’s listings. Any open claim between you ends. They aren’t told. You can unblock them in Settings › Blocked members.";
/** The server's 409 when an accepted pickup between you is still to come. */
export const PICKUP_WARNING = "You have a pickup with this member. Blocking cancels it.";
export const REPORT_THANKS = "Thanks, our team will review it.";

export interface BlockedMember {
  userId: string;
  name: string;
  avatar: { type?: string; url?: string | null; presetId?: string | null } | null;
  blockedAt: string;
}

const listeners = new Set<() => void>();

/** Run `fn` whenever my blocked list changes (here, in another tab, or on another device). */
export function onBlocksChanged(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** My blocked list changed: refresh everything that depends on it. */
export function notifyBlocksChanged(): void {
  notifyClaimsChanged();
  for (const fn of listeners) {
    try { fn(); } catch { /* one view's refresh never stops another's */ }
  }
}

export class PickupPendingError extends Error {
  constructor() { super(PICKUP_WARNING); this.name = "PickupPendingError"; }
}

/** Block. Throws PickupPendingError when the server asks first (send again with confirm). */
export async function blockMember(userId: string, opts: { confirm?: boolean; token?: string | null } = {}): Promise<void> {
  try {
    await apiRequest(`/api/blocks/${encodeURIComponent(userId)}`, {
      method: "POST",
      token: opts.token ?? undefined,
      body: JSON.stringify(opts.confirm ? { confirm: true } : {}),
    });
  } catch (err) {
    if (err instanceof Error && err.message === PICKUP_WARNING) throw new PickupPendingError();
    throw err;
  }
  notifyBlocksChanged();
}

export async function unblockMember(userId: string, token?: string | null): Promise<void> {
  await apiRequest(`/api/blocks/${encodeURIComponent(userId)}`, { method: "DELETE", token: token ?? undefined });
  notifyBlocksChanged();
}

export async function listBlockedMembers(token?: string | null): Promise<BlockedMember[]> {
  const data = await apiRequest<{ blocks?: BlockedMember[] }>("/api/blocks", { token: token ?? undefined });
  return Array.isArray(data?.blocks) ? data.blocks : [];
}

/** "Grace A.": how members appear to each other. */
export function publicName(name: string | null | undefined): string {
  if (isDeletedMember(name)) return FORMER_MEMBER;
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "this member";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${Array.from(parts[parts.length - 1])[0]?.toUpperCase() ?? ""}.`;
}
