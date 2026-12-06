// node --test tests/impact.test.mjs (npm test) — the CO₂ estimate (lib/impact.ts)
// shared by the seller History and the seller Overview's AFTER snapshot.

import { test } from "node:test";
import assert from "node:assert/strict";
import { co2KgEstimate, CO2_KG_PER_ITEM } from "../lib/impact.ts";

test("2.5 kg of CO₂ per item sold, rounded; none for none", () => {
  assert.equal(CO2_KG_PER_ITEM, 2.5);
  assert.equal(co2KgEstimate(0), 0);
  assert.equal(co2KgEstimate(1), 3, "2.5 rounds to 3");
  assert.equal(co2KgEstimate(3), 8, "7.5 rounds to 8");
  assert.equal(co2KgEstimate(4), 10);
  assert.equal(co2KgEstimate(-2), 0, "never negative");
});
