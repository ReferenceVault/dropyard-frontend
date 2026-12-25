// node --test tests/neighbourhoodLabel.test.mjs (npm test): how a
// neighbourhood reads on screen (lib/neighbourhoodLabel.ts), and the seller
// location line built from it (lib/sellerLocation.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { neighbourhoodLabel, cleanPlaceLabel } from "../lib/neighbourhoodLabel.ts";
import { sellerLocationText } from "../lib/sellerLocation.ts";

test("the catch-all neighbourhood reads as Barrhaven", () => {
  assert.equal(neighbourhoodLabel("Barrhaven (elsewhere)"), "Barrhaven");
  assert.equal(neighbourhoodLabel("  Barrhaven (Elsewhere) "), "Barrhaven");
});

test("real neighbourhoods stay as they are", () => {
  assert.equal(neighbourhoodLabel("Stonebridge"), "Stonebridge");
  assert.equal(neighbourhoodLabel("Half Moon Bay"), "Half Moon Bay");
});

test("no neighbourhood is null", () => {
  assert.equal(neighbourhoodLabel(""), null);
  assert.equal(neighbourhoodLabel("   "), null);
  assert.equal(neighbourhoodLabel(null), null);
  assert.equal(neighbourhoodLabel(undefined), null);
});

test("the API's In-label is cleaned too", () => {
  assert.equal(cleanPlaceLabel("In Barrhaven (elsewhere)"), "In Barrhaven");
  assert.equal(cleanPlaceLabel("~1.4 km"), "~1.4 km");
  assert.equal(cleanPlaceLabel(null), null);
});

test("the seller location line never shows (elsewhere)", () => {
  assert.equal(sellerLocationText("Barrhaven (elsewhere)", "In Barrhaven (elsewhere)"), "Barrhaven");
  assert.equal(sellerLocationText("Barrhaven (elsewhere)", "~2.1 km"), "Barrhaven · ~2.1 km away");
  assert.equal(sellerLocationText(null, "In Barrhaven (elsewhere)"), "Barrhaven");
  assert.equal(sellerLocationText("Stonebridge", "In Stonebridge"), "Stonebridge");
});
