// node --test tests/ogImage.test.mjs (npm test): the item share image's rules
// (lib/ogImage.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ogCard, ogVersion, ogOpensText, ogPrice, ogTitle } from "../lib/ogImage.ts";

const item = (extra = {}) => ({ id: "i1", title: "Oak chair", price: 25, photos: ["https://x/1.jpg"], status: "LIVE", dropPlacement: "shelf", ...extra });

test("which card: photo, Sneak Peek, gone, no photo", () => {
  assert.equal(ogCard(item()), "photo");
  assert.equal(ogCard(item({ price: 0 })), "photo");
  assert.equal(ogCard(item({ status: "DRAFT", dropPlacement: "queued" })), "queued");
  assert.equal(ogCard(item({ status: "SOLD" })), "gone");
  assert.equal(ogCard(item({ status: "ARCHIVED" })), "gone");
  assert.equal(ogCard(item({ photos: [] })), "nophoto");
  assert.equal(ogCard(item({ photos: null })), "nophoto");
});

test("the version changes with the photo, title, price and status, and only then", () => {
  const v = ogVersion(item());
  assert.equal(ogVersion(item()), v);
  for (const change of [{ photos: ["https://x/2.jpg"] }, { title: "Oak chair!" }, { price: 20 }, { status: "SOLD" }, { dropPlacement: "live" }]) {
    assert.notEqual(ogVersion(item(change)), v, JSON.stringify(change));
  }
  assert.match(v, /^[0-9a-z]+$/);
});

test("Sneak Peek opening in Toronto time, time and zone kept together", () => {
  assert.equal(ogOpensText("2026-12-19T13:00:00.000Z"), "Opens Sat 8:00 AM ET");
  assert.equal(ogOpensText(null), null);
  assert.equal(ogOpensText("nope"), null);
});

test("price and title", () => {
  assert.equal(ogPrice(0), "Free");
  assert.equal(ogPrice(80), "$80");
  assert.equal(ogTitle("Short"), "Short");
  const long = ogTitle("Insignia Compact 2-Door Mini Fridge with Freezer in Stainless Look and Extra Shelves");
  assert.ok(long.length <= 64 && long.endsWith("…"), long);
  assert.ok(!/\s…$/.test(long));
});
