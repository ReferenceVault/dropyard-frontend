// node --test tests/overviewDropDates.test.mjs (npm test) — the seller
// Overview's Drop date lines (components/seller-overview/format.ts): short
// weekday, and a time + zone that can never split across lines.

import { test } from "node:test";
import assert from "node:assert/strict";
import { NBSP, atDropTime, dropDateTimeShort, dropDayShort, dropDay } from "../components/seller-overview/format.ts";

const SAT_OPEN = "2026-12-19T13:00:00.000Z"; // Saturday 19 Dec 2026, 8:00 AM Toronto
const SAT_7PM = "2026-12-20T00:00:00.000Z"; // Saturday 19 Dec 2026, 7:00 PM Toronto
const SUN_7PM = "2026-12-21T00:00:00.000Z"; // Sunday 20 Dec 2026, 7:00 PM Toronto
const show = (s) => s.replaceAll(NBSP, "·");

test("the Drop card's date line uses the short weekday and wraps only before 'at'", () => {
  assert.equal(show(dropDateTimeShort(SAT_OPEN, "ET")), "Sat,·Dec·19 at·8:00·AM·ET");
  assert.equal(show(dropDateTimeShort(SAT_OPEN)), "Sat,·Dec·19 at·8:00·AM");
  // Exactly one ordinary space: the only place the line may break.
  assert.equal(dropDateTimeShort(SAT_OPEN, "ET").split(" ").length, 2);
});

test("a time and its zone are one unbreakable piece", () => {
  assert.equal(show(atDropTime(SUN_7PM, "ET")), "at·7:00·PM·ET");
  assert.ok(![...atDropTime(SUN_7PM, "ET")].some((ch) => /\s/.test(ch) && ch !== NBSP));
});

test("short and full weekdays, in Toronto time", () => {
  assert.equal(dropDayShort(SUN_7PM), "Sun");
  assert.equal(dropDay(SUN_7PM), "Sunday");
  assert.equal(dropDayShort(SAT_7PM), "Sat");
});
