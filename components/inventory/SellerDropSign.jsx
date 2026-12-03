"use client";

// The cardboard sign at the top of the seller's My items (client redesign,
// feedback point 3): the same sign as the buyer's Discover hero (KraftSign),
// built from the same parts (components/kraft/KraftParts.jsx, .dy-kraft-* in
// app/globals.css), laid out for the seller:
//   handwritten title + countdown stickers | the seller's own line | "+ List an item" tag
// Four faces: before the Drop (counts to the opening), live, the last three
// hours (counts to the close, with the price tools), and after the Drop (the
// close until the end of the Monday after, counting to the next opening).
// Wording: sellerDropSignCopy.ts. Layout: SellerDropSign.css.

import { Plus } from "lucide-react";
import { KraftStickers, KraftTag, kraftSpoken } from "@/components/kraft/KraftParts";
import { signCopy } from "@/components/inventory/sellerDropSignCopy";
import "./SellerDropSign.css";

/**
 * state: "before" | "live" | "closing" | "after" (signState()).
 * totalSec: seconds to the moment the stickers count to; null until known.
 * counts: { shelf, queued, live, draft, pickups }.
 * times: { openDay, openTime, closeDay, closeTime } (Toronto).
 * tools: the closing-time price controls, shown when the copy asks for them.
 */
export function SellerDropSign({ state, totalSec, counts, times, preview = false, onListItem, tools = null }) {
  const copy = signCopy(state, counts, times, { preview });
  const closing = state === "closing";
  return (
    <section className={"dy-kraft-sign dy-sds" + (closing ? " dy-sds--closing" : "")} aria-label="The Drop and your items">
      <div className="dy-kraft-board dy-sds__board">
        <div className="dy-sds__clock">
          <div className="dy-kraft-title">
            <span className="dy-kraft-hand dy-sds__hand" aria-hidden="true">{copy.hand}</span>
            <span className="dy-kraft-sr">{kraftSpoken(totalSec, copy.lead, copy.lead.replace(/ in$/, " soon"))}</span>
          </div>
          {/* The last three hours tick in seconds. */}
          <KraftStickers totalSec={totalSec} secondsBelow={closing ? 3 * 3600 : undefined}/>
        </div>
        <div className="dy-kraft-when dy-sds__text">
          <p className="dy-sds__line">{copy.line}</p>
          <p className="dy-sds__sub">{copy.sub}</p>
        </div>
        <span className="dy-kraft-spacer dy-sds__spacer" aria-hidden="true"/>
        <KraftTag onClick={onListItem} className="dy-sds__tag">
          <Plus size={16} strokeWidth={2.6} aria-hidden="true"/> List an item
        </KraftTag>
        {copy.tools && tools ? <div className="dy-sds__tools">{tools}</div> : null}
      </div>
    </section>
  );
}
