// node --test tests/pickupTime.test.mjs (npm test) — telling a saved pickup
// time from the buyer's suggestion (components/messages/pickupTime.ts).
// A saved time is stored as pickupAt and as "Tue Dec 1, 6:00 PM" (Toronto) in
// pickupSlot; a buyer's suggestion always has " · " ("Saturday · 9 am - 12 pm").

import { test } from "node:test";
import assert from "node:assert/strict";
import { savedPickupAt, savedPickupText, savedSlotClock, sameTorontoDay } from "../components/messages/pickupTime.ts";

test("a saved time reads as the backend writes it (Toronto)", () => {
  const at = new Date("2026-12-01T23:00:00Z"); // Tue 1 Dec, 6:00 PM EST
  assert.deepEqual(savedPickupText(at), { day: "Tue Dec 1", clock: "6:00 PM", text: "Tue Dec 1, 6:00 PM" });
  assert.equal(savedPickupText(new Date("2026-12-05T15:30:00Z")).text, "Sat Dec 5, 10:30 AM");
});

test("savedPickupAt: only real dates", () => {
  assert.equal(savedPickupAt(null), null);
  assert.equal(savedPickupAt(undefined), null);
  assert.equal(savedPickupAt("not a date"), null);
  assert.equal(savedPickupAt("2026-12-01T23:00:00Z").toISOString(), "2026-12-01T23:00:00.000Z");
});

test("savedSlotClock: a saved time's text, never a suggestion", () => {
  assert.equal(savedSlotClock("Tue Dec 1, 6:00 PM"), "6:00 PM");
  assert.equal(savedSlotClock("Sat Nov 28, 10:00 AM"), "10:00 AM");
  for (const s of ["Saturday · 9 am - 12 pm", "Friday, Nov 13 · 12 - 4 pm", "today after 5", "Sat 2pm", "", null, undefined]) {
    assert.equal(savedSlotClock(s), null, String(s));
  }
});

test("sameTorontoDay uses Toronto's calendar, not UTC", () => {
  // 11 PM Toronto on Tue 1 Dec is already Wed 2 Dec in UTC.
  assert.equal(sameTorontoDay(new Date("2026-12-02T04:00:00Z"), new Date("2026-12-01T17:00:00Z")), true);
  assert.equal(sameTorontoDay(new Date("2026-12-02T05:30:00Z"), new Date("2026-12-01T17:00:00Z")), false);
});
