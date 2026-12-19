// node --test tests/closedListings.test.mjs (npm test) — which of the
// seller's listings are closed, and their order (lib/closedListings.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { closedReason, closedAt, sortClosed } from "../lib/closedListings.ts";

test("taken down and removed listings are closed, with their reason", () => {
  assert.equal(closedReason({ status: "ARCHIVED" }), "Taken down");
  assert.equal(closedReason({ status: "REMOVED" }), "Removed");
});

test("open listings and sales are not closed", () => {
  for (const status of ["DRAFT", "LIVE", "RESERVED", "CLAIMED", "SOLD"]) {
    assert.equal(closedReason({ status }), null, status);
  }
  assert.equal(closedReason({ status: "SOLD", soldElsewhereAt: "2026-12-01T00:00:00Z" }), null);
  assert.equal(closedReason(null), null);
  assert.equal(closedReason({}), null);
});

test("closed listings are newest first: removedAt, else updatedAt, else createdAt", () => {
  const items = [
    { id: "old", createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" },
    { id: "newest", createdAt: "2026-09-01T00:00:00Z", updatedAt: "2026-12-10T00:00:00Z" },
    { id: "removed", createdAt: "2026-12-12T00:00:00Z", updatedAt: "2026-12-12T00:00:00Z", removedAt: "2026-11-15T00:00:00Z" },
    { id: "created-only", createdAt: "2026-11-20T00:00:00Z" },
  ];
  assert.deepEqual(sortClosed(items).map((i) => i.id), ["newest", "created-only", "removed", "old"]);
  assert.equal(items[0].id, "old", "the input is not reordered");
  assert.equal(closedAt({}), 0);
});

test("the All count leaves closed listings out", () => {
  const mine = [{ status: "LIVE" }, { status: "ARCHIVED" }, { status: "DRAFT" }, { status: "ARCHIVED" }];
  assert.equal(mine.filter((i) => !closedReason(i)).length, 2);
  assert.equal(mine.filter((i) => closedReason(i)).length, 2);
});
