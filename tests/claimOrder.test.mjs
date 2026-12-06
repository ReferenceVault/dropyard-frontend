// node --test tests/claimOrder.test.mjs (npm test) — My items' order
// (components/inventory/claimOrder.ts): active claims first by urgency, the
// rest in their order, and the order held while the seller is mid-action.

import { test } from "node:test";
import assert from "node:assert/strict";
import { CLAIM_URGENCY as U, orderByUrgency, holdOrder } from "../components/inventory/claimOrder.ts";

const items = [
  { id: "lamp", u: null },
  { id: "kart", u: U.waitingForBuyer },
  { id: "helmet", u: U.pickupPending },
  { id: "shelf", u: null },
  { id: "pan", u: U.pickupPending },
  { id: "chair", u: U.action },
  { id: "wagon", u: U.pickupToday },
  { id: "bouncer", u: U.action },
  { id: "kitchen", u: U.action },
  { id: "toddler", u: null },
];
const ids = (xs) => xs.map((x) => x.id);

test("needs your action, pickup today, pickup pending, waiting for the buyer, then the rest", () => {
  assert.deepEqual(ids(orderByUrgency(items, (i) => i.u)), [
    "chair", "bouncer", "kitchen", // action, in their list order
    "wagon",                       // pickup today
    "helmet", "pan",               // pickup pending
    "kart",                        // waiting for the buyer
    "lamp", "shelf", "toddler",    // no claim: unchanged order
  ]);
});

test("stable: equal urgency keeps the input order; nothing to sort leaves the list as it is", () => {
  const plain = items.filter((i) => i.u === null);
  assert.deepEqual(ids(orderByUrgency(plain, (i) => i.u)), ["lamp", "shelf", "toddler"]);
  assert.deepEqual(orderByUrgency([], () => 0), []);
  // Re-sorting the sorted list changes nothing (no jumping on a refetch with no change).
  const once = orderByUrgency(items, (i) => i.u);
  assert.deepEqual(ids(orderByUrgency(once, (i) => i.u)), ids(once));
});

test("a claim change moves only that item", () => {
  const changed = items.map((i) => (i.id === "kart" ? { ...i, u: U.action } : i)); // the buyer countered back
  const order = ids(orderByUrgency(changed, (i) => i.u));
  assert.deepEqual(order.slice(0, 4), ["kart", "chair", "bouncer", "kitchen"], "kart keeps its place among the actions (list order)");
  assert.deepEqual(order.slice(4), ["wagon", "helmet", "pan", "lamp", "shelf", "toddler"]);
});

test("held while mid-action: what's shown stays put; gone items drop out, new ones go last", () => {
  const shown = ["chair", "bouncer", "wagon", "lamp"];
  // The seller accepted the chair offer (now a pickup) and a new claim came in on the lamp.
  const desired = ["lamp", "bouncer", "wagon", "chair"];
  assert.deepEqual(holdOrder(shown, desired), ["chair", "bouncer", "wagon", "lamp"]);
  // The bouncer was declined and left this filter; the kitchen set is new.
  assert.deepEqual(holdOrder(shown, ["kitchen", "chair", "wagon", "lamp"]), ["chair", "wagon", "lamp", "kitchen"]);
  assert.deepEqual(holdOrder([], ["a", "b"]), ["a", "b"]);
});
