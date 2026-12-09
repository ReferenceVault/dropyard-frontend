"use client";

// One My items filter as a small price tag (client redesign, feedback point
// 3): pale cream, pointed left end with a punched hole, a round count bubble
// on the right. Selected: dark espresso, white label, orange count bubble.
// A zero count is muted; an "urgent" count (Needs your action above 0) is
// orange. It's a toggle button (aria-pressed), as the chips were, and says
// its count in words: "Needs action, 1 item". Styles: FilterTag.css.
// clearable: a filter that only shows while it's on (From last Drop, opened
// from the Overview): an × after the count, and onSelect clears it.

import { X } from "lucide-react";
import "./FilterTag.css";

export function FilterTag({ label, count, selected, urgent = false, onSelect, small = false, clearable = false }) {
  const zero = !count;
  const words = label + ", " + count + " " + (count === 1 ? "item" : "items") + (clearable ? ". Clear this filter" : "");
  return (
    // The wrapper draws the tag's edge (a drop shadow follows the clipped
    // shape, which a border can't); the button inside is what's focused and
    // measured by the scrolling row.
    <span className={"dy-ftag-wrap" + (small ? " dy-ftag-wrap--small" : "")} data-on={selected ? "true" : undefined}>
      <button
        type="button"
        aria-pressed={selected}
        aria-label={words}
        onClick={onSelect}
        className="dy-ftag"
        data-on={selected ? "true" : undefined}
        data-zero={zero ? "true" : undefined}
        data-urgent={urgent && !zero ? "true" : undefined}
      >
        <span className="dy-ftag__label">{label}</span>
        <span className="dy-ftag__count" aria-hidden="true">{count}</span>
        {clearable && <X className="dy-ftag__clear" size={15} strokeWidth={2.6} aria-hidden="true"/>}
      </button>
    </span>
  );
}
