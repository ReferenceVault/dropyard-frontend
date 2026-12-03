"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Check, CheckCircle, Clock, Hourglass, CalendarClock, RefreshCw, RotateCcw, Tag } from "lucide-react";
import { claimPill, tidyPickupTime, savedPickupAt, savedPickupText, savedSlotClock } from "./claimStatus";
import { MC, MF } from "./theme";
import { offerAmountProblem, wholeAmountText } from "@/lib/amountInput";

export interface OfferBannerClaim {
  id: string;
  status: string;
  amount: number;
  /** The listing price. */
  listed: number;
  expiresAt?: string | null;
  /** Whether the viewer is the one who has to answer the current amount. */
  myTurn: boolean;
  buyerConfirmedReceiptAt?: string | null;
  pickupSlot?: string | null;
  /** The saved pickup time (ISO), when either person has saved one. */
  pickupAt?: string | null;
}

// The pickup line: a saved time ("Pickup Tue Dec 1, 6:00 PM", "Pickup was …"
// once past), else the buyer's suggestion labelled as theirs ("Buyer
// suggested: …" to the seller, "You suggested: …" to the buyer), else nothing.
// Saving a time rewrites pickupSlot to its text, so that text is read as a
// saved time too when pickupAt isn't to hand.
function pickupLine(claim: OfferBannerClaim, role: "buyer" | "seller", now: Date): string | null {
  const at = savedPickupAt(claim.pickupAt);
  if (at) return `${at.getTime() < now.getTime() ? "Pickup was" : "Pickup"} ${savedPickupText(at).text}`;
  if (!claim.pickupSlot) return null;
  if (savedSlotClock(claim.pickupSlot)) return `Pickup ${claim.pickupSlot.trim()}`;
  return `${role === "buyer" ? "You suggested" : "Buyer suggested"}: ${tidyPickupTime(claim.pickupSlot)}`;
}

// "Sat, Nov 29 at 7:20 AM ET": the Drop's clock (Toronto), whatever the viewer's zone.
const WHEN = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
function whenET(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const get = (type: Intl.DateTimeFormatPartTypes) => WHEN.formatToParts(d).find((p) => p.type === type)?.value ?? "";
  return `${get("weekday")}, ${get("month")} ${get("day")} at ${get("hour")}:${get("minute")} ${get("dayPeriod").toUpperCase()} ET`;
}

export interface OfferBannerProps {
  role: "buyer" | "seller";
  claim: OfferBannerClaim;
  /** The other person, "First L.". */
  otherName: string;
  busy?: boolean;
  onAccept: () => void;
  /** Resolve true when the counter went through, so the form can close. */
  onCounter: (amount: number) => Promise<boolean> | boolean;
  onDecline: () => void;
  /** Buyer only: take back their own offer while waiting. */
  onWithdraw?: () => void;
  /** Seller only: take back their own counter while the buyer decides (the
   *  decline endpoint, as My items' Withdraw counter). Falls back to onDecline. */
  onWithdrawCounter?: () => void;
  onConfirmReceipt?: () => void;
  onMarkPickedUp?: () => void;
  compact?: boolean;
  /** The page's clock (?simulate= in development): what makes the pickup "today". */
  now?: Date;
}

const MAX_AMOUNT = 100000; // PATCH /api/claims/:id/amount's own limit
const srOnly: CSSProperties = { position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0 };

// Colours (all from the Messages tokens, WCAG AA): ink on the peach card
// 12.7:1, the grey lines (MC.mink) 4.7:1; the amber pill #8A4B00 on #FFE4C4
// 5.6:1; the green pill MC.greenDeep on MC.greenMist 6.2:1; buttons: white on
// MC.green 4.9:1, MC.greenDeep on white 7.4:1, MC.claret on white 5.0:1. Every
// button is at least 44px tall.
const PEACH = MC.amberMist;
const PILL_AMBER = { bg: "#FFE4C4", color: "#8A4B00" };
const PILL_GREEN = { bg: MC.greenMist, color: MC.greenDeep };

const btn = (kind: "primary" | "outline" | "danger" | "quiet", busy: boolean, full = false): CSSProperties => ({
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 44, padding: "10px 18px",
  borderRadius: 999, fontFamily: MF.head, fontSize: 14, fontWeight: 800, whiteSpace: "nowrap",
  cursor: busy ? "not-allowed" : "pointer", opacity: busy ? 0.6 : 1, width: full ? "100%" : undefined,
  ...(kind === "primary" ? { border: "none", background: MC.green, color: "#fff", boxShadow: "0 2px 0 " + MC.greenDeep }
    : kind === "danger" ? { border: "1.5px solid " + MC.claret + "55", background: MC.paper, color: MC.claret }
    : kind === "quiet" ? { border: "1.5px solid " + MC.fawn, background: MC.paper, color: MC.mink }
    : { border: "1.5px solid " + MC.green + "66", background: MC.paper, color: MC.greenDeep }),
});

/**
 * The offer / claim card at the top of a thread (client redesign, feedback
 * point 2): a price-tag tile, the title, the amount (with the asking price
 * struck through, or "of your $60 listing" for the seller), when it expires or
 * must be answered by, a status pill, and the actions. Every action goes
 * through the claims API in the dashboard's handlers, so the system notice in
 * the thread and the live update to the other person keep working.
 *
 *   Offer or claim, viewer's turn:  Accept · Counter (not on a full-price claim
 *                                   to the seller) · Decline
 *   Offer or claim, waiting:        "… pending · Waiting for X to respond"
 *                                   + Withdraw (buyer) / Withdraw counter and
 *                                   Change counter (seller, as on My items)
 *   Waitlisted:                     Leave waitlist (buyer) / Remove from waitlist (seller)
 *   Accepted:                       Confirm pickup (buyer) / Mark picked up (seller)
 * Decline, Withdraw and the waitlist actions ask first.
 */
export function OfferBanner(props: OfferBannerProps) {
  // Keyed so a different claim (another thread, or a fresh counter from the
  // other side) starts clean instead of keeping a half-typed counter open.
  const { claim } = props;
  return <OfferBannerBody key={claim.id + "|" + claim.amount + "|" + claim.status} {...props} />;
}

function OfferBannerBody({
  role, claim, otherName, busy = false, onAccept, onCounter, onDecline, onWithdraw, onWithdrawCounter, onConfirmReceipt, onMarkPickedUp, compact = false, now = new Date(),
}: OfferBannerProps) {
  const [mode, setMode] = useState<"idle" | "counter" | "confirm-decline" | "confirm-withdraw">("idle");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const errorId = useId();
  const titleId = useId();
  const firstActionRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode === "counter") inputRef.current?.focus();
    else if (mode !== "idle") firstActionRef.current?.focus();
  }, [mode]);

  const proposed = claim.status === "PROPOSED" || claim.status === "PENDING";
  const waitlisted = claim.status === "WAITLISTED";
  const accepted = claim.status === "ACCEPTED";
  if (!proposed && !waitlisted && !accepted) return null;
  const receipt = !!claim.buyerConfirmedReceiptAt;
  const fullPrice = claim.amount >= claim.listed;
  const kindWord = fullPrice ? "claim" : "offer";
  // A full-price claim to the seller: there's nothing to counter.
  const canCounter = !(role === "seller" && fullPrice);
  // The seller's own counter, waiting for the buyer: Withdraw counter and
  // Change counter, as on My items' offer card.
  const sellerCounter = proposed && role === "seller" && !claim.myTurn;

  async function submitCounter(e: FormEvent) {
    e.preventDefault();
    const raw = amount.trim();
    const n = Number(raw);
    if (!raw || !Number.isFinite(n) || n <= 0) { setError("Enter an amount of at least $1."); return; }
    if (!Number.isInteger(n)) { setError("Use whole dollars."); return; }
    if (n > MAX_AMOUNT) { setError("That's more than this offer can be."); return; }
    if (n === claim.amount) { setError(sellerCounter ? "That's your current counter." : `That's the current offer. To agree to $${claim.amount}, accept it.`); return; }
    setError(null);
    const ok = await onCounter(n);
    if (ok) { setMode("idle"); setAmount(""); }
  }

  // ── What the card says, per state ──────────────────────────────────────────
  const money = (n: number) => `$${n}`;
  const pickupToday = accepted && !receipt && claimPill(claim, now)?.key === "pickup-today";
  const title = waitlisted
    ? (role === "buyer" ? "On the waitlist" : `${otherName} is on the waitlist`)
    : proposed
      ? (claim.myTurn
        ? (role === "seller" ? (fullPrice ? "New claim" : "New offer") : `Counter from ${otherName}`)
        : (role === "seller" ? "Your counter" : (fullPrice ? "Your claim" : "Your offer")))
      : receipt ? "Picked up" : pickupToday ? "Pickup today" : "Pickup pending";

  // The amount line: the buyer sees the asking price struck through (read out
  // as "asking price $580"); the seller sees "of your $580 listing".
  const amountLine = (
    <p style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 8, rowGap: 2, marginTop: 2 }}>
      <span style={{ fontFamily: MF.head, fontSize: compact ? 24 : 28, fontWeight: 900, color: MC.ink, letterSpacing: "-0.02em", lineHeight: 1.1 }}>{money(claim.amount)}</span>
      {claim.amount !== claim.listed && (role === "buyer" ? (
        <span style={{ fontFamily: MF.body, fontSize: 14, fontWeight: 600, color: MC.mink }}>
          <s aria-hidden="true">{money(claim.listed)}</s><span style={srOnly}>Asking price {money(claim.listed)}</span>
          <span aria-hidden="true"> asking</span>
        </span>
      ) : (
        <span style={{ fontFamily: MF.body, fontSize: 14, fontWeight: 600, color: MC.mink }}>of your {money(claim.listed)} listing</span>
      ))}
      {claim.amount === claim.listed && proposed && (
        <span style={{ fontFamily: MF.body, fontSize: 14, fontWeight: 600, color: MC.mink }}>{role === "seller" ? "your full asking price" : "the full asking price"}</span>
      )}
    </p>
  );

  // The time line: when an offer expires or must be answered, or the pickup.
  const expiry = whenET(claim.expiresAt);
  const pickup = accepted && !receipt ? pickupLine(claim, role, now) : null;
  const timeLine = proposed && expiry
    ? { icon: Hourglass, text: claim.myTurn ? `Respond by ${expiry}` : `Expires ${expiry}` }
    : pickup ? { icon: CalendarClock, text: pickup } : null;

  // The pill: who it's waiting on, or what has happened.
  const pill: { tone: typeof PILL_AMBER; icon: typeof Clock; text: string } | null = proposed && !claim.myTurn
    ? { tone: PILL_AMBER, icon: Clock, text: `${role === "seller" ? "Counter" : fullPrice ? "Claim" : "Offer"} pending · Waiting for ${otherName} to respond` }
    : waitlisted ? { tone: PILL_AMBER, icon: Clock, text: "Waitlisted" }
    : accepted && receipt ? { tone: PILL_GREEN, icon: CheckCircle, text: role === "buyer" ? "You confirmed pickup" : `${otherName} confirmed pickup` }
    : null;

  // A sentence under it, where the state needs one.
  const note = waitlisted
    ? (role === "buyer"
      ? "The seller accepted another buyer. If that sale falls through, your offer becomes active again."
      : "You accepted another buyer. If that sale falls through, this offer becomes active again and you can choose.")
    : accepted
      ? (role === "buyer"
        ? (receipt ? "Enjoy your item!" : "Coordinate pickup here, then confirm pickup once you have the item.")
        : (receipt ? "Mark the pickup complete." : "Coordinate pickup in this thread."))
      : null;

  // ── Actions ────────────────────────────────────────────────────────────────
  // Phones: full width under the details; Accept on its own row, the others
  // side by side.
  const row: CSSProperties = compact
    ? { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, width: "100%" }
    : { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 10 };
  const wide: CSSProperties = compact ? { gridColumn: "1 / -1" } : {};

  let actions: ReactNode = null;
  if (proposed && mode === "counter") {
    // Empty or $0: Send counter is disabled and the hint says why (the
    // submit-time checks below still cover the rest).
    const problem = offerAmountProblem(amount);
    const hintId = errorId + "-hint";
    const describedBy = [error ? errorId : null, problem && !error ? hintId : null].filter(Boolean).join(" ") || undefined;
    actions = (
      <form onSubmit={submitCounter} noValidate style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 8, width: compact ? "100%" : undefined }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: compact ? "1 1 100%" : undefined }}>
          <label htmlFor={inputId} style={{ fontFamily: MF.head, fontSize: 11, fontWeight: 800, color: "#8A4B00", letterSpacing: "0.04em", textTransform: "uppercase" }}>{sellerCounter ? "Your new counter" : "Your counter"}</label>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "0 12px", minHeight: 44, borderRadius: 12, border: "1.5px solid " + (error ? MC.claret : MC.fawn), background: MC.paper }}>
            <span aria-hidden="true" style={{ fontFamily: MF.head, fontSize: 16, fontWeight: 800, color: MC.ink }}>$</span>
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={amount}
              onChange={(e) => { setAmount(wholeAmountText(e.target.value)); if (error) setError(null); }}
              onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); setMode("idle"); setError(null); } }}
              placeholder={String(claim.amount)}
              disabled={busy}
              aria-invalid={!!error || undefined}
              aria-describedby={describedBy}
              style={{ width: compact ? "100%" : 96, border: "none", outline: "none", background: "transparent", fontFamily: MF.head, fontSize: 16, fontWeight: 700, color: MC.ink, padding: "8px 0" }}
            />
          </span>
          {error && <p id={errorId} role="alert" style={{ fontFamily: MF.body, fontSize: 12, fontWeight: 600, color: MC.claret, maxWidth: 280 }}>{error}</p>}
          {/* Polite live region, always present so it's announced when the
              text appears; empty and out of the layout otherwise. */}
          <p id={hintId} role="status" aria-live="polite" style={problem && !error ? { fontFamily: MF.body, fontSize: 12, fontWeight: 600, color: MC.mink, maxWidth: 280 } : srOnly}>
            {problem && !error ? problem : ""}
          </p>
        </div>
        <div style={compact ? { ...row, marginTop: 4 } : { display: "flex", gap: 8, alignSelf: "flex-end", marginBottom: error || problem ? 22 : 0 }}>
          <button type="submit" disabled={busy || !!problem} aria-describedby={problem && !error ? hintId : undefined} style={btn("primary", busy || !!problem, compact)}>{sellerCounter ? "Change counter" : "Send counter"}</button>
          <button type="button" disabled={busy} onClick={() => { setMode("idle"); setError(null); }} style={btn("quiet", busy, compact)}>Cancel</button>
        </div>
      </form>
    );
  } else if ((proposed || waitlisted) && (mode === "confirm-decline" || mode === "confirm-withdraw")) {
    const withdrawing = mode === "confirm-withdraw";
    actions = (
      <div role="group" aria-label={withdrawing ? (waitlisted ? "Confirm leaving the waitlist" : sellerCounter ? "Confirm withdrawing your counter" : `Confirm withdrawing your ${kindWord}`) : (waitlisted ? "Confirm removing this buyer from the waitlist" : "Confirm declining this offer")} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: compact ? "stretch" : "flex-end", gap: 8, width: compact ? "100%" : undefined, maxWidth: compact ? undefined : 420 }}>
        <p style={{ fontFamily: MF.body, fontSize: 13, fontWeight: 700, color: MC.ink, flexBasis: "100%" }}>
          {withdrawing
            ? (waitlisted ? `Leave the waitlist? ${otherName} will see that you left.`
              : sellerCounter ? `Withdraw your $${claim.amount} counter? This closes the negotiation with ${otherName}: their offer is declined and they\u2019re told. The item stays listed.`
              : `Withdraw your $${claim.amount} ${kindWord}? ${otherName} will see that you withdrew it.`)
            : (waitlisted ? `Remove ${otherName} from the waitlist? Their $${claim.amount} offer ends.` : `Decline this $${claim.amount} offer? This ends the negotiation.`)}
        </p>
        <div style={compact ? row : { display: "flex", gap: 8 }}>
          <button ref={firstActionRef} type="button" disabled={busy} onClick={() => (withdrawing ? (sellerCounter ? (onWithdrawCounter ?? onDecline)() : onWithdraw?.()) : onDecline())} style={btn("danger", busy, compact)}>
            {withdrawing ? (waitlisted ? "Leave waitlist" : sellerCounter ? "Withdraw counter" : `Withdraw ${kindWord}`) : (waitlisted ? "Remove" : "Decline offer")}
          </button>
          <button type="button" disabled={busy} onClick={() => setMode("idle")} style={btn("quiet", busy, compact)}>
            {withdrawing ? (waitlisted ? "Stay on it" : sellerCounter ? "Keep counter" : `Keep ${kindWord}`) : (waitlisted ? "Keep them" : "Keep talking")}
          </button>
        </div>
      </div>
    );
  } else if (waitlisted) {
    if (role === "buyer" && onWithdraw) {
      actions = <div style={row}><button type="button" disabled={busy} onClick={() => setMode("confirm-withdraw")} style={{ ...btn("danger", busy, compact), ...wide }}>Leave waitlist</button></div>;
    } else if (role === "seller") {
      actions = <div style={row}><button type="button" disabled={busy} onClick={() => setMode("confirm-decline")} style={{ ...btn("danger", busy, compact), ...wide }}>Remove from waitlist</button></div>;
    }
  } else if (proposed && claim.myTurn) {
    actions = (
      <div style={row}>
        <button type="button" disabled={busy} onClick={onAccept} style={{ ...btn("primary", busy, compact), ...wide }}>
          <CheckCircle size={17} aria-hidden="true" /> {fullPrice && role === "seller" ? "Accept claim" : "Accept Offer"}
        </button>
        {canCounter && (
          <button type="button" disabled={busy} onClick={() => { setMode("counter"); setAmount(""); }} style={btn("outline", busy, compact)}>
            <RefreshCw size={16} aria-hidden="true" /> Counter Offer
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => setMode("confirm-decline")} style={{ ...btn("danger", busy, compact), ...(canCounter ? {} : wide) }}>Decline</button>
      </div>
    );
  } else if (proposed) {
    actions = (
      <div style={row}>
        {role === "buyer" && onWithdraw && (
          <button type="button" disabled={busy} onClick={() => setMode("confirm-withdraw")} style={{ ...btn("danger", busy, compact), ...wide }}>
            <RotateCcw size={16} aria-hidden="true" /> Withdraw {kindWord}
          </button>
        )}
        {role === "seller" && (
          <>
            <button type="button" disabled={busy} onClick={() => setMode("confirm-withdraw")} style={btn("danger", busy, compact)}>
              <RotateCcw size={16} aria-hidden="true" /> Withdraw counter
            </button>
            {/* The counter form, starting from the current counter (as My items). */}
            <button type="button" disabled={busy} onClick={() => { setMode("counter"); setAmount(String(claim.amount)); }} style={btn("outline", busy, compact)}>
              <RefreshCw size={16} aria-hidden="true" /> Change counter
            </button>
          </>
        )}
      </div>
    );
  } else if (accepted && role === "buyer") {
    actions = receipt ? null : (
      <div style={row}>
        <button type="button" disabled={busy} onClick={onConfirmReceipt} style={{ ...btn("primary", busy, compact), ...wide }}>
          <CheckCircle size={17} aria-hidden="true" /> Confirm pickup
        </button>
      </div>
    );
  } else if (accepted) {
    actions = (
      <div style={row}>
        <button type="button" disabled={busy} onClick={onMarkPickedUp} style={{ ...btn("primary", busy, compact), ...wide }}>
          <Check size={17} strokeWidth={3} aria-hidden="true" /> Mark picked up
        </button>
      </div>
    );
  }

  const TileIcon = accepted ? CheckCircle : Tag;
  return (
    <section
      data-offer-banner=""
      aria-labelledby={titleId}
      aria-busy={busy || undefined}
      style={{ padding: compact ? "14px 14px 16px" : "16px 20px", background: PEACH, borderBottom: "1px solid " + MC.amber + "40", flexShrink: 0 }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: compact ? 14 : 16 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: compact ? 12 : 16, minWidth: 0, flex: "1 1 300px" }}>
          <span aria-hidden="true" style={{ width: compact ? 48 : 60, height: compact ? 48 : 60, borderRadius: 14, background: MC.paper, border: "1px solid " + MC.amber + "40", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <TileIcon size={compact ? 22 : 26} strokeWidth={2} style={{ color: accepted ? MC.greenDeep : MC.orange }} />
          </span>
          <div style={{ minWidth: 0 }}>
            <h3 id={titleId} style={{ fontFamily: MF.head, fontSize: 16, fontWeight: 900, color: MC.ink, letterSpacing: "-0.01em" }}>{title}</h3>
            {amountLine}
            {timeLine && (
              <p style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontFamily: MF.body, fontSize: 13, fontWeight: 600, color: MC.mink }}>
                <timeLine.icon size={14} aria-hidden="true" style={{ flexShrink: 0 }} /> <span>{timeLine.text}</span>
              </p>
            )}
            {pill && (
              <p style={{ marginTop: 8 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, maxWidth: "100%", padding: "5px 12px", borderRadius: 999, background: pill.tone.bg, color: pill.tone.color, fontFamily: MF.head, fontSize: 12.5, fontWeight: 800, lineHeight: 1.35 }}>
                  <pill.icon size={14} aria-hidden="true" style={{ flexShrink: 0 }} /> <span>{pill.text}</span>
                </span>
              </p>
            )}
            {note && <p style={{ marginTop: 6, fontFamily: MF.body, fontSize: 12.5, fontWeight: 600, color: MC.mink, lineHeight: 1.45 }}>{note}</p>}
          </div>
        </div>
        {actions}
      </div>
    </section>
  );
}
