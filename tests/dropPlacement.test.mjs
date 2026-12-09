// node --test tests/dropPlacement.test.mjs (npm test) — where an item sits for
// the buyer right now, and so its badge (lib/dropPlacement.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { placementAt, opensLabel } from "../lib/dropPlacement.ts";

// Saturday 12 Dec 2026, 8:00 AM ET → Sunday 13 Dec 2026, 7:00 PM ET.
const OPENS = "2026-12-12T13:00:00.000Z";
const CLOSES = "2026-12-14T00:00:00.000Z";
const at = (iso) => Date.parse(iso);
const WED = at("2026-12-09T17:00:00.000Z");
const SAT_0759 = at("2026-12-12T12:59:59.000Z");
const SAT_0800 = at(OPENS);
const MON = at("2026-12-14T15:00:00.000Z");

const queued = { dropPlacement: "queued", dropOpensAt: OPENS, dropClosesAt: CLOSES, layer: "drop", status: "preview" };

test("a queued item is a Sneak Peek until its Drop opens, to the second", () => {
  assert.equal(placementAt(queued, WED, false), "queued");
  assert.equal(placementAt(queued, SAT_0759, false), "queued");
  assert.equal(placementAt(queued, SAT_0800, true), "live");
});

test("not 'live' from its pool alone: placement DROP while queued is still queued", () => {
  // The bug: the item page read layer === "drop" and showed LIVE DROP.
  assert.equal(placementAt({ ...queued, status: "live" }, WED, false), "queued");
});

test("a Drop item goes to the Shelf when its Drop closes", () => {
  const live = { ...queued, dropPlacement: "live", status: "live" };
  assert.equal(placementAt(live, SAT_0800, true), "live");
  assert.equal(placementAt(live, MON, false), "shelf");
});

test("a Shelf item is in the live pool only while a Drop is open", () => {
  const shelf = { dropPlacement: "shelf", dropOpensAt: null, dropClosesAt: null, layer: "shelf", status: "live" };
  assert.equal(placementAt(shelf, WED, false), "shelf");
  assert.equal(placementAt(shelf, SAT_0800, true), "live");
  assert.equal(placementAt({ ...shelf, dropPlacement: "live" }, MON, false), "shelf");
});

test("sold and private items stay off", () => {
  assert.equal(placementAt({ dropPlacement: "off" }, SAT_0800, true), "off");
  assert.equal(placementAt({ dropPlacement: "draft" }, SAT_0800, true), "draft");
});

test("no clock: the API's placement as sent", () => {
  assert.equal(placementAt(queued, null, true), "queued");
});

test("without the API's fields: status and pool", () => {
  assert.equal(placementAt({ layer: "drop", status: "preview" }, WED, false), "queued");
  assert.equal(placementAt({ layer: "shelf", status: "live" }, WED, false), "shelf");
  assert.equal(placementAt({ layer: "shelf", status: "live" }, SAT_0800, true), "live");
  assert.equal(placementAt({ layer: "drop", status: "live" }, SAT_0800, true), "live");
});

test("the opening in Toronto time", () => {
  assert.equal(opensLabel(OPENS, WED), "Opens Saturday 8:00 AM ET");
  assert.equal(opensLabel(OPENS, at("2026-12-01T12:00:00.000Z")), "Opens Saturday, Dec 12 8:00 AM ET");
  assert.equal(opensLabel(null, WED), null);
});
