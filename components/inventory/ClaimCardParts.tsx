"use client";

// The seller's claim cards in My items (Claimed · action pending / pickup
// pending), the client's redesign: a cream header strip with the status and a
// step tracker, then the item, a paper price tag and the actions. These are
// the presentational parts; OfferCard and PickupCard in
// DropYard_SellerDashboard.jsx decide what goes in them. Styles: .dy-cc-* and
// .dy-tag-* in ClaimCard.css (container queries, so the card follows its own
// width whether the sidebar is open or not).

import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Check } from "lucide-react";
import "./ClaimCard.css";

export type ClaimStepState = "done" | "current" | "todo";
/** short: the label without the leading name ("Offered $300"), used when the
 *  full labels don't fit beside the status. */
export interface ClaimStep { label: string; short?: string; state: ClaimStepState }

// How the header fits (client feedback, Dec 2026): one row, status then the
// steps; the same row with the short labels; the same again without the last
// future step ("Pickup" / "Picked up": still in the tooltip and read out);
// only then two rows (status over every step, full labels if they fit the
// row, else short). Narrow cards
// (< 560px, CSS) show the compact "Step 2 of 3" line under the status.
type HeadFit = "full" | "short" | "trim" | "wrap" | "wrap-short";
const COMPACT_BELOW = 560;

/**
 * The card: a one-row header strip (status, steps) over the body. detail is
 * the plain-language sentence ("$100 under your asking price, sent 4 min
 * ago"): it's the status label's tooltip and read out after it; the card's
 * grey line under the title carries the time.
 */
export function ClaimCardFrame({ ariaLabel, status, detail, steps, children }: {
  ariaLabel: string;
  status: string;
  detail?: string | null;
  steps: ClaimStep[];
  children: ReactNode;
}) {
  const headRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const fullRef = useRef<HTMLOListElement>(null);
  const shortRef = useRef<HTMLOListElement>(null);
  const trimRef = useRef<HTMLOListElement>(null);
  const [fit, setFit] = useState<HeadFit>("full");
  const stepsKey = steps.map((s) => s.label + "|" + (s.short ?? "")).join("/");

  // Measures the status and both versions of the steps (hidden copies, at
  // their natural width) against the header, on every resize.
  useLayoutEffect(() => {
    const head = headRef.current;
    if (!head) return;
    const measure = () => {
      const st = statusRef.current, full = fullRef.current, short = shortRef.current, trim = trimRef.current;
      if (!st || !full || !short || !trim) return;
      const cs = getComputedStyle(head);
      const room = head.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (head.parentElement && head.parentElement.clientWidth < COMPACT_BELOW) { setFit("wrap"); return; }
      const gap = parseFloat(cs.columnGap) || 0;
      // The list is pulled left by one connector (clipped by the track).
      const pull = -parseFloat(getComputedStyle(full).marginLeft) || 0;
      const fullW = full.scrollWidth - pull, shortW = short.scrollWidth - pull, trimW = trim.scrollWidth - pull;
      const statusW = st.scrollWidth;
      const slack = 2; // sub-pixel rounding
      setFit(statusW + gap + fullW + slack <= room ? "full"
        : statusW + gap + shortW + slack <= room ? "short"
        : trimW < shortW && statusW + gap + trimW + slack <= room ? "trim"
        : fullW + slack <= room ? "wrap" : "wrap-short");
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(head);
    // Web fonts change the widths once they load.
    document.fonts?.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
  }, [status, stepsKey]);

  const useShort = fit === "short" || fit === "trim" || fit === "wrap-short";
  return (
    <article className="dy-cc" aria-label={ariaLabel}>
      <div ref={headRef} className={"dy-cc-head" + (fit === "wrap" || fit === "wrap-short" ? " dy-cc-head--wrap" : "")}>
        <p ref={statusRef} className="dy-cc-status" title={detail || undefined}>
          <span className="dy-cc-dot" aria-hidden="true"/>
          <span className="dy-cc-badge">{status}</span>
          {detail && <span className="dy-cc-sr">{". " + detail + "."}</span>}
        </p>
        <ClaimSteps steps={steps} short={useShort} trim={fit === "trim"}/>
        <div className="dy-cc-measure" aria-hidden="true">
          <StepList ref={fullRef} steps={steps} short={false}/>
          <StepList ref={shortRef} steps={steps} short/>
          <StepList ref={trimRef} steps={steps} short trim/>
        </div>
      </div>
      {children}
    </article>
  );
}

/** trim: the last step, when it's still to come, isn't shown (in the
 *  labelled list it stays for screen readers). */
function StepList({ ref, steps, short, trim = false, labelled = false }: { ref?: Ref<HTMLOListElement>; steps: ClaimStep[]; short: boolean; trim?: boolean; labelled?: boolean }) {
  return (
    <ol ref={ref} className="dy-cc-steps" aria-label={labelled ? "Progress" : undefined}>
      {steps.map((s, i) => {
        const hidden = trim && i === steps.length - 1 && s.state === "todo";
        if (hidden && !labelled) return null;
        return (
        <li key={i} className={hidden ? "dy-cc-sr" : "dy-cc-step dy-cc-step--" + s.state} aria-current={labelled && s.state === "current" ? "step" : undefined}>
          <span className={"dy-cc-join" + (s.state === "todo" ? " dy-cc-join--todo" : "")} aria-hidden="true"/>
          <span className="dy-cc-mark" aria-hidden="true">
            {s.state === "done" && <Check size={11} strokeWidth={3.2}/>}
          </span>
          {labelled && <span className="dy-cc-sr">{s.state === "done" ? "Done: " : s.state === "current" ? "Current: " : "Next: "}</span>}
          {short && s.short && s.short !== s.label
            ? <><span className="dy-cc-steplabel" aria-hidden={labelled ? "true" : undefined}>{s.short}</span>{labelled && <span className="dy-cc-sr">{s.label}</span>}</>
            : <span className="dy-cc-steplabel">{s.label}</span>}
        </li>
        );
      })}
    </ol>
  );
}

/**
 * The step tracker. Screen readers get "Step 3 of 4, current: …" first, then
 * the list with each step marked done, current or next (always the full
 * labels). short: the labels without names, when the full ones don't fit;
 * trim: without the last future step too. The full sequence is the tooltip. Narrow cards hide the list visually (it's
 * still read) and show "Step 3 of 4: …" instead.
 */
export function ClaimSteps({ steps, short = false, trim = false }: { steps: ClaimStep[]; short?: boolean; trim?: boolean }) {
  const idx = Math.max(0, steps.findIndex((s) => s.state === "current"));
  const current = steps[idx];
  if (!current) return null;
  const shortened = trim || (short && steps.some((s) => s.short && s.short !== s.label));
  return (
    <div className="dy-cc-track" title={shortened ? steps.map((s) => s.label).join(" — ") : undefined}>
      <p className="dy-cc-sr">{"Step " + (idx + 1) + " of " + steps.length + ", current: " + current.label + "."}</p>
      <StepList steps={steps} short={short} trim={trim} labelled/>
      <p className="dy-cc-compact" aria-hidden="true">
        <span className="dy-cc-bars">
          {steps.map((s, i) => <span key={i} className={"dy-cc-bar dy-cc-bar--" + s.state}/>)}
        </span>
        <span>{"Step " + (idx + 1) + " of " + steps.length + ": "}<strong>{current.label}</strong></span>
      </p>
    </div>
  );
}

/**
 * The paper price tag on a string, in the Discover sign's handwriting
 * (Caveat). Every amount is text; the hidden labels say what each one is.
 */
export function PriceTag({ amount, amountLabel, strike = null, note = null, sold = false, free = false }: {
  amount: string;
  amountLabel: string;
  strike?: string | null;
  note?: string | null;
  sold?: boolean;
  /** A $0 amount ("Free"): in the brand red, as everywhere a price shows. */
  free?: boolean;
}) {
  return (
    <div className={"dy-tag" + (sold ? " dy-tag--sold" : "")}>
      <svg className="dy-tag-string" viewBox="0 0 60 30" aria-hidden="true" focusable="false">
        <path d="M2 12 C 14 4, 22 26, 36 18 S 52 14, 59 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
      </svg>
      <div className="dy-tag-paper">
        <span className="dy-tag-hole" aria-hidden="true"/>
        {(strike || note) && (
          <span className="dy-tag-top">
            {strike && <s className="dy-tag-strike"><span className="dy-cc-sr">Listed at </span>{strike}</s>}
            {note && <span className="dy-tag-note">{note}</span>}
          </span>
        )}
        {sold && <span className="dy-tag-sold" aria-hidden="true">Sold</span>}
        <span className={"dy-tag-amount" + (free ? " dy-tag-amount--free" : "")}><span className="dy-cc-sr">{amountLabel + " "}</span>{amount}</span>
      </div>
    </div>
  );
}
