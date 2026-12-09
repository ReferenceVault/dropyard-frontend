"use client";

// The cardboard-sign parts shared by the buyer's Discover sign (KraftSign in
// DropYard_BuyerDashboard.jsx) and the seller's My items sign
// (components/inventory/SellerDropSign.jsx), so the two stay identical: the
// round price-sticker countdown, the sentence screen readers get instead of
// the stickers, and the dark hanging price-tag button. Styles: .dy-kraft-* in
// KraftSign.css (imported here, so every sign gets them).

import "./KraftSign.css";

/**
 * The three stickers for `totalSec` seconds left. At least an hour left:
 * DAYS / HRS / MIN. Under an hour: HRS / MIN / SEC, the seconds ticking.
 * `totalSec` null (schedule not known yet): "-" / "--" / "--".
 * `secondsBelow` moves the HRS / MIN / SEC switch (the seller's closing-time
 * sign uses 3 hours); the buyer's sign keeps the default hour.
 */
export function kraftCountdown(totalSec, secondsBelow = 3600) {
  const known = totalSec != null;
  const s = known ? Math.max(0, totalSec) : 0;
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return known && s < Math.max(3600, Math.min(secondsBelow, 86400))
    ? [{ n: pad(h), u: "HRS" }, { n: pad(m), u: "MIN" }, { n: pad(sec), u: "SEC" }]
    : [{ n: known ? String(d) : "-", u: d === 1 ? "DAY" : "DAYS" }, { n: known ? pad(h) : "--", u: "HRS" }, { n: known ? pad(m) : "--", u: "MIN" }];
}

/**
 * One sentence for screen readers, changing once a minute (it is not a live
 * region): "Drop opens in 3 days, 19 hours, 59 minutes". `lead` names the
 * moment ("Drop opens in", "Drop closes in"); `soon` is said while the time
 * isn't known.
 */
export function kraftSpoken(totalSec, lead = "Drop opens in", soon = "Drop opens soon") {
  if (totalSec == null) return soon;
  const mins = Math.floor(totalSec / 60);
  if (mins < 1) return lead + " less than a minute";
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  const part = (v, w) => v + " " + w + (v === 1 ? "" : "s");
  return lead + " " + [d > 0 && part(d, "day"), (d > 0 || h > 0) && part(h, "hour"), part(m, "minute")].filter(Boolean).join(", ");
}

/** The round price stickers (decorative: say the time with kraftSpoken). */
export function KraftStickers({ totalSec, secondsBelow }) {
  return (
    <ul className="dy-kraft-stickers" aria-hidden="true">
      {kraftCountdown(totalSec, secondsBelow).map((st) => (
        <li key={st.u} className="dy-kraft-sticker">
          <span className="dy-kraft-sticker__num">{st.n}</span>
          <span className="dy-kraft-sticker__unit">{st.u}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The dark hanging price tag (pointed left end, punched hole): the buyer's
 * "Remind me", the seller's "List an item". Any button props pass through.
 */
export function KraftTag({ children, className = "", ...props }) {
  return (
    <button type="button" {...props} className={("dy-kraft-remind " + className).trim()}>
      {children}
    </button>
  );
}
