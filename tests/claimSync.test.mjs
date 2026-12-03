// node --test tests/claimSync.test.mjs (npm test) — the shared "claims
// changed" signal every claim view refetches on (lib/claimSync.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

// The module is browser-only (it no-ops on the server): give it a window.
globalThis.window ??= globalThis;
const sync = await import("../lib/claimSync.ts");
const { isClaimAction, claimFromResponse, notifyClaimsChanged, requestClaimsRefresh, onClaimSocketEvent, getClaimsVersion, subscribeClaimsVersion } = sync;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tick = () => new Promise((r) => queueMicrotask(r));

test("which requests are claim actions", () => {
  for (const path of [
    "/api/claims/c1/accept", "/api/claims/c1/decline", "/api/claims/c1/cancel", "/api/claims/c1/amount",
    "/api/claims/c1/picked-up", "/api/claims/c1/pickup-time", "/api/claims/c1/extend",
  ]) assert.equal(isClaimAction("PATCH", path), true, path);
  assert.equal(isClaimAction("POST", "/api/claims/c1/confirm-receipt"), true);
  assert.equal(isClaimAction("POST", "/api/items/i1/claim"), true);
  assert.equal(isClaimAction("POST", "/api/items/i1/sold-elsewhere"), true);
  assert.equal(isClaimAction("DELETE", "/api/items/i1"), true);
  // Reads, and things that aren't claims.
  assert.equal(isClaimAction("GET", "/api/claims/mine"), false);
  assert.equal(isClaimAction("GET", "/api/items/mine"), false);
  assert.equal(isClaimAction("POST", "/api/items"), false);
  assert.equal(isClaimAction("POST", "/api/conversations/x/messages"), false);
  assert.equal(isClaimAction("POST", "/api/questions/item/i1"), false);
});

test("claimFromResponse reads the claim a route answered with", () => {
  assert.deepEqual(claimFromResponse({ claim: { id: "c1", status: "PROPOSED", amount: 45 } }), { id: "c1", status: "PROPOSED", amount: 45 });
  assert.equal(claimFromResponse({ message: {} }), null);
  assert.equal(claimFromResponse(null), null);
});

test("the user's own action bumps at once, and several in one tick bump once", async () => {
  let calls = 0;
  const off = subscribeClaimsVersion(() => { calls += 1; });
  const v0 = getClaimsVersion();
  notifyClaimsChanged({ id: "a1", status: "PROPOSED", amount: 45 });
  notifyClaimsChanged(null);
  await tick();
  assert.equal(getClaimsVersion(), v0 + 1);
  assert.equal(calls, 1);
  off();
});

test("background triggers within the merge window bump once", async () => {
  const v0 = getClaimsVersion();
  requestClaimsRefresh();
  requestClaimsRefresh();
  onClaimSocketEvent({ claimId: "other", status: "ACCEPTED" });
  assert.equal(getClaimsVersion(), v0, "not yet: merged");
  await wait(260);
  assert.equal(getClaimsVersion(), v0 + 1);
});

test("an own action cancels a background refresh it already covers", async () => {
  requestClaimsRefresh();
  const v0 = getClaimsVersion();
  notifyClaimsChanged(null);
  await tick();
  assert.equal(getClaimsVersion(), v0 + 1);
  await wait(260);
  assert.equal(getClaimsVersion(), v0 + 1, "no second bump");
});

test("the socket's echo of our own action is skipped; the other person's next move isn't", async () => {
  notifyClaimsChanged({ id: "c9", status: "PROPOSED", amount: 45 });
  await tick();
  const v0 = getClaimsVersion();
  // The server echoes our counter: already covered.
  onClaimSocketEvent({ claimId: "c9", status: "PROPOSED", amount: 45 });
  await wait(260);
  assert.equal(getClaimsVersion(), v0);
  // The seller counters back on the same claim: news.
  onClaimSocketEvent({ claimId: "c9", status: "PROPOSED", amount: 48 });
  await wait(260);
  assert.equal(getClaimsVersion(), v0 + 1);
  // The seller accepts it: news.
  onClaimSocketEvent({ claimId: "c9", status: "ACCEPTED" });
  await wait(260);
  assert.equal(getClaimsVersion(), v0 + 2);
});

test("one echo per action, and each event is handled once however many views listen", async () => {
  notifyClaimsChanged({ id: "d1", status: "CANCELLED" });
  await tick();
  const v0 = getClaimsVersion();
  const echo = { claimId: "d1", status: "CANCELLED" };
  // Three views hear the same event object.
  onClaimSocketEvent(echo); onClaimSocketEvent(echo); onClaimSocketEvent(echo);
  await wait(260);
  assert.equal(getClaimsVersion(), v0, "the echo, handled once, is skipped");
  // A second, separate event with the same details is not an echo.
  onClaimSocketEvent({ claimId: "d1", status: "CANCELLED" });
  await wait(260);
  assert.equal(getClaimsVersion(), v0 + 1);
});
