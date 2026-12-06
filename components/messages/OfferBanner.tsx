"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Check, CheckCircle, Clock, Hourglass, CalendarClock, RefreshCw, RotateCcw, Tag } from "lucide-react";
import { claimPill, tidyPickupTime, savedPickupAt, savedPickupText, savedSlotClock } from "./claimStatus";
import { MC, MF } from "./theme";
import { offerAmountProblem, wholeAmountText } from "@/lib/amountInput";
import "./OfferBanner.css";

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
// MC.green 4.9:1, MC.greenDeep on white 7.4:1, MC.claret on white 5.0:1.
// Passed to OfferBanner.css as custom properties, so the tokens stay here.
const PILL_AMBER = { bg: "#FFE4C4", color: "#8A4B00" };
const PILL_GREEN = { bg: MC.greenMist, color: MC.greenDeep };
const TOKENS = {
  "--ob-peach": MC.amberMist, "--ob-edge": MC.amber + "40", "--ob-paper": MC.paper, "--ob-ink": MC.ink, "--ob-mink": MC.mink,
  "--ob-green": MC.green, "--ob-green-deep": MC.greenDeep, "--ob-claret": MC.claret, "--ob-fawn": MC.fawn, "--ob-orange": MC.orange,
  "--ob-head": MF.head, "--ob-body": MF.body,
} as CSSProperties;

type BtnKind = "primary" | "outline" | "danger" | "quiet";
const btnClass = (kind: BtnKind) => "dy-ob-btn dy-ob-btn--" + kind;

/**
 * The offer / claim card at the top of a thread (client redesign, feedback
 * point 2): a price-tag tile, the title, the amount (with the asking price
 * struck through, or "of your $60 listing" for the seller), when it expires or
 * must be answered by, a status pill, and the actions. Every action goes
 * through the claims API in the dashboard's handlers, so the system notice in
 * the thread and the live update to the other person keep working.
 *
 * Compact (client feedback): one row when the thread is wide enough, the
 * details on the left (each line one line, cut with an ellipsis, the full text
 * in a tooltip) and the buttons on the right; the decline / withdraw question
 * and the counter form take the buttons' place there. A narrow thread (phones)
 * puts the buttons under the details, in one row. Layout by the banner's own
 * width (OfferBanner.css, container queries).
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

  // What follows the amount: the buyer sees the asking price struck through
  // (read out as "asking price $580"); the seller sees "of your $580 listing".
  const amountNote = claim.amount !== claim.listed
    ? (role === "buyer"
      ? <span className="dy-ob-of"><s aria-hidden="true">{money(claim.listed)}</s><span style={srOnly}>Asking price {money(claim.listed)}</span><span aria-hidden="true"> asking</span></span>
      : <span className="dy-ob-of">of your {money(claim.listed)} listing</span>)
    : proposed
      ? <span className="dy-ob-of">{role === "seller" ? "your full asking price" : "the full asking price"}</span>
      : null;
  const amountText = money(claim.amount) + (claim.amount !== claim.listed
    ? (role === "buyer" ? ` (${money(claim.listed)} asking)` : ` of your ${money(claim.listed)} listing`)
    : proposed ? (role === "seller" ? " your full asking price" : " the full asking price") : "");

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

  // ── Actions (on the right; under the details when the thread is narrow) ────
  let actions: ReactNode = null;
  if (proposed && mode === "counter") {
    // Empty or $0: Send counter is disabled and the hint says why (the
    // submit-time checks below still cover the rest).
    const problem = offerAmountProblem(amount);
    const hintId = errorId + "-hint";
    const describedBy = [error ? errorId : null, problem && !error ? hintId : null].filter(Boolean).join(" ") || undefined;
    actions = (
      <form onSubmit={submitCounter} noValidate className="dy-ob-counter">
        <label htmlFor={inputId} className="dy-ob-counter-label">{sellerCounter ? "Your new counter" : "Your counter"}</label>
        <span className="dy-ob-input" data-error={error ? "" : undefined}>
          <span aria-hidden="true">$</span>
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
          />
        </span>
        <span className="dy-ob-btns">
          <button type="submit" disabled={busy || !!problem} aria-describedby={problem && !error ? hintId : undefined} className={btnClass("primary")}>{sellerCounter ? "Change counter" : "Send counter"}</button>
          <button type="button" disabled={busy} onClick={() => { setMode("idle"); setError(null); }} className={btnClass("quiet")}>Cancel</button>
        </span>
        {error && <p id={errorId} role="alert" className="dy-ob-msg dy-ob-msg--error">{error}</p>}
        {/* Polite live region, always present so it's announced when the
            text appears; empty and out of the layout otherwise. */}
        <p id={hintId} role="status" aria-live="polite" className={problem && !error ? "dy-ob-msg" : undefined} style={problem && !error ? undefined : srOnly}>
          {problem && !error ? problem : ""}
        </p>
      </form>
    );
  } else if ((proposed || waitlisted) && (mode === "confirm-decline" || mode === "confirm-withdraw")) {
    // The question in place of the buttons: what's asked, in bold, then what
    // happens (two lines at most; the whole sentence is read out and in the tooltip).
    const withdrawing = mode === "confirm-withdraw";
    const [ask, consequence] = withdrawing
      ? (waitlisted ? ["Leave the waitlist?", `${otherName} will see that you left.`]
        : sellerCounter ? [`Withdraw your $${claim.amount} counter?`, `This closes the negotiation with ${otherName}: their offer is declined and they’re told. The item stays listed.`]
        : [`Withdraw your $${claim.amount} ${kindWord}?`, `${otherName} will see that you withdrew it.`])
      : (waitlisted ? [`Remove ${otherName} from the waitlist?`, `Their $${claim.amount} offer ends.`] : [`Decline this $${claim.amount} offer?`, "This ends the negotiation."]);
    actions = (
      <div role="group" aria-label={withdrawing ? (waitlisted ? "Confirm leaving the waitlist" : sellerCounter ? "Confirm withdrawing your counter" : `Confirm withdrawing your ${kindWord}`) : (waitlisted ? "Confirm removing this buyer from the waitlist" : "Confirm declining this offer")} className="dy-ob-confirm">
        <p className="dy-ob-ask" title={ask + " " + consequence}>
          <strong>{ask}</strong> <span>{consequence}</span>
        </p>
        <span className="dy-ob-btns">
          <button ref={firstActionRef} type="button" disabled={busy} onClick={() => (withdrawing ? (sellerCounter ? (onWithdrawCounter ?? onDecline)() : onWithdraw?.()) : onDecline())} className={btnClass("danger")}>
            {withdrawing ? (waitlisted ? "Leave waitlist" : sellerCounter ? "Withdraw counter" : `Withdraw ${kindWord}`) : (waitlisted ? "Remove" : "Decline offer")}
          </button>
          <button type="button" disabled={busy} onClick={() => setMode("idle")} className={btnClass("quiet")}>
            {withdrawing ? (waitlisted ? "Stay on it" : sellerCounter ? "Keep counter" : `Keep ${kindWord}`) : (waitlisted ? "Keep them" : "Keep talking")}
          </button>
        </span>
      </div>
    );
  } else if (waitlisted) {
    if (role === "buyer" && onWithdraw) {
      actions = <span className="dy-ob-btns"><button type="button" disabled={busy} onClick={() => setMode("confirm-withdraw")} className={btnClass("danger")}>Leave waitlist</button></span>;
    } else if (role === "seller") {
      actions = <span className="dy-ob-btns"><button type="button" disabled={busy} onClick={() => setMode("confirm-decline")} className={btnClass("danger")}>Remove from waitlist</button></span>;
    }
  } else if (proposed && claim.myTurn) {
    actions = (
      <span className="dy-ob-btns">
        <button type="button" disabled={busy} onClick={onAccept} className={btnClass("primary")}>
          <CheckCircle size={16} aria-hidden="true" /> {fullPrice && role === "seller" ? "Accept claim" : "Accept Offer"}
        </button>
        {canCounter && (
          <button type="button" disabled={busy} onClick={() => { setMode("counter"); setAmount(""); }} className={btnClass("outline")}>
            <RefreshCw size={15} aria-hidden="true" /> Counter Offer
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => setMode("confirm-decline")} className={btnClass("danger")}>Decline</button>
      </span>
    );
  } else if (proposed) {
    actions = (
      <span className="dy-ob-btns">
        {role === "buyer" && onWithdraw && (
          <button type="button" disabled={busy} onClick={() => setMode("confirm-withdraw")} className={btnClass("danger")}>
            <RotateCcw size={15} aria-hidden="true" /> Withdraw {kindWord}
          </button>
        )}
        {role === "seller" && (
          <>
            <button type="button" disabled={busy} onClick={() => setMode("confirm-withdraw")} className={btnClass("danger")}>
              <RotateCcw size={15} aria-hidden="true" /> Withdraw counter
            </button>
            {/* The counter form, starting from the current counter (as My items). */}
            <button type="button" disabled={busy} onClick={() => { setMode("counter"); setAmount(String(claim.amount)); }} className={btnClass("outline")}>
              <RefreshCw size={15} aria-hidden="true" /> Change counter
            </button>
          </>
        )}
      </span>
    );
  } else if (accepted && role === "buyer") {
    actions = receipt ? null : (
      <span className="dy-ob-btns">
        <button type="button" disabled={busy} onClick={onConfirmReceipt} className={btnClass("primary")}>
          <CheckCircle size={16} aria-hidden="true" /> Confirm pickup
        </button>
      </span>
    );
  } else if (accepted) {
    actions = (
      <span className="dy-ob-btns">
        <button type="button" disabled={busy} onClick={onMarkPickedUp} className={btnClass("primary")}>
          <Check size={16} strokeWidth={3} aria-hidden="true" /> Mark picked up
        </button>
      </span>
    );
  }

  const TileIcon = accepted ? CheckCircle : Tag;
  return (
    <section
      data-offer-banner=""
      aria-labelledby={titleId}
      aria-busy={busy || undefined}
      className={"dy-ob" + (compact ? " dy-ob--compact" : "") + (busy ? " dy-ob--busy" : "")}
      style={TOKENS}
    >
      <div className="dy-ob-row">
        <span aria-hidden="true" className={"dy-ob-tile" + (accepted ? " dy-ob-tile--done" : "")}>
          <TileIcon size={20} strokeWidth={2} />
        </span>
        <div className="dy-ob-info">
          {/* Title and amount on one line. */}
          <div className="dy-ob-line1" title={title + " · " + amountText}>
            <h3 id={titleId} className="dy-ob-title">{title}</h3>
            <p className="dy-ob-amount"><span className="dy-ob-money">{money(claim.amount)}</span>{amountNote}</p>
          </div>
          {timeLine && (
            <p className="dy-ob-line" title={timeLine.text}>
              <timeLine.icon size={13} aria-hidden="true" /> <span className="dy-ob-ell">{timeLine.text}</span>
            </p>
          )}
          {pill && (
            <p className="dy-ob-pillrow">
              <span className="dy-ob-pill" title={pill.text} style={{ background: pill.tone.bg, color: pill.tone.color }}>
                <pill.icon size={13} aria-hidden="true" /> <span className="dy-ob-ell">{pill.text}</span>
              </span>
            </p>
          )}
          {note && <p className="dy-ob-line dy-ob-note" title={note}><span className="dy-ob-ell">{note}</span></p>}
        </div>
        {actions && <div className="dy-ob-actions">{actions}</div>}
      </div>
    </section>
  );
}
