// node --test tests/claimThreads.test.mjs (npm test) — which items swap Save
// and Ask for Messages (lib/claimThreads.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { claimThreadsByItem, buyerThreadHref } from "../lib/claimThreads.ts";

const c = (id, itemId, status, conversationId = "conv-" + id) => ({ id, itemId, status, conversationId });

test("a claim in play with a thread: pending, accepted, waitlisted, picked up", () => {
  const m = claimThreadsByItem([c("1", "a", "PROPOSED"), c("2", "b", "ACCEPTED"), c("3", "c", "WAITLISTED"), c("4", "d", "PICKED_UP")]);
  assert.deepEqual([...m.keys()], ["a", "b", "c", "d"]);
  assert.deepEqual(m.get("a"), { conversationId: "conv-1", claimId: "1", status: "PROPOSED" });
});

test("ended claims give Save and Ask back", () => {
  const m = claimThreadsByItem([c("1", "a", "DECLINED"), c("2", "b", "CANCELLED"), c("3", "c", "EXPIRED")]);
  assert.equal(m.size, 0);
});

test("no thread (an old waitlisted claim): Save and Ask stay", () => {
  assert.equal(claimThreadsByItem([c("1", "a", "WAITLISTED", null)]).size, 0);
});

test("the newest claim on an item decides (the list is newest first)", () => {
  // Withdrawn after an earlier accepted one fell through: ended.
  assert.equal(claimThreadsByItem([c("2", "a", "CANCELLED"), c("1", "a", "PROPOSED")]).size, 0);
  // A new offer after a declined one: in play, on the new thread.
  assert.equal(claimThreadsByItem([c("2", "a", "PROPOSED", "new"), c("1", "a", "DECLINED", "old")]).get("a").conversationId, "new");
});

test("item id from the claim or its item; bad rows are skipped", () => {
  const m = claimThreadsByItem([{ id: "1", status: "PROPOSED", conversationId: "x", item: { id: "a" } }, null, {}, { id: "2", status: "PROPOSED", conversationId: "y" }]);
  assert.deepEqual([...m.keys()], ["a"]);
  assert.equal(claimThreadsByItem(undefined).size, 0);
});

test("the thread link", () => {
  assert.equal(buyerThreadHref("c 1"), "/buyer?mode=buyer&tab=messages&conversation=c%201");
});
