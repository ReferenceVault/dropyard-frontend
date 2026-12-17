// node --test tests/savedCount.test.mjs (npm test) — which saved items the
// Saved badge counts (lib/savedCount.ts; the phone app has the same file).

import { test } from "node:test";
import assert from "node:assert/strict";
import { isSavedAvailable, savedAvailableCount, savedSummary, savedUnavailableReason } from "../lib/savedCount.ts";

test("live, Shelf and queued (Sneak Peek) items count", () => {
  assert.equal(isSavedAvailable({ status: "LIVE", placement: "DROP", dropPlacement: "live" }), true);
  assert.equal(isSavedAvailable({ status: "LIVE", placement: "SHELF", dropPlacement: "shelf" }), true);
  assert.equal(isSavedAvailable({ status: "LIVE", placement: "SHELF", dropPlacement: "live" }), true);
  assert.equal(isSavedAvailable({ status: "DRAFT", placement: "DROP", dropPlacement: "queued" }), true);
});

test("sold, taken down, removed, reserved and claimed items don't count", () => {
  for (const status of ["SOLD", "ARCHIVED", "REMOVED", "RESERVED", "CLAIMED"]) {
    assert.equal(isSavedAvailable({ status, placement: "SHELF", dropPlacement: "shelf" }), false, status);
  }
  assert.equal(isSavedAvailable({ status: "LIVE", placement: "SHELF", dropPlacement: "off" }), false);
  assert.equal(isSavedAvailable({ status: "LIVE", placement: "SHELF", dropPlacement: "shelf", unavailable: true }), false);
  assert.equal(isSavedAvailable({ status: "DRAFT", placement: "SHELF", dropPlacement: "draft" }), false);
  assert.equal(isSavedAvailable(null), false);
});

test("without dropPlacement (an older API), a queued item is a DRAFT in a Drop", () => {
  assert.equal(isSavedAvailable({ status: "LIVE", placement: "SHELF" }), true);
  assert.equal(isSavedAvailable({ status: "DRAFT", placement: "DROP" }), true);
  assert.equal(isSavedAvailable({ status: "DRAFT", placement: "SHELF" }), false);
});

test("the count is the available items", () => {
  const items = [
    { status: "LIVE", placement: "SHELF", dropPlacement: "shelf" },
    { status: "DRAFT", placement: "DROP", dropPlacement: "queued" },
    { status: "SOLD", placement: "SHELF", dropPlacement: "off" },
    { status: "REMOVED", placement: "DROP", dropPlacement: "off", unavailable: true },
    { status: "ARCHIVED", placement: "SHELF", dropPlacement: "off" },
  ];
  assert.equal(savedAvailableCount(items), 2);
  assert.equal(savedAvailableCount([]), 0);
  assert.equal(savedAvailableCount(undefined), 0);
});

test("the Saved page summary", () => {
  assert.equal(savedSummary(6, 6), "6 saved");
  assert.equal(savedSummary(1, 6), "1 available · 6 saved");
  assert.equal(savedSummary(0, 6), "Nothing available · 6 saved");
  assert.equal(savedSummary(1, 1), "1 saved");
});

test("why a saved item is no longer available", () => {
  assert.equal(savedUnavailableReason({ status: "LIVE", placement: "SHELF", dropPlacement: "shelf" }), null);
  assert.equal(savedUnavailableReason({ status: "DRAFT", placement: "DROP", dropPlacement: "queued" }), null);
  assert.equal(savedUnavailableReason({ status: "SOLD", dropPlacement: "off" }), "Sold");
  assert.equal(savedUnavailableReason({ status: "ARCHIVED", dropPlacement: "off" }), "Taken down");
  assert.equal(savedUnavailableReason({ status: "REMOVED", dropPlacement: "off", unavailable: true }), "Removed");
  assert.equal(savedUnavailableReason({ status: "RESERVED", dropPlacement: "shelf" }), "Reserved");
  assert.equal(savedUnavailableReason({ status: "CLAIMED", dropPlacement: "live" }), "Reserved");
  assert.equal(savedUnavailableReason({ status: "LIVE", dropPlacement: "off" }), "Unavailable");
});
