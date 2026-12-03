// node --test tests/sellerDropSignCopy.test.mjs (npm test) — the wording on
// the seller's My items sign (components/inventory/sellerDropSignCopy.ts):
// each Drop state, each count variant, singular and plural, and the
// after-the-Drop window's edges.

import { test } from "node:test";
import assert from "node:assert/strict";
import { signCopy, signState, AFTER_WINDOW_HOURS } from "../components/inventory/sellerDropSignCopy.ts";

const T = { openDay: "Saturday", openTime: "8:00 AM", closeDay: "Sunday", closeTime: "7:00 PM" };
const counts = (o = {}) => ({ shelf: 0, queued: 0, live: 0, draft: 0, pickups: 0, ...o });
const say = (state, o, opts) => { const c = signCopy(state, counts(o), T, opts); return [c.line, c.sub]; };

test("state: live and closing come from the phase", () => {
  assert.equal(signState("live", 5), "live");
  assert.equal(signState("closing", 5), "closing");
});

test("state: after the Drop from the close until Tuesday 00:00 (29 hours), then before", () => {
  assert.equal(signState("between", 0), "after");
  assert.equal(signState("between", AFTER_WINDOW_HOURS - 0.01), "after");
  assert.equal(signState("between", AFTER_WINDOW_HOURS), "before");
  assert.equal(signState("between", 100), "before");
  assert.equal(signState("between", -1), "before");
});

test("before: Shelf and queued items", () => {
  assert.deepEqual(say("before", { shelf: 3, queued: 2 }), [
    "Your 3 Shelf items and 2 queued items will all be in Saturday’s Drop.",
    "Shelf items are selling now. Queued items go live at 8:00 AM on Saturday.",
  ]);
  assert.deepEqual(say("before", { shelf: 1, queued: 1 }), [
    "Your 1 Shelf item and 1 queued item will all be in Saturday’s Drop.",
    "Shelf items are selling now. Queued items go live at 8:00 AM on Saturday.",
  ]);
  assert.deepEqual(say("before", { shelf: 3, queued: 1 }, { preview: true }), [
    "Your 3 Shelf items and 1 queued item will all be in Saturday’s Drop.",
    "Shelf items are selling now. Buyers can preview your queued item and claim it from 8:00 AM on Saturday.",
  ]);
});

test("before: Shelf only (the client's example)", () => {
  assert.deepEqual(say("before", { shelf: 3 }), [
    "Your 3 Shelf items roll into Saturday’s Drop automatically.",
    "Nothing queued yet. Anything you list before Saturday 8:00 AM joins them.",
  ]);
  assert.deepEqual(say("before", { shelf: 1 }), [
    "Your Shelf item rolls into Saturday’s Drop automatically.",
    "Nothing queued yet. Anything you list before Saturday 8:00 AM joins it.",
  ]);
});

test("before: queued only, with and without the preview days", () => {
  assert.deepEqual(say("before", { queued: 2 }), [
    "Your 2 queued items open in Saturday’s Drop.",
    "Buyers can preview them from Thursday and claim them from 8:00 AM on Saturday.",
  ]);
  assert.deepEqual(say("before", { queued: 1 }, { preview: true }), [
    "Your 1 queued item opens in Saturday’s Drop.",
    "Buyers can preview it now and claim it from 8:00 AM on Saturday.",
  ]);
});

test("before: nothing listed, with and without drafts", () => {
  assert.deepEqual(say("before", {}), [
    "Nothing in Saturday’s Drop yet.",
    "Anything you list before Saturday 8:00 AM will be in it.",
  ]);
  assert.deepEqual(say("before", { draft: 1 }), [
    "Nothing in Saturday’s Drop yet.",
    "You have 1 draft. Queue it, or list something new, before Saturday 8:00 AM.",
  ]);
  assert.deepEqual(say("before", { draft: 2, pickups: 3 }), [
    "Nothing in Saturday’s Drop yet.",
    "You have 2 drafts. Queue them, or list something new, before Saturday 8:00 AM.",
  ]);
});

test("live: items in the Drop, and none", () => {
  assert.deepEqual(say("live", { live: 5 }), [
    "Your 5 items are live in the Drop.",
    "Buyers can claim them now. Anything unsold at Sunday 7:00 PM ends up on your Shelf, still for sale.",
  ]);
  assert.deepEqual(say("live", { live: 1 }), [
    "Your 1 item is live in the Drop.",
    "Buyers can claim it now. Anything unsold at Sunday 7:00 PM ends up on your Shelf, still for sale.",
  ]);
  assert.deepEqual(say("live", {}), [
    "None of your items are in this Drop.",
    "Anything you list before Sunday 7:00 PM goes live in it right away.",
  ]);
  const c = signCopy("live", counts({ live: 5 }), T);
  assert.equal(c.hand, "Drop closes in");
  assert.equal(c.tools, false);
});

test("closing: last call with the price tools, only when something is unsold", () => {
  const c = signCopy("closing", counts({ live: 3 }), T);
  assert.equal(c.line, "Last call: 3 items still unsold.");
  assert.equal(c.sub, "Lower a price or make something free to sell it now. Anything unsold at 7:00 PM ends up on your Shelf, still for sale.");
  assert.equal(c.tools, true);
  assert.equal(signCopy("closing", counts({ live: 1 }), T).line, "Last call: 1 item still unsold.");
  const none = signCopy("closing", counts(), T);
  assert.equal(none.tools, false);
  assert.equal(none.line, "None of your items are in this Drop.");
});

test("after: Shelf, queued and pickups", () => {
  assert.deepEqual(say("after", { shelf: 4, queued: 2, pickups: 1 }), [
    "The Drop has closed. Your 4 Shelf items are still for sale.",
    "Your 2 queued items open in next Saturday’s Drop. 1 pickup still to hand over.",
  ]);
  assert.deepEqual(say("after", { shelf: 1 }), [
    "The Drop has closed. Your 1 Shelf item is still for sale.",
    "Queue items now for next Saturday’s Drop.",
  ]);
  assert.deepEqual(say("after", { queued: 1, pickups: 2 }), [
    "The Drop has closed.",
    "Your 1 queued item opens in next Saturday’s Drop. 2 pickups still to hand over.",
  ]);
  const c = signCopy("after", counts(), T);
  assert.equal(c.hand, "Next Drop opens in");
});

test("every line ends with a full stop and has no doubled spaces", () => {
  for (const state of ["before", "live", "closing", "after"]) {
    for (const o of [{}, { shelf: 1 }, { shelf: 2, queued: 3 }, { queued: 1 }, { live: 2 }, { draft: 1 }, { pickups: 2 }]) {
      for (const preview of [false, true]) {
        const c = signCopy(state, counts(o), T, { preview });
        for (const text of [c.line, c.sub]) {
          assert.match(text, /\.$/, state + " " + JSON.stringify(o) + ": " + text);
          assert.doesNotMatch(text, / {2}/);
        }
      }
    }
  }
});
