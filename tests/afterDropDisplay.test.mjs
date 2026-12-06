// node --test tests/afterDropDisplay.test.mjs (npm test) — the seller "after
// the Drop" display window (lib/dropCycle.ts afterDropDisplay): from the
// close, Sunday 7:00 PM Toronto, until Monday 6:00 PM Toronto. The same cases
// as the backend's tests/dropCycle.test.ts, so both sides keep one rule: to
// the second, on ordinary and daylight-saving weekends, in any viewer zone
// (process.env.TZ changes Node's local zone at run time).

import { test } from "node:test";
import assert from "node:assert/strict";
import { afterDropDisplay, afterDropDisplayUntil, lastDropClose, AFTER_DISPLAY_END_HOUR } from "../lib/dropCycle.ts";

const S = 1000;
// [a moment that week, close Sun 19:00, until Mon 18:00, what]
const weeks = [
  ["2026-12-03T12:00:00Z", "2026-12-07T00:00:00.000Z", "2026-12-07T23:00:00.000Z", "winter (EST)"],
  ["2026-07-08T12:00:00Z", "2026-07-12T23:00:00.000Z", "2026-07-13T22:00:00.000Z", "summer (EDT)"],
  ["2026-03-05T12:00:00Z", "2026-03-08T23:00:00.000Z", "2026-03-09T22:00:00.000Z", "DST began that Sunday"],
  ["2026-10-29T12:00:00Z", "2026-11-02T00:00:00.000Z", "2026-11-02T23:00:00.000Z", "DST ended that Sunday"],
];

test("after display: Sunday 7:00 PM until Monday 6:00 PM Toronto, DST weekends and any viewer zone", () => {
  assert.equal(AFTER_DISPLAY_END_HOUR, 18);
  const originalTz = process.env.TZ;
  try {
    for (const tz of [originalTz, "UTC", "America/Toronto", "America/Vancouver", "Asia/Kolkata", "Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
      if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
      for (const [, close, until, what] of weeks) {
        const label = `${what}, TZ=${tz ?? "(default)"}`;
        const c = Date.parse(close), u = Date.parse(until);
        assert.equal(afterDropDisplayUntil(new Date(close)).toISOString(), until, `${label}: until`);
        assert.equal(afterDropDisplay(new Date(c - S)), null, `${label}: Sun 6:59:59 PM`);
        assert.deepEqual(afterDropDisplay(new Date(c)), { closedStart: new Date(close), until: new Date(until) }, `${label}: Sun 7:00 PM`);
        assert.equal(afterDropDisplay(new Date(u - S))?.until.toISOString(), until, `${label}: Mon 5:59:59 PM`);
        assert.equal(afterDropDisplay(new Date(u)), null, `${label}: Mon 6:00 PM`);
        assert.equal(lastDropClose(new Date(c - S)).toISOString(), new Date(c - 7 * 86_400_000 + (what.startsWith("DST") ? (what.includes("began") ? 3_600_000 : -3_600_000) : 0)).toISOString(), `${label}: before the close, last week's`);
        assert.equal(lastDropClose(new Date(c + 3 * 86_400_000)).toISOString(), close, `${label}: Wednesday after`);
      }
    }
  } finally {
    if (originalTz === undefined) delete process.env.TZ; else process.env.TZ = originalTz;
  }
});
