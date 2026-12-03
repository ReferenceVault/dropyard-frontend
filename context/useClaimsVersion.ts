"use client";

// The version every claim view refetches on (see lib/claimSync.ts):
//
//   const claimsVersion = useClaimsVersion({ active: hasOpenClaims });
//   useEffect(() => { ...fetch with { dedupe: true }... }, [accessToken, claimsVersion]);
//
// Besides the user's own actions (apiRequest signals those), it moves on:
//   - claim:new / claim:updated socket events, the other person's actions
//     (the echo of the user's own action is skipped, it's already covered);
//   - the socket reconnecting, since events were missed while it was down;
//   - the tab coming back into view, at most every few seconds;
//   - every POLL_MS while `active` (the view has a claim in play) and the
//     socket is down. In production the websocket gets no answer, so this
//     poll and the focus refresh are how the other person's moves arrive.
// Any number of views can use it: the triggers are merged into one bump.

import { useEffect, useSyncExternalStore } from "react";
import { useSocket, useSocketEvent } from "@/context/SocketContext";
import {
  getClaimsVersion,
  lastClaimsRefreshAt,
  onClaimSocketEvent,
  requestClaimsRefresh,
  subscribeClaimsVersion,
} from "@/lib/claimSync";

const POLL_MS = 20_000;
// Focus and visibilitychange both fire when switching back to the tab, and
// clicking between the page and devtools fires focus too: refresh on return
// only if nothing refreshed the claims in the last few seconds.
const FOCUS_GAP_MS = 4_000;

// ── Shared, reference-counted listeners (one set however many views) ────────
let focusUsers = 0;
let detachFocus: (() => void) | null = null;
function attachFocus(): () => void {
  focusUsers += 1;
  if (focusUsers === 1 && typeof window !== "undefined") {
    const onReturn = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastClaimsRefreshAt() < FOCUS_GAP_MS) return;
      requestClaimsRefresh();
    };
    window.addEventListener("focus", onReturn);
    window.addEventListener("online", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    detachFocus = () => {
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("online", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }
  return () => {
    focusUsers -= 1;
    if (focusUsers === 0 && detachFocus) { detachFocus(); detachFocus = null; }
  };
}

let pollUsers = 0;
let pollTimer: ReturnType<typeof setInterval> | null = null;
function attachPoll(): () => void {
  pollUsers += 1;
  if (pollUsers === 1 && typeof window !== "undefined") {
    pollTimer = setInterval(() => {
      // A hidden tab waits for the focus refresh instead.
      if (document.visibilityState !== "visible") return;
      // Something else (an action, a focus) refreshed recently enough.
      if (Date.now() - lastClaimsRefreshAt() < POLL_MS / 2) return;
      requestClaimsRefresh();
    }, POLL_MS);
  }
  return () => {
    pollUsers -= 1;
    if (pollUsers === 0 && pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  };
}

// Missed events: refresh when the socket comes back, but not on the first
// connect after the page loads (the views have only just fetched). Tracked
// here, not per view, so every view sees the same transitions.
let socketState: boolean | null = null;
let everConnected = false;
function noteSocketState(connected: boolean) {
  if (socketState === connected) return;
  socketState = connected;
  if (!connected) return;
  if (everConnected) requestClaimsRefresh();
  everConnected = true;
}

export function useClaimsVersion({ active = false }: { active?: boolean } = {}): number {
  const version = useSyncExternalStore(subscribeClaimsVersion, getClaimsVersion, () => 0);

  useSocketEvent("claim:new", onClaimSocketEvent);
  useSocketEvent("claim:updated", onClaimSocketEvent);

  const { connected } = useSocket();
  useEffect(() => { noteSocketState(connected); }, [connected]);

  useEffect(() => attachFocus(), []);

  useEffect(() => {
    if (!active || connected) return;
    return attachPoll();
  }, [active, connected]);

  return version;
}
