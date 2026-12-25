"use client";

// The seller Overview (client redesign): hero, the Drop card, four stat
// tiles, Needs attention, a listings card and Your Selling Snapshot, in
// three versions: BEFORE the live Drop, DURING it and AFTER it (overviewState).
// Everything comes from GET /api/items/overview (useSellerOverview); the
// dashboard passes in what the buttons do. Inline styles throughout: the
// seller dashboard resets every element's margin and padding globally.

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import {
  AlarmClock, ArrowRight, BarChart3, Bell, Box, CalendarDays, Check, CheckCircle2, ChevronRight,
  Eye, FileText, Info, Leaf, MessageSquare, MessageSquareMore, Package, PencilLine, Plus, Pointer, Share2, Tag, Truck, User, Users, Tags, ArrowDown, Camera,
} from "lucide-react";
import { pickupWhen, savedSlotClock, tidyPickupTime } from "@/components/messages/claimStatus";
import { buildAttention, overviewState, type AttentionRow, type OverviewStateInfo } from "./overviewState";
import { useSellerOverview, type ListingCard, type ListingStatus, type SellerOverviewData } from "./useSellerOverview";
import { NBSP, atDropTime, compactDuration, countdownParts, dropDateTimeShort, dropDay, dropDayShort, greetingFor, plural } from "./format";
import { SO, SO_FONT, SO_HAND } from "./theme";
import { DROP_ZONE_ABBR } from "@/lib/dropCycle";
import { co2KgEstimate } from "@/lib/impact";

export interface SellerOverviewActions {
  listItem: () => void;
  share: (() => void) | null;
  goToItems: (filter: string | null, itemId?: string | null) => void;
  openThread: (conversationId: string) => void;
  editItem: (itemId: string) => void;
  confirmPickup: (row: { claimId: string; itemId: string; title: string; photo: string | null }) => void;
  nav: (view: string) => void;
}

const HERO_PHOTO = "/images/seller-overview/hero-placeholder.jpg";
// Layout by the Overview's own width (measured, so it follows the sidebar):
//   narrow < 1120px — tighter tiles, rows and snapshot; listing titles on two lines
//   stack  <  900px — tiles 2×2, attention and listings one above the other,
//                     snapshot title above its numbers, no 3D calendar
//   wide   ≥ 1260px — room for the after-Drop card's 3D calendar beside the
//                     one-line "Next Drop" (below it, the status text keeps the room)
//   phone  <  600px — hero photo as a band under the text, Drop card stacked,
//                     attention buttons full width, listings scroll sideways,
//                     snapshot numbers one per row
const WIDE_FROM = 1260, NARROW_BELOW = 1120, STACK_BELOW = 900, PHONE_BELOW = 600;
type Size = { wide: boolean; narrow: boolean; stack: boolean; phone: boolean };
const SizeCtx = createContext<Size>({ wide: false, narrow: false, stack: false, phone: false });
const CALENDAR_ART = "/images/seller-overview/calendar-3d-placeholder.png";

// ── Small shared pieces ──────────────────────────────────────────────────

const btnBase: CSSProperties = {
  minHeight: 44, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
  padding: "0 22px", borderRadius: 999, fontFamily: SO_FONT, fontSize: 15, fontWeight: 700,
  cursor: "pointer", whiteSpace: "nowrap", transition: "background-color 150ms, color 150ms",
};
function OrangeButton({ children, onClick, small = false, full = false }: { children: ReactNode; onClick: () => void; small?: boolean; full?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="dy-so-btn dy-so-btn--filled"
      style={{ ...btnBase, ...(small ? { fontSize: 14, padding: "0 18px" } : {}), ...(full ? { width: "100%", whiteSpace: "normal" } : {}), border: "none", background: SO.orange, color: "#fff", boxShadow: "0 6px 14px -8px rgba(194,65,12,0.7)" }}>
      {children}
    </button>
  );
}
/** Outlined at rest; fills with the seller orange on hover (globals.css). */
function OutlineButton({ children, onClick, small = false, full = false, tight = false }: { children: ReactNode; onClick: () => void; small?: boolean; full?: boolean; tight?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="dy-so-btn dy-so-btn--outline dy-so-btn--fill"
      style={{ ...btnBase, ...(small ? { fontSize: 14, padding: "0 18px" } : {}), ...(full ? { width: "100%", whiteSpace: "normal" } : {}), ...(tight ? { padding: "0 8px" } : {}), border: "1.5px solid #F2B48E", background: "#fff", color: SO.orange }}>
      {children}
    </button>
  );
}
const cardStyle: CSSProperties = { background: SO.card, border: "1px solid " + SO.line, borderRadius: 20, boxShadow: SO.shadow };

/** A Needs-your-attention row's picture: the item photo, or an icon tile. 88px (80 on a phone), rounded. */
function Thumb({ photo, icon: Icon = Package }: { photo: string | null; icon?: typeof Package }) {
  const { phone } = useContext(SizeCtx);
  const size = phone ? 80 : 88;
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: 14, flexShrink: 0, overflow: "hidden", background: SO.peach, display: "inline-flex", alignItems: "center", justifyContent: "center", border: "1px solid " + SO.line }}>
      {photo
        // eslint-disable-next-line @next/next/no-img-element -- S3 photo URLs, as on the item cards
        ? <img src={photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }}/>
        : <Icon size={30} strokeWidth={1.8} style={{ color: SO.orange }}/>}
    </span>
  );
}

// ── Hero ─────────────────────────────────────────────────────────────────

function OverviewHero({ greeting, message, buttons }: { greeting: string; message: string; buttons: ReactNode }) {
  const { stack, phone } = useContext(SizeCtx);
  if (phone) {
    // Phones: the words first, full width; the photo as a band beneath.
    return (
      <section aria-labelledby="so-hero-heading" style={{ background: "#fff" }}>
        <div style={{ padding: "20px 16px 18px" }}>
          <h1 id="so-hero-heading" style={{ fontFamily: SO_FONT, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.15, color: SO.ink }}>{greeting}</h1>
          <p style={{ fontFamily: SO_FONT, fontSize: 15, fontWeight: 500, lineHeight: 1.5, color: SO.text, marginTop: 8 }}>{message}</p>
          {buttons && <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>{buttons}</div>}
        </div>
        <div aria-hidden="true" style={{ position: "relative", height: 140 }}>
          <Image src={HERO_PHOTO} alt="" fill priority sizes="100vw" style={{ objectFit: "cover", objectPosition: "62% center" }}/>
        </div>
      </section>
    );
  }
  return (
    <section aria-labelledby="so-hero-heading" style={{ position: "relative", minHeight: 184, background: "#fff", overflow: "hidden", display: "flex", alignItems: "center" }}>
      <div aria-hidden="true" style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: stack ? "50%" : "64%" }}>
        <Image src={HERO_PHOTO} alt="" fill priority sizes="(min-width: 1024px) 64vw, 100vw" style={{ objectFit: "cover", objectPosition: "center" }}/>
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, #FFFFFF 0%, rgba(255,255,255,0.88) 14%, rgba(255,255,255,0.35) 30%, rgba(255,255,255,0) 46%)" }}/>
      </div>
      <div style={{ position: "relative", padding: stack ? "24px 24px" : "26px 40px", maxWidth: stack ? "58%" : 700 }}>
        <h1 id="so-hero-heading" style={{ fontFamily: SO_FONT, fontSize: 33, fontWeight: 800, letterSpacing: "-0.025em", lineHeight: 1.12, color: SO.ink }}>{greeting}</h1>
        <p style={{ fontFamily: SO_FONT, fontSize: 16, fontWeight: 500, lineHeight: 1.5, color: SO.text, marginTop: 10, maxWidth: 600, textShadow: "0 0 12px rgba(255,255,255,0.9)" }}>{message}</p>
        {buttons && <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 18 }}>{buttons}</div>}
      </div>
    </section>
  );
}

// ── The Drop card ────────────────────────────────────────────────────────

function DropCard({ children, label, art = true }: { children: ReactNode; label: string; art?: boolean }) {
  const { stack, phone } = useContext(SizeCtx);
  return (
    <section aria-label={label} style={{ background: SO.peach, border: "1px solid " + SO.peachLine, borderRadius: 22, padding: phone ? "18px 16px" : "20px 24px", display: "flex", flexDirection: phone ? "column" : "row", flexWrap: stack && !phone ? "wrap" : "nowrap", alignItems: phone ? "stretch" : "center", gap: phone ? 14 : 22 }}>
      {!phone && (
        <span aria-hidden="true" style={{ width: 76, height: 76, borderRadius: "50%", background: SO.peachDeep, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <CalendarDays size={34} strokeWidth={1.8} style={{ color: SO.orange }}/>
        </span>
      )}
      {children}
      {!stack && art && <Image src={CALENDAR_ART} alt="" aria-hidden="true" width={86} height={82} style={{ flexShrink: 0, marginLeft: "auto", width: 86, height: "auto" }}/>}
    </section>
  );
}
/** The card's vertical divider; none on phones, where the parts stack. */
function Divider() {
  const { phone } = useContext(SizeCtx);
  return phone ? null : <span aria-hidden="true" style={vDivider}/>;
}
const eyebrow: CSSProperties = { fontFamily: SO_FONT, fontSize: 13, fontWeight: 800, letterSpacing: "0.07em", textTransform: "uppercase", color: SO.orange };
const dropTitle: CSSProperties = { fontFamily: SO_FONT, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: SO.ink, lineHeight: 1.15 };
const dropBody: CSSProperties = { fontFamily: SO_FONT, fontSize: 15, fontWeight: 500, color: SO.text, lineHeight: 1.45, marginTop: 4 };
const vDivider: CSSProperties = { width: 1, alignSelf: "stretch", background: SO.peachLine, flexShrink: 0 };

function BeforeDropCard({ data, now }: { data: SellerOverviewData; now: number }) {
  const opens = data.drops.next.liveStart;
  const c = countdownParts(Date.parse(opens), now);
  const { stack, phone } = useContext(SizeCtx);
  const box = (value: string, unit: string) => (
    <div style={{ width: phone ? undefined : 78, flex: phone ? 1 : undefined, minHeight: 74, padding: "8px 4px", borderRadius: 14, background: SO.peachDeep, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      <span style={{ fontFamily: SO_FONT, fontSize: 28, fontWeight: 800, color: SO.ink, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{value}</span>
      <span style={{ fontFamily: SO_FONT, fontSize: 11, fontWeight: 800, color: SO.text, letterSpacing: "0.08em", marginTop: 6 }}>{unit}</span>
    </div>
  );
  return (
    <DropCard label="Next live Drop">
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={eyebrow}>Next live Drop</p>
        <p style={{ ...dropTitle, marginTop: 6 }}>{dropDateTimeShort(opens, DROP_ZONE_ABBR)}</p>
        <p style={dropBody}>List your items now so buyers can preview and save them before the Drop.</p>
      </div>
      <Divider/>
      <div role="timer" aria-label={`Opens in ${plural(c.days, "day")}, ${plural(c.hours, "hour")} and ${plural(c.minutes, "minute")}`} style={{ display: "flex", gap: 10, flexShrink: 0, ...(stack && !phone ? { marginLeft: "auto" } : {}) }}>
        {box(String(c.days), "DAYS")}{box(String(c.hours), "HRS")}{box(String(c.minutes).padStart(2, "0"), "MIN")}
      </div>
    </DropCard>
  );
}

function DuringDropCard({ data, now, info }: { data: SellerOverviewData; now: number; info: OverviewStateInfo }) {
  const closes = data.drops.current.closedStart;
  const n = data.stats.inCurrentDrop;
  const remaining = compactDuration(Date.parse(closes), now);
  const { stack, phone } = useContext(SizeCtx);
  const timer = (
      <div role="timer" aria-label={`${remaining} remaining`} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 22px", borderRadius: 16, background: SO.greenTint, flexShrink: 0, width: stack && !phone ? "fit-content" : undefined }}>
        <AlarmClock aria-hidden="true" size={30} strokeWidth={2} style={{ color: SO.greenLive }}/>
        <div>
          <p style={{ fontFamily: SO_FONT, fontSize: 26, fontWeight: 800, color: SO.ink, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{remaining}</p>
          <p style={{ fontFamily: SO_FONT, fontSize: 12, fontWeight: 800, color: SO.green, letterSpacing: "0.1em", marginTop: 5 }}>{info.closing ? "CLOSING SOON" : "REMAINING"}</p>
        </div>
      </div>
  );
  return (
    <DropCard label="Live Drop">
      <div style={{ flexShrink: 0 }}>
        <p style={eyebrow}>Live Drop</p>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, marginTop: 8, padding: "6px 16px 6px 12px", borderRadius: 12, background: SO.greenTint, color: SO.green, fontFamily: SO_FONT, fontSize: 20, fontWeight: 800, letterSpacing: "0.02em" }}>
          <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: "50%", background: SO.greenLive, boxShadow: "0 0 0 3px rgba(21,128,61,0.2)" }}/>LIVE NOW
        </span>
      </div>
      <Divider/>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={dropTitle}>{`Ends${NBSP}${dropDayShort(closes)} ${atDropTime(closes, DROP_ZONE_ABBR)}`}</p>
        <p style={dropBody}>
          {n > 0
            ? `${n} of your items ${n === 1 ? "is" : "are"} in the live Drop. ${info.closing ? "Last hours: drop prices or make unsold items free." : "Buyers are claiming now."}`
            // Shelf items count above (they're in the live pool), so none
            // here means nothing listed at all; new listings go straight in.
            : "None of your items are in this Drop yet. Anything you list now goes straight into it."}
        </p>
      </div>
      {/* Tablet widths: the countdown takes its own row under the status
          (as the AFTER card's "Next Drop" does), so the date isn't squeezed. */}
      {stack && !phone ? <div style={{ flexBasis: "100%", paddingLeft: 98 }}>{timer}</div> : timer}
    </DropCard>
  );
}

// The "Next Drop" date is the schedule's (the endpoint's next Drop), in
// Toronto time with "ET". A seller who had nothing in the Drop (tookPart
// false) gets the same card with words that don't speak of "your items".
function AfterDropCard({ data, info }: { data: SellerOverviewData; info: OverviewStateInfo }) {
  const { wide, stack, phone } = useContext(SizeCtx);
  const drop = info.afterDrop === "current" ? data.drops.current : data.drops.closed;
  const next = data.drops.next.liveStart;
  // Full weekday (the line has room); "at 7:00 PM ET" never splits.
  const ended = `${dropDay(drop.closedStart)} ${atDropTime(drop.closedStart, DROP_ZONE_ABBR)}`;
  return (
    // Desktop: "Next Drop: Sat, Dec 26 at 8:00 AM ET" stays on one line (its
    // column is as wide as the line), and below the wide layout the 3D
    // calendar gives way so the status text beside it keeps its room.
    // Stacked and phone layouts may wrap it, before "at" only.
    <DropCard label="Live Drop complete" art={wide}>
      <div style={{ flexShrink: 0 }}>
        <p style={eyebrow}>Live Drop complete</p>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, marginTop: 8, padding: "6px 18px 6px 12px", borderRadius: 12, background: SO.greenTint, color: SO.green, fontFamily: SO_FONT, fontSize: 20, fontWeight: 800, letterSpacing: "0.02em" }}>
          <CheckCircle2 aria-hidden="true" size={22} strokeWidth={2.2}/>ENDED
        </span>
      </div>
      <Divider/>
      <div style={{ flex: 1, minWidth: 0 }}>
        {info.tookPart ? (
          <>
            <p style={{ ...dropTitle, fontSize: 21 }}>Your items were live until {ended}.</p>
            <p style={dropBody}>Thanks for joining the Drop! Review what sold, arrange pickups, and update any unsold items on the Shelf.</p>
          </>
        ) : (
          <>
            <p style={{ ...dropTitle, fontSize: 21 }}>This week&apos;s Drop ended {ended}.</p>
            <p style={dropBody}>You didn&apos;t have anything in this one. List an item now and it&apos;ll be ready for next week&apos;s Drop.</p>
          </>
        )}
      </div>
      {!stack && <Divider/>}
      <div style={{ display: "flex", gap: 10, flexShrink: 0, ...(stack ? { flexBasis: "100%", paddingLeft: phone ? 0 : 98 } : {}) }}>
        <CalendarDays aria-hidden="true" size={20} strokeWidth={2} style={{ color: SO.orange, flexShrink: 0, marginTop: 2 }}/>
        <div>
          <p style={{ fontFamily: SO_FONT, fontSize: 16, fontWeight: 800, color: SO.ink, lineHeight: 1.3, whiteSpace: stack ? "normal" : "nowrap" }}>{`Next${NBSP}Drop:${NBSP}${dropDateTimeShort(next, DROP_ZONE_ABBR)}`}</p>
          <p style={{ ...dropBody, fontSize: 14 }}>Prepare items for next week.</p>
        </div>
      </div>
    </DropCard>
  );
}

// ── Stat tiles ───────────────────────────────────────────────────────────

function StatTiles({ data, after }: { data: SellerOverviewData; after: boolean }) {
  const { narrow, stack, phone } = useContext(SizeCtx);
  const tiles: Array<{ value: number; label: string; icon: typeof Box; tint: string; color: string }> = [
    { value: data.stats.activeListings, label: "Active listings", icon: Box, tint: SO.greenTint, color: SO.price },
    after
      ? { value: data.stats.itemsSoldClosedDrop, label: "Items sold", icon: Tag, tint: SO.orangeTint, color: SO.orange }
      : { value: data.stats.itemsClaimed, label: "Items claimed", icon: Pointer, tint: SO.orangeTint, color: SO.orange },
    { value: data.stats.awaitingPickup, label: "Awaiting pickup", icon: Truck, tint: SO.purpleTint, color: SO.purple },
    { value: data.stats.completedSales, label: "Completed sales", icon: CheckCircle2, tint: SO.greenTint, color: SO.price },
  ];
  return (
    <ul aria-label="Your numbers" style={{ display: "grid", gridTemplateColumns: stack ? "repeat(2, minmax(0, 1fr))" : "repeat(4, minmax(0, 1fr))", gap: narrow ? 12 : 18, listStyle: "none" }}>
      {tiles.map((t) => {
        const Icon = t.icon;
        return (
          <li key={t.label} style={{ ...cardStyle, borderRadius: 18, padding: narrow ? "14px 14px" : "16px 20px", display: "flex", flexDirection: phone ? "column" : "row", alignItems: phone ? "flex-start" : "center", gap: phone ? 10 : narrow ? 12 : 18 }}>
            <span aria-hidden="true" style={{ width: narrow ? 46 : 54, height: narrow ? 46 : 54, borderRadius: 13, background: t.tint, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Icon size={26} strokeWidth={1.9} style={{ color: t.color }}/>
            </span>
            <p style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontFamily: SO_FONT, fontSize: narrow ? 26 : 30, fontWeight: 800, color: SO.ink, lineHeight: 1.05 }}>{t.value}</span>
              <span style={{ display: "block", fontFamily: SO_FONT, fontSize: narrow ? 15 : 16, fontWeight: 500, color: SO.text, marginTop: 4, whiteSpace: narrow && !phone ? "nowrap" : "normal" }}>{t.label}</span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}

// ── Needs attention ─────────────────────────────────────────────────

// One row, as in the app (OverviewParts.tsx): the photo (or an icon tile),
// the title (two lines at most), a small icon + one subline ("Sold to Issouf
// C."), a chevron to where it lives in My items, and under it a soft-green
// pill for the thing to do. `short` is the pill's words in a narrow card.
interface RowView {
  title: string;
  sub: string;
  subIcon: typeof Package;
  pill: string;
  short: string;
  /** The pill's icon: a chat bubble when it opens a conversation. */
  pillIcon: typeof Package;
  onAct: () => void;
  photo: string | null;
  icon?: typeof Package;
  open?: () => void;
}

/** The buyer's "First L." ("Former member" for a deleted account), by item id or claim id; null when not known. */
function buyerName(names: Record<string, string>, id: string): string | null {
  return (names[id] || "").trim() || null;
}
// When a pickup due today or past is: a saved time ("Pickup today, 6:00 PM",
// "Pickup was Tue Dec 1, 6:00 PM") or the buyer's suggestion, labelled as one.
function pickupDue(slot: string, now: number): string {
  const clock = savedSlotClock(slot);
  if (clock) return pickupWhen(slot, { now: new Date(now) }).kind === "today" ? "Pickup today, " + clock : "Pickup was " + slot.trim();
  return "Buyer suggested: " + tidyPickupTime(slot);
}

function rowView(r: AttentionRow, now: number, a: SellerOverviewActions, names: Record<string, string> = {}): RowView {
  const inItems = (itemId: string, filter: string | null = null) => () => a.goToItems(filter, itemId);
  const chat = (conversationId: string | null | undefined, filter: string, itemId: string) => () => (conversationId ? a.openThread(conversationId) : a.goToItems(filter, itemId));
  switch (r.kind) {
    case "closing":
      return { title: `Drop closes in ${compactDuration(Date.parse(r.closesAt), now)}`, sub: `${plural(r.count, "unsold item")} · drop prices or make ${r.count === 1 ? "it" : "them"} free`, subIcon: Tags, pill: "Lower prices", short: "Lower prices", pillIcon: Tags, onAct: () => a.goToItems("live"), photo: null, icon: Tags };
    case "claim_review": {
      // The claim's buyer; the chat has Accept / Counter / Decline on its offer banner.
      const who = buyerName(names, r.claimId);
      const sub = r.fullPrice ? (who ? `Claim from ${who}` : "New claim") : `${who ? `Offer from ${who}` : "New offer"} · $${r.amount}`;
      return { title: r.title, sub, subIcon: Tag, pill: "Review in messages", short: "Review", pillIcon: MessageSquareMore, onAct: chat(r.conversationId, "action", r.itemId), photo: r.photo, open: inItems(r.itemId, "action") };
    }
    // Pickups (feedback point 4): never "needs a pickup time". The time is
    // often agreed in Messages without being saved, so a row without one
    // just says who it's sold to and where to arrange it.
    case "confirm_pickup": {
      const who = buyerName(names, r.itemId);
      const kind = pickupWhen(r.pickupSlot, { now: new Date(now) }).kind;
      const due = kind === "today" ? "Pickup today" : kind === "past" ? "Pickup overdue" : pickupDue(r.pickupSlot, now);
      return { title: r.title, sub: who ? `${due} · ${who}` : due, subIcon: User, pill: "Confirm pickup", short: "Confirm pickup", pillIcon: CheckCircle2, onAct: () => a.confirmPickup(r), photo: r.photo, open: inItems(r.itemId, "pickups") };
    }
    case "arrange_pickup": {
      const who = buyerName(names, r.itemId);
      return { title: r.title, sub: who ? `Sold to ${who}` : "Sold", subIcon: User, pill: "Arrange pickup in messages", short: "Arrange pickup", pillIcon: MessageSquareMore, onAct: chat(r.conversationId, "pickups", r.itemId), photo: r.photo, open: inItems(r.itemId, "pickups") };
    }
    case "back_on_shelf":
      // Grouped under "Give unsold items a fresh start" (FreshStart); never a row.
      return { title: r.title, sub: "Back on the Shelf", subIcon: Package, pill: "Improve listing", short: "Improve", pillIcon: PencilLine, onAct: () => a.editItem(r.itemId), photo: r.photo, open: inItems(r.itemId, "backonshelf") };
    case "missing_details": {
      const what = r.missing.includes("photo") && r.missing.includes("description") ? "a photo and a fuller description" : r.missing.includes("photo") ? "a photo" : "a fuller description";
      return { title: r.title, sub: `Missing ${what}`, subIcon: Info, pill: "Add details", short: "Add details", pillIcon: PencilLine, onAct: () => a.editItem(r.itemId), photo: r.photo, open: inItems(r.itemId) };
    }
    case "messages_waiting":
      return { title: "Buyers waiting for a reply", sub: `${plural(r.count, "conversation")} with new messages`, subIcon: MessageSquare, pill: "Open messages", short: "Open messages", pillIcon: MessageSquareMore, onAct: () => a.nav("messages"), photo: null, icon: MessageSquare };
    case "drafts":
      return { title: "Drafts to finish", sub: `${plural(r.count, "draft")} not listed yet`, subIcon: PencilLine, pill: "Finish listing", short: "Finish", pillIcon: PencilLine, onAct: () => a.goToItems("draft"), photo: null, icon: FileText };
  }
}

function AttentionItem({ v, id, divider }: { v: RowView; id: string; divider: boolean }) {
  const SubIcon = v.subIcon, PillIcon = v.pillIcon;
  const body = (
    <>
      <Thumb photo={v.photo} icon={v.icon}/>
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
        <span id={id + "-title"} style={{ fontFamily: SO_FONT, fontSize: 17, fontWeight: 800, color: SO.ink, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>{v.title}</span>
        <span id={id + "-sub"} style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: SO_FONT, fontSize: 14, fontWeight: 500, color: SO.text, lineHeight: 1.4, minWidth: 0 }}>
          <SubIcon aria-hidden="true" size={16} strokeWidth={2} style={{ color: SO.muted, flexShrink: 0 }}/>
          <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{v.sub}</span>
        </span>
      </span>
      {v.open && <ChevronRight aria-hidden="true" size={22} strokeWidth={2.2} style={{ color: SO.ink, flexShrink: 0 }}/>}
    </>
  );
  const rowStyle: CSSProperties = { display: "flex", alignItems: "center", gap: 14, width: "100%", padding: 0, border: "none", background: "transparent", textAlign: "left", minWidth: 0 };
  return (
    <li style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "16px 0", borderTop: divider ? "1px solid " + SO.line : "none" }}>
      {v.open
        ? <button type="button" onClick={v.open} aria-label={`${v.title}, ${v.sub.replace(/\.$/, "")}. Open in My items`} className="dy-so-att-row" style={{ ...rowStyle, cursor: "pointer", borderRadius: 14 }}>{body}</button>
        : <div style={rowStyle}>{body}</div>}
      <button type="button" onClick={v.onAct} aria-label={v.pill} aria-describedby={id + "-title " + id + "-sub"} className="dy-so-pill">
        <PillIcon aria-hidden="true" size={18} strokeWidth={2.2}/>
        <span className="dy-so-pill-long">{v.pill}</span>
        <span className="dy-so-pill-short" aria-hidden="true">{v.short}</span>
        <ChevronRight aria-hidden="true" size={16} strokeWidth={2.6}/>
      </button>
    </li>
  );
}

type ShelfRow = Extract<AttentionRow, { kind: "back_on_shelf" }>;
const FRESH_SHOWN = 3;

// The three tip chips and what each says (the app's OverviewParts.tsx, same words).
const FRESH_TIPS = {
  photos: { label: "Clearer photos", Icon: Camera, tip: "Clearer photos: daylight, a plain background, and one photo of any wear. The first photo is the cover." },
  details: { label: "Better details", Icon: Tag, tip: "Better details: say the size, the brand and what\u2019s included, and be honest about any wear. Buyers trust what they can check." },
  price: { label: "Lower price", Icon: ArrowDown, tip: "Lower price: a few dollars off often does it. Anyone who saved the item may hear about the drop." },
} as const;
type FreshTip = keyof typeof FRESH_TIPS;

const softShadow = "0 1px 2px rgba(28,25,23,0.04), 0 10px 24px -12px rgba(28,25,23,0.16)";

// Unsold items back on the Shelf after the Drop (the client's design, as the
// app): a summary card (bell tile, "Needs attention · 8", the sentence,
// three tip chips that open a short tip; Lower price's has "Lower prices", My
// items' Back on the Shelf filter), then the first three items as cards (photo,
// title, chevron to the item in My items, "Update listing" to the edit page),
// then "See all 8". With urgent rows in their own card above, the title is
// "Back on The Shelf" (no second "Needs attention").
function FreshStart({ items, alone, actions }: { items: ShelfRow[]; alone: boolean; actions: SellerOverviewActions }) {
  const [tip, setTip] = useState<FreshTip | null>(null);
  const { phone } = useContext(SizeCtx);
  const n = items.length;
  const headingId = alone ? "so-attention-heading" : "so-fresh-heading";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: phone ? 10 : 12 }}>
      <section aria-labelledby={headingId} style={{ ...cardStyle, boxShadow: softShadow, padding: phone ? "18px 16px" : "22px 24px", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 12, background: SO.orangeTint, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Bell size={22} strokeWidth={2.2} style={{ color: SO.orange }}/>
          </span>
          <h2 id={headingId} style={{ flex: 1, minWidth: 0, fontFamily: SO_FONT, fontSize: phone ? 20 : 22, fontWeight: 800, letterSpacing: "-0.015em", color: SO.ink, lineHeight: 1.2 }}>
            {alone ? "Needs attention" : "Back on The Shelf"}
          </h2>
          <span style={{ minWidth: 34, height: 34, padding: "0 9px", borderRadius: 999, background: SO.orange, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: SO_FONT, fontSize: 16, fontWeight: 800, flexShrink: 0 }}>
            {n}<span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }}> {n === 1 ? "item" : "items"}</span>
          </span>
        </div>
        <p style={{ fontFamily: SO_FONT, fontSize: 14, fontWeight: 500, color: SO.text, lineHeight: 1.45 }}>
          {n === 1 ? "1 item is back on The Shelf. Clearer photos, a better description or a lower price could help it sell." : `${n} items are back on The Shelf. Clearer photos, better descriptions or lower prices could help them sell.`}
        </p>
        <div style={{ display: "flex", gap: 8 }}>
          {(Object.keys(FRESH_TIPS) as FreshTip[]).map((k) => {
            const t = FRESH_TIPS[k];
            const on = tip === k;
            return (
              <button key={k} type="button" onClick={() => setTip(on ? null : k)} aria-expanded={on} aria-controls="so-fresh-tip" className="dy-so-tipchip"
                style={{ flex: "1 1 0", minWidth: 0, minHeight: 44, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "6px 8px", borderRadius: 12, border: "1.5px solid " + (on ? SO.orange : SO.peachLine), background: SO.peach, color: SO.ink, fontFamily: SO_FONT, fontSize: phone ? 13 : 14, fontWeight: 700, lineHeight: 1.2, cursor: "pointer", textAlign: "center" }}>
                <t.Icon aria-hidden="true" size={18} strokeWidth={2.2} style={{ color: SO.orange, flexShrink: 0 }}/>
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
        <div id="so-fresh-tip" role="note" aria-live="polite" style={tip ? { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10, padding: "10px 12px", borderRadius: 12, background: SO.page, border: "1px solid " + SO.line } : { display: "none" }}>
          {tip && <p style={{ fontFamily: SO_FONT, fontSize: 14, color: SO.text, lineHeight: 1.45 }}>{FRESH_TIPS[tip].tip}</p>}
          {tip === "price" && <OutlineButton onClick={() => actions.goToItems("backonshelf")} small>Lower prices</OutlineButton>}
        </div>
      </section>
      <ul aria-label="Unsold items back on the Shelf" style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: phone ? 10 : 12 }}>
        {items.slice(0, FRESH_SHOWN).map((it) => (
          <li key={it.key} style={{ ...cardStyle, boxShadow: SO.shadow, borderRadius: 16, padding: 12, display: "flex", gap: 12, alignItems: "stretch" }}>
            <button type="button" onClick={() => actions.goToItems("backonshelf", it.itemId)} aria-hidden="true" tabIndex={-1}
              style={{ width: phone ? 72 : 80, height: phone ? 72 : 80, flexShrink: 0, padding: 0, border: "none", borderRadius: 14, overflow: "hidden", background: SO.peach, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
              {it.photo
                // eslint-disable-next-line @next/next/no-img-element -- S3 photo URLs, as on the item cards
                ? <img src={it.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }}/>
                : <Package size={26} strokeWidth={1.8} style={{ color: SO.orange }}/>}
            </button>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8 }}>
              <button type="button" onClick={() => actions.goToItems("backonshelf", it.itemId)} aria-label={`${it.title}. Open in My items`} className="dy-so-att-row"
                style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: 0, border: "none", background: "transparent", textAlign: "left", cursor: "pointer", minWidth: 0 }}>
                <span style={{ flex: 1, minWidth: 0, fontFamily: SO_FONT, fontSize: 15, fontWeight: 800, color: SO.ink, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>{it.title}</span>
                <ChevronRight aria-hidden="true" size={20} strokeWidth={2.2} style={{ color: SO.ink, flexShrink: 0 }}/>
              </button>
              <button type="button" onClick={() => actions.editItem(it.itemId)} aria-label={`Update listing: ${it.title}`} className="dy-so-pill"
                style={{ width: "100%", borderRadius: 12 }}>
                <PencilLine aria-hidden="true" size={16} strokeWidth={2.2}/>
                <span>Update listing</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
      {n > FRESH_SHOWN && (
        <button type="button" onClick={() => actions.goToItems("backonshelf")} aria-label={`See all ${n} unsold items back on the Shelf`} className="dy-so-link"
          style={{ alignSelf: "flex-start", minHeight: 44, padding: "0 4px", border: "none", background: "transparent", color: SO.orange, fontFamily: SO_FONT, fontSize: 15, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
          See all {n} <ChevronRight aria-hidden="true" size={16}/>
        </button>
      )}
    </div>
  );
}

function AttentionList({ rows, now, actions, buyerNames }: { rows: AttentionRow[]; state: OverviewStateInfo["state"]; now: number; actions: SellerOverviewActions; buyerNames: Record<string, string> }) {
  const [expanded, setExpanded] = useState(false);
  const { phone } = useContext(SizeCtx);
  // The urgent rows in their card; the unsold items in their own block below
  // (FreshStart), or as the whole section when nothing urgent is waiting.
  // The sidebar badge counts the group once (attentionCount); its card, every item.
  const shelf = rows.filter((r): r is ShelfRow => r.kind === "back_on_shelf");
  const urgent = rows.filter((r) => r.kind !== "back_on_shelf");
  const shown = expanded ? urgent : urgent.slice(0, 3);
  const fresh = shelf.length > 0 ? <FreshStart items={shelf} alone={urgent.length === 0} actions={actions}/> : null;
  if (urgent.length === 0 && fresh) return fresh;
  const count = urgent.length;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: phone ? 10 : 12 }}>
      <section aria-labelledby="so-attention-heading" className="dy-so-att" style={{ ...cardStyle, padding: phone ? "18px 16px 10px" : "22px 24px 14px", display: "flex", flexDirection: "column", boxShadow: softShadow }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 12, background: SO.orangeTint, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Bell size={22} strokeWidth={2.2} style={{ color: SO.orange }}/>
          </span>
          <span aria-hidden="true" style={{ width: 1, height: 28, background: SO.line, flexShrink: 0 }}/>
          <h2 id="so-attention-heading" style={{ flex: 1, minWidth: 0, fontFamily: SO_FONT, fontSize: phone ? 21 : 23, fontWeight: 800, letterSpacing: "-0.015em", color: SO.ink, lineHeight: 1.2 }}>Needs attention</h2>
          {count > 0 && (
            <span style={{ minWidth: 34, height: 34, padding: "0 9px", borderRadius: 999, background: SO.orange, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: SO_FONT, fontSize: 16, fontWeight: 800, flexShrink: 0 }}>
              {count}<span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }}> {count === 1 ? "item" : "items"}</span>
            </span>
          )}
        </div>
        {count === 0 ? (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, padding: "26px 4px 18px", textAlign: "center" }}>
            <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: "50%", background: SO.greenTint, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              <Check size={24} strokeWidth={2.4} style={{ color: SO.price }}/>
            </span>
            <div>
              <p style={{ fontFamily: SO_FONT, fontSize: 16, fontWeight: 700, color: SO.ink }}>You&apos;re all caught up.</p>
              <p style={{ fontFamily: SO_FONT, fontSize: 14, color: SO.muted, marginTop: 2 }}>New claims, pickups and messages will show up here.</p>
            </div>
          </div>
        ) : (
          <ul style={{ listStyle: "none", marginTop: 8 }}>
            {shown.map((r, i) => <AttentionItem key={r.key} id={"so-att-" + i} v={rowView(r, now, actions, buyerNames)} divider={i > 0}/>)}
          </ul>
        )}
        {urgent.length > 3 && (
          <button type="button" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded} className="dy-so-link"
            style={{ alignSelf: "flex-start", minHeight: 44, marginTop: 2, padding: "0 4px", border: "none", background: "transparent", color: SO.orange, fontFamily: SO_FONT, fontSize: 15, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
            {expanded ? "Show fewer" : `See all ${urgent.length}`} <ArrowRight aria-hidden="true" size={16} style={{ transform: expanded ? "rotate(-90deg)" : "rotate(90deg)" }}/>
          </button>
        )}
      </section>
      {fresh}
    </div>
  );
}

// ── Listings card ────────────────────────────────────────────────────────

const STATUS_PILL: Record<ListingStatus, { label: string; dot?: boolean; check?: boolean; tone: "white" | "peach" }> = {
  claimed:        { label: "Claimed", dot: true, tone: "white" },
  pickup_pending: { label: "Pickup pending", tone: "peach" },
  queued:         { label: "Queued for Drop", tone: "peach" },
  live:           { label: "Live in Drop", dot: true, tone: "white" },
  sold:           { label: "Sold", check: true, tone: "white" },
  sold_elsewhere: { label: "Sold elsewhere", tone: "white" },
  back_on_shelf:  { label: "Back on Shelf", tone: "white" },
  shelf:          { label: "On the Shelf", tone: "white" },
};

// Sold items (feedback point 6): the photo in black and white, a red "SOLD"
// rubber stamp across it in place of the pill, and the price it sold for with
// the asking price crossed out. Only completed sales ("sold": item SOLD or
// claim PICKED_UP) and items sold elsewhere get it; an accepted claim not yet
// picked up stays "Pickup pending". Colours (WCAG AA): stamp #A8231B on 85%
// white is at least 5.1:1 even over a black photo; the crossed-out price
// (SO.muted) is 5.9:1 on white.
const STAMP_RED = "#A8231B";
const money = (n: number) => (n === 0 ? "Free" : `$${n}`);
function soldView(it: ListingCard): { stamp: "sold" | "elsewhere"; price: number; was: number | null; label: string } | null {
  if (it.status === "sold_elsewhere") {
    return { stamp: "elsewhere", price: it.price, was: null, label: `${it.title}, sold elsewhere, listed at ${money(it.price)}` };
  }
  if (it.status !== "sold") return null;
  const sold = typeof it.soldPrice === "number" ? it.soldPrice : null;
  if (sold === null) return { stamp: "sold", price: it.price, was: null, label: `${it.title}, sold, ${money(it.price)}` };
  const was = sold !== it.price ? it.price : null;
  return { stamp: "sold", price: sold, was, label: `${it.title}, sold for ${money(sold)}${was !== null ? `, listed at ${money(was)}` : ""}` };
}
// The stamp, sized from the photo's width (a container), so it fits a phone's
// narrow card and a wide desktop one alike.
function SoldStamp({ kind }: { kind: "sold" | "elsewhere" }) {
  const elsewhere = kind === "elsewhere";
  return (
    <span data-sold-stamp="" aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
      <span style={{
        transform: "rotate(-10deg)", border: "clamp(2px, 1.3cqw, 4px) solid " + STAMP_RED, borderRadius: 6,
        background: "rgba(255,255,255,0.85)", color: STAMP_RED, fontFamily: SO_FONT, fontWeight: 900,
        textTransform: "uppercase", letterSpacing: "0.14em", lineHeight: 1.05, textAlign: "center", whiteSpace: "nowrap",
        fontSize: elsewhere ? "clamp(11px, 8cqw, 19px)" : "clamp(18px, 16cqw, 38px)",
        // The letter spacing trails the last letter: a little more on the left keeps it centred.
        padding: elsewhere ? "0.32em 0.46em 0.32em 0.6em" : "0.1em 0.36em 0.1em 0.5em",
        boxShadow: "0 1px 0 rgba(255,255,255,0.6) inset",
      }}>
        {elsewhere ? <>Sold<br/>elsewhere</> : "Sold"}
      </span>
    </span>
  );
}

function ListingsCard({ title, items, onSeeAll, onOpen, onListItem }: { title: string; items: ListingCard[]; onSeeAll: () => void; onOpen: (id: string) => void; onListItem: () => void }) {
  const { narrow, phone } = useContext(SizeCtx);
  // Phones: the cards scroll sideways; a fade marks whichever edge has more.
  const rowRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const update = () => {
      if (!phone) { el.style.maskImage = ""; el.style.webkitMaskImage = ""; return; }
      const more = el.scrollWidth - el.clientWidth;
      const left = el.scrollLeft > 1, right = el.scrollLeft < more - 1;
      const mask = left || right ? `linear-gradient(to right, ${left ? "transparent 0, #000 28px" : "#000 0"}, ${right ? "#000 calc(100% - 28px), transparent 100%" : "#000 100%"})` : "";
      el.style.maskImage = mask; el.style.webkitMaskImage = mask;
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => { el.removeEventListener("scroll", update); ro?.disconnect(); };
  }, [phone, items.length]);
  return (
    <section aria-labelledby="so-listings-heading" style={{ ...cardStyle, padding: "22px 24px 24px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 12, background: SO.orangeTint, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          <Box size={22} strokeWidth={1.9} style={{ color: SO.orange }}/>
        </span>
        <h2 id="so-listings-heading" style={{ fontFamily: SO_FONT, fontSize: 21, fontWeight: 800, letterSpacing: "-0.015em", color: SO.ink, flex: 1 }}>{title}</h2>
        <button type="button" onClick={onSeeAll} className="dy-so-link" aria-label={`See all ${title.toLowerCase()}`}
          style={{ minHeight: 44, padding: "0 4px", border: "none", background: "transparent", color: SO.orange, fontFamily: SO_FONT, fontSize: 15, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
          See all <ArrowRight aria-hidden="true" size={16}/>
        </button>
      </div>
      {items.length === 0 ? (
        <div style={{ marginTop: 16, padding: "28px 20px", borderRadius: 16, border: "1.5px dashed " + SO.peachLine, background: SO.peach, display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
          <p style={{ fontFamily: SO_FONT, fontSize: 15, color: SO.text }}>Nothing listed here yet.</p>
          <OrangeButton onClick={onListItem} small><Plus size={16} aria-hidden="true"/> List an item</OrangeButton>
        </div>
      ) : (
        <ul ref={rowRef} aria-label={title} tabIndex={phone ? 0 : undefined} className={phone ? "dy-so-scroller" : undefined}
          style={phone
            ? { listStyle: "none", display: "flex", gap: 12, marginTop: 16, overflowX: "auto", scrollSnapType: "x mandatory", scrollbarWidth: "none", paddingBottom: 4 }
            : { listStyle: "none", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: narrow ? 10 : 16, marginTop: 16 }}>
          {items.map((it) => {
            const pill = STATUS_PILL[it.status];
            const sold = soldView(it);
            return (
              <li key={it.id} style={phone ? { flex: "0 0 46%", minWidth: 150, scrollSnapAlign: "start" } : undefined}>
                <button type="button" onClick={() => onOpen(it.id)} className="dy-so-card" aria-label={`${sold ? sold.label : `${it.title}, ${pill.label}, $${it.price}`}. Open in My items`}
                  style={{ width: "100%", textAlign: "left", padding: narrow ? 6 : 8, borderRadius: 16, border: "1px solid " + SO.line, background: "#fff", cursor: "pointer", display: "block" }}>
                  <span style={{ position: "relative", display: "block", aspectRatio: "193 / 163", borderRadius: 11, overflow: "hidden", background: sold ? "#EFEDEB" : SO.peach, containerType: sold ? "inline-size" : undefined }}>
                    {it.photo
                      // eslint-disable-next-line @next/next/no-img-element -- S3 photo URLs, as on the item cards
                      ? <img src={it.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", filter: sold ? "grayscale(1) brightness(0.92) contrast(0.85)" : undefined }}/>
                      : <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><Package size={40} strokeWidth={1.4} style={{ color: sold ? SO.muted : SO.orange }}/></span>}
                    {sold ? <SoldStamp kind={sold.stamp}/> : (
                    <span style={{ position: "absolute", top: 8, left: 8, right: 8, display: "flex" }}>
                      {/* A long label ("Queued for Drop") wraps onto a second line in a narrow card, as in the mockup, rather than being cut off. */}
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, maxWidth: "100%", padding: narrow ? "4px 9px" : "5px 12px", borderRadius: 13, background: pill.tone === "peach" ? SO.orangeTint : "#fff", color: pill.tone === "peach" ? SO.orangeHover : SO.green, fontFamily: SO_FONT, fontSize: narrow ? 12 : 13, fontWeight: 700, boxShadow: "0 2px 8px rgba(28,25,23,0.12)", lineHeight: 1.25 }}>
                        {pill.dot && <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: SO.greenLive, flexShrink: 0 }}/>}
                        {pill.check && <Check aria-hidden="true" size={14} strokeWidth={2.6}/>}
                        <span style={{ color: pill.tone === "white" && !pill.dot && !pill.check ? SO.ink : undefined }}>{pill.label}</span>
                      </span>
                    </span>
                    )}
                  </span>
                  <span style={{ display: "block", padding: "10px 6px 4px" }}>
                    <span style={narrow
                      ? { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: "2.5em", lineHeight: 1.25, fontFamily: SO_FONT, fontSize: 15, fontWeight: 700, color: SO.ink }
                      : { display: "block", fontFamily: SO_FONT, fontSize: 16, fontWeight: 700, color: SO.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{it.title}</span>
                    {sold ? (
                      // What it sold for, dark; the asking price after it, smaller, grey and crossed out.
                      <span style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", columnGap: 8, marginTop: 4, fontFamily: SO_FONT }}>
                        <span style={{ fontSize: narrow ? 19 : 21, fontWeight: 800, color: sold.price === 0 ? SO.free : SO.ink }}>{money(sold.price)}</span>
                        {sold.was !== null && <del style={{ fontSize: narrow ? 13 : 14, fontWeight: 600, color: SO.muted }}>{money(sold.was)}</del>}
                      </span>
                    ) : (
                      <span style={{ display: "block", fontFamily: SO_FONT, fontSize: narrow ? 19 : 21, fontWeight: 800, color: it.price === 0 ? SO.free : SO.price, marginTop: 4 }}>{it.price === 0 ? "Free" : `$${it.price}`}</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ── Your Selling Snapshot ────────────────────────────────────────────────

// The middle figure: "~N lb · Kept out of landfill" before and during a Drop;
// after it, "~N kg · est. CO₂ avoided" (lib/impact.ts, the History's estimate).
// Both are estimates and say so, with how they're worked out in the tip.
interface SnapshotImpact { value: number; unit: "lb" | "kg"; label: string; tip: string }

// Your Selling Snapshot (the client's design, as the app's OverviewParts.tsx):
// a white card; the green chart tile, the title and the period; a thin line;
// then three tinted tiles in one row at every width: items sold (peach, tag),
// kept out of landfill (green, leaf, with the estimate's ⓘ: hover or tap
// shows the same explanation under the tiles), neighbours helped (peach,
// people). Numbers stay on one line, shrinking a little on narrow cards;
// labels may wrap.
function SellingSnapshot({ period, first, items, impact, neighbours, after }: { period: string; first: { value: number; label: string }; items: number; impact: SnapshotImpact; neighbours: number; after: boolean }) {
  const [tip, setTip] = useState(false);
  const { narrow, phone } = useContext(SizeCtx);
  const firstLabel = first.value === 1 ? first.label.replace(/^Items /, "Item ") : first.label;
  const neighbourLabel = neighbours === 1 ? "Neighbour helped" : "Neighbours helped";
  // Sized to the tile (a container query unit), so "~1,250 lb est." fits a phone's third of the card.
  const valueSize = `clamp(14px, 19cqi, ${phone ? 24 : narrow ? 26 : 30}px)`;
  const tile = (tone: "peach" | "green", icon: ReactNode, value: ReactNode, label: ReactNode) => (
    <li style={{ containerType: "inline-size", flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: phone ? 4 : 6, padding: phone ? "12px 6px" : "18px 12px", borderRadius: 16, background: tone === "peach" ? SO.peach : SO.greenWash, textAlign: "center" }}>
      {icon}
      <p style={{ fontFamily: SO_FONT, fontSize: valueSize, fontWeight: 800, color: SO.ink, lineHeight: 1.15, whiteSpace: "nowrap", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</p>
      <div style={{ fontFamily: SO_FONT, fontSize: phone ? 13 : 15, fontWeight: 500, color: SO.text, lineHeight: 1.3 }}>{label}</div>
    </li>
  );
  return (
    <section aria-labelledby="so-snapshot-heading" style={{ ...cardStyle, boxShadow: "0 1px 2px rgba(28,25,23,0.04), 0 10px 24px -12px rgba(28,25,23,0.16)", padding: phone ? "18px 16px" : "22px 24px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: phone ? 12 : 16, paddingBottom: phone ? 14 : 16, borderBottom: "1px solid " + SO.line }}>
        <span aria-hidden="true" style={{ width: phone ? 46 : 54, height: phone ? 46 : 54, borderRadius: 13, background: SO.greenTint, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <BarChart3 size={phone ? 24 : 26} strokeWidth={2.2} style={{ color: SO.price }}/>
        </span>
        <div style={{ minWidth: 0 }}>
          <h2 id="so-snapshot-heading" style={{ fontFamily: SO_FONT, fontSize: phone ? 21 : 23, fontWeight: 800, letterSpacing: "-0.015em", color: SO.ink, lineHeight: 1.2 }}>Your Selling Snapshot</h2>
          <p style={{ fontFamily: SO_FONT, fontSize: 15, color: SO.text, marginTop: 2 }}>{period}</p>
        </div>
      </div>
      {items === 0 && neighbours === 0 ? (
        <p style={{ marginTop: 14, fontFamily: SO_FONT, fontSize: 15, color: SO.text, textAlign: "center" }}>
          {after ? "No sales in this Drop, but your items are back on the Shelf where neighbours can still find them. Next week is a fresh start." : period.startsWith("In the last") ? "No sales in the last 30 days yet. Your first sale will show up here." : "No claims in this Drop yet. They'll show up here as they come in."}
        </p>
      ) : (
        <>
          <ul style={{ listStyle: "none", display: "flex", gap: phone ? 8 : 14, marginTop: phone ? 14 : 18 }}>
            {tile("peach", <Tag aria-hidden="true" size={phone ? 24 : 28} strokeWidth={1.9} style={{ color: SO.orange }}/>, first.value, firstLabel)}
            {tile(
              "green",
              <Leaf aria-hidden="true" size={phone ? 24 : 28} strokeWidth={1.9} style={{ color: SO.price }}/>,
              <>~{impact.value} {impact.unit}{impact.unit === "lb" && <span style={{ fontSize: "0.6em", fontWeight: 700, color: SO.muted }}> est.</span>}</>,
              <span style={{ display: "inline" }}>
                {impact.label}
                <button type="button" aria-label="About this estimate" aria-expanded={tip} aria-controls="so-impact-tip" onClick={() => setTip((t) => !t)} onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)}
                  className="dy-so-chevron"
                  style={{ width: 28, height: 28, marginLeft: 2, verticalAlign: "middle", border: "none", background: "transparent", color: SO.muted, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: 999 }}>
                  <Info size={16} aria-hidden="true"/>
                </button>
              </span>,
            )}
            {tile("peach", <Users aria-hidden="true" size={phone ? 24 : 28} strokeWidth={1.9} style={{ color: SO.orange }}/>, neighbours, neighbourLabel)}
          </ul>
          <p id="so-impact-tip" role="note" aria-live="polite" style={tip
            ? { marginTop: 12, padding: "10px 12px", borderRadius: 12, background: SO.greenWash, border: "1px solid " + SO.greenLine, fontFamily: SO_FONT, fontSize: 13, lineHeight: 1.45, color: SO.text }
            : { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }}>
            {tip ? impact.tip : ""}
          </p>
        </>
      )}
      {after && (
        <p style={{ fontFamily: SO_HAND, fontSize: 30, fontWeight: 600, color: SO.price, marginTop: 14, lineHeight: 1.1, transform: "rotate(-1.5deg)", transformOrigin: "left" }}>Small items. Big impact.</p>
      )}
    </section>
  );
}

// ── The page ─────────────────────────────────────────────────────────────

export function SellerOverview({ firstName, accessToken, refreshKey, actions, buyerNames = {} }: { firstName: string; accessToken: string | null; refreshKey: number; actions: SellerOverviewActions; buyerNames?: Record<string, string> }) {
  const [changesAt, setChangesAt] = useState<number | null>(null);
  const { data, failed, now } = useSellerOverview(accessToken, refreshKey, changesAt);
  const nowMs = now.getTime();
  const info = data ? overviewState(nowMs, data.drops) : null;
  if (info && info.changesAt !== changesAt) setChangesAt(info.changesAt);

  const rootRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ wide: false, narrow: false, stack: false, phone: false });
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width;
      const next = { wide: w >= WIDE_FROM, narrow: w < NARROW_BELOW, stack: w < STACK_BELOW, phone: w < PHONE_BELOW };
      setSize((cur) => (cur.wide === next.wide && cur.narrow === next.narrow && cur.stack === next.stack && cur.phone === next.phone ? cur : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const shell = (children: ReactNode) => (
    <div ref={rootRef} className="fade-in dy-so-root" style={{ background: SO.page, fontFamily: SO_FONT, color: SO.ink }}>
      <SizeCtx.Provider value={size}>{children}</SizeCtx.Provider>
    </div>
  );
  if (!data || !info) {
    return shell(
      <div role="status" style={{ padding: 40, fontSize: 15, color: SO.text }}>
        {failed ? "We couldn't load your overview just now. Refresh the page to try again." : "Loading your overview…"}
      </div>,
    );
  }

  const { state } = info;
  const s = data.stats, a = data.attention;
  const isNew = s.activeListings === 0 && s.completedSales === 0 && s.awaitingPickup === 0 && data.listings.recent.length === 0 && a.drafts === 0;
  const rows = buildAttention(info, a, data.drops.current.closedStart, (slot, acceptedAt) => pickupWhen(slot, { now: new Date(nowMs), since: acceptedAt }).kind);
  const hasQueued = data.listings.liveDrop.some((l) => l.status === "queued");
  const shareBtn = actions.share && !isNew ? <OutlineButton onClick={actions.share}><Share2 size={17} aria-hidden="true"/> Share my listings</OutlineButton> : null;

  const greeting = `${greetingFor(now)}, ${firstName}`;
  let message: string, buttons: ReactNode;
  if (state === "after" && !info.tookPart) {
    // Nothing in that Drop (a brand-new seller too): the simple version.
    message = "This week's Drop has wrapped up. List an item now so it's ready for next week's Drop.";
    buttons = <OrangeButton onClick={actions.listItem}><Plus size={18} aria-hidden="true"/> List an item for next week</OrangeButton>;
  } else if (isNew) {
    message = state === "during" ? "The Drop is live now. List your first item: it goes straight into the Drop, where neighbours can claim it right away." : "List your first item to join Saturday's Drop.";
    buttons = <OrangeButton onClick={actions.listItem}><Plus size={18} aria-hidden="true"/> List an item</OrangeButton>;
  } else if (state === "during") {
    message = s.inCurrentDrop > 0 && s.itemsClaimed > 0 ? "Your items are live and neighbours are already claiming them." : s.inCurrentDrop > 0 ? "Your items are live in the Drop. Neighbours can claim them now." : "The Drop is live now. Anything you list goes straight into it.";
    buttons = <><OrangeButton onClick={() => actions.goToItems("live")}><Eye size={18} aria-hidden="true"/> View Live Items</OrangeButton>{shareBtn}</>;
  } else if (state === "after") {
    // Review Results: History, where the seller's sales and ratings are.
    message = "This week's Drop has wrapped up. Review your results, arrange pickups and update anything back on the Shelf.";
    buttons = <><OrangeButton onClick={() => actions.nav("history")}><BarChart3 size={18} aria-hidden="true"/> Review Results</OrangeButton><OutlineButton onClick={() => actions.nav("items")}><Box size={17} aria-hidden="true"/> View My Items</OutlineButton></>;
  } else {
    message = info.preview && hasQueued ? "Buyers are previewing your queued items now." : "Thanks for keeping good items in the community.";
    buttons = shareBtn;
  }

  // Post-Drop Listings: what was in the closed Drop's live pool (Drop and
  // Shelf items alike); "See all" opens My items on "From last Drop", the
  // same rule (backend lib/dropPlacement.ts wasInClosedDropPool).
  const listings = state === "during"
    ? { title: "Live Drop Listings", items: data.listings.liveDrop, filter: "live" }
    : state === "after"
      ? { title: "Post-Drop Listings", items: data.listings.postDrop, filter: "lastdrop" }
      : { title: "My Recent Listings", items: data.listings.recent, filter: null };
  const lbImpact = (lb: number): SnapshotImpact => ({ value: lb, unit: "lb", label: "Kept out of landfill", tip: "Estimated from a typical weight for each item's category. DropYard doesn't weigh items." });
  const snap = state === "during"
    ? { period: "In this live drop (so far)", first: { value: data.snapshot.currentDrop.claimed, label: "Items claimed" }, items: data.snapshot.currentDrop.claimed, impact: lbImpact(data.snapshot.currentDrop.lb), neighbours: data.snapshot.currentDrop.neighbours }
    : state === "after"
      ? {
          period: "From the last live Drop", first: { value: data.snapshot.closedDrop.sold, label: data.snapshot.closedDrop.sold === 1 ? "Item sold" : "Items sold" }, items: data.snapshot.closedDrop.sold,
          impact: { value: co2KgEstimate(data.snapshot.closedDrop.sold), unit: "kg", label: "est. CO₂ avoided", tip: "Estimated at 2.5 kg of CO₂ for each item sold, the same estimate as your History. DropYard doesn't measure it." } as SnapshotImpact,
          neighbours: data.snapshot.closedDrop.neighbours,
        }
      : { period: "In the last 30 days", first: { value: data.snapshot.last30Days.sold, label: "Items sold" }, items: data.snapshot.last30Days.sold, impact: lbImpact(data.snapshot.last30Days.lb), neighbours: data.snapshot.last30Days.neighbours };

  // AFTER, for a seller with nothing in that Drop: the hero, the status card
  // with the next Drop, and anything that still needs them (older pickups).
  if (state === "after" && !info.tookPart) {
    return shell(
      <>
        <OverviewHero greeting={greeting} message={message} buttons={buttons}/>
        <div className="dy-so-inner" style={{ display: "flex", flexDirection: "column", gap: size.phone ? 14 : 18 }}>
          <AfterDropCard data={data} info={info}/>
          {rows.length > 0 && <AttentionList rows={rows} state={state} now={nowMs} actions={actions} buyerNames={buyerNames}/>}
        </div>
      </>,
    );
  }

  return shell(
    <>
      <OverviewHero greeting={greeting} message={message} buttons={buttons}/>
      <div className="dy-so-inner" style={{ display: "flex", flexDirection: "column", gap: size.phone ? 14 : 18 }}>
        {state === "during" ? <DuringDropCard data={data} now={nowMs} info={info}/> : state === "after" ? <AfterDropCard data={data} info={info}/> : <BeforeDropCard data={data} now={nowMs}/>}
        <StatTiles data={data} after={state === "after"}/>
        <div style={{ display: "grid", gridTemplateColumns: size.stack ? "minmax(0, 1fr)" : "minmax(0, 1.08fr) minmax(0, 1fr)", gap: size.phone ? 14 : 18, alignItems: "stretch" }}>
          <AttentionList rows={rows} state={state} now={nowMs} actions={actions} buyerNames={buyerNames}/>
          <ListingsCard title={listings.title} items={listings.items} onSeeAll={() => actions.goToItems(listings.filter)} onOpen={(id) => actions.goToItems(listings.filter === "lastdrop" ? "lastdrop" : null, id)} onListItem={actions.listItem}/>
        </div>
        <SellingSnapshot period={snap.period} first={snap.first} items={snap.items} impact={snap.impact} neighbours={snap.neighbours} after={state === "after"}/>
      </div>
    </>,
  );
}
