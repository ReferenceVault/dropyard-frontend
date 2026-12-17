"use client";

import { Fragment, createContext, useContext, useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef, useId } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
// uploadItemPhoto is named for its first caller but is a generic authed
// multipart POST to /api/uploads/s3 — same endpoint, same CSRF and
// token-refresh handling — so chat attachments reuse it rather than
// re-implementing that wiring.
import { apiRequest, uploadItemPhoto } from "@/lib/api";
import { wholeAmountText, amountValue, offerAmountProblem } from "@/lib/amountInput";
import { useSocket, useSocketEvent } from "@/context/SocketContext";
import { useClaimsVersion } from "@/context/useClaimsVersion";
import { requestClaimsRefresh } from "@/lib/claimSync";
import { useNotifications, useRoleConversations } from "@/context/NotificationsContext";
import { NotificationBell, HEADER_BADGE } from "@/components/notifications/NotificationBell";
import { formatPickupDateList, formatPickupWeekday } from "@/lib/pickupDates";
import { PICKUP_WINDOWS, PICKUP_WINDOW_IDS, selectedPickupWindows } from "@/lib/pickupWindows";
import { ChatEmojiTray } from "@/components/ChatEmojiTray";
import { ModalA11y } from "@/components/ModalA11y";
import { ModalPortal } from "@/components/ModalPortal";
import { Z, DIALOG_PANEL, dialogHead, dialogFoot } from "@/lib/layers";
import { scrollWhenReady } from "@/lib/hashScroll";
import DeleteAccountSection from "@/components/settings/DeleteAccountSection";
import NotificationSettings from "@/components/settings/NotificationSettings";
import AddressSection from "@/components/settings/AddressSection";
import ProfilePictureSection from "@/components/settings/ProfilePictureSection";
import { Field as BSF_Field, Input as BSF_Input, PasswordInput as BSF_PasswordInput, ErrorBanner as BSF_ErrorBanner, SaveRow as BSF_SaveRow, SuccessBanner as BSF_SuccessBanner } from "@/components/settings/SettingsFields";
import { TypeBadge, HistoryThumb, MonthGroup, Dot, StatTile as SharedStatTile, PageHeader, newestFirst } from "@/components/history/HistoryParts";
import { UserAvatar } from "@/components/UserAvatar";
import { shortName } from "@/lib/avatar";
import { MessagesInboxHeader, tabDomId } from "@/components/messages/MessagesInboxHeader";
import { ThreadRow } from "@/components/messages/ThreadRow";
import { ClaimStatusPill } from "@/components/messages/ClaimStatusPill";
import { OfferBanner } from "@/components/messages/OfferBanner";
import { MessageRow, DateSeparator } from "@/components/messages/MessageRow";
import { ThreadMenu } from "@/components/messages/ThreadMenu";
import { ReportDialog } from "@/components/messages/ReportDialog";
import { ComposeDialog } from "@/components/messages/ComposeDialog";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { ItemShareButton } from "@/components/share/ItemShareButton";
import { MessageSellerButton } from "@/components/messages/MessageSellerButton";
import { claimThreadsByItem } from "@/lib/claimThreads";
import { PickupConfirmedDialog } from "@/components/reviews/PickupConfirmedDialog";
import { useThreadAutoScroll, NewMessagesPill } from "@/components/messages/useThreadAutoScroll";
import { ThreadEmptyState, matchesOpenTarget, conversationFromUrl } from "@/components/messages/ThreadEmptyState";
import { claimPill, isLiveClaim, tidyPickupTime, savedPickupAt, savedPickupText, sameTorontoDay } from "@/components/messages/claimStatus";
import { inboxTime, messageTime, previewText, withDaySeparators } from "@/components/messages/format";
import { sellerLocationText } from "@/lib/sellerLocation";
import { BARRHAVEN_NEIGHBOURHOODS } from "@/lib/barrhaven";
import { isOwnListing } from "@/lib/ownListing";
import { isSavedAvailable, savedSummary, savedUnavailableReason } from "@/lib/savedCount";
import { isDeletedMember, memberFirstName, memberName } from "@/lib/memberName";
import { placementAt, opensLabel } from "@/lib/dropPlacement";
import { CategoryPicker } from "@/components/CategorySelect";
import { CATEGORIES, QUICK_PICK_VALUES, categoryFor, categoryLabel, categoryEmoji, categoryValueFromLabel, matchesCategory } from "@/lib/categories";
import { useAuth } from "@/context/AuthContext";
import { useDropSchedule } from "@/components/home/useDropSchedule";
import { useDropCycle } from "@/context/DropCycleContext";
import { KraftStickers, KraftTag, kraftSpoken } from "@/components/kraft/KraftParts";
import {
  dropOpenHour, dropOpenHourCompact, dropOpenHourBadge,
  dropOpenDay, dropOpenFull,
  dropCloseDay, dropCloseHour,
  nextDropMoment,
  formatCompactCountdown,
  getDropCycleInfo,
  dropDayOf, dropTimeOf, dropTimeShortOf,
  DROP_OPEN_DAY, DROP_OPEN_HOUR, DROP_CLOSE_DAY, DROP_CLOSE_HOUR,
  OPERATING_TIMEZONE,
} from "@/lib/dropCycle";

/** Shared SSR-safe live countdown to the next drop open. Returns "" on the
 *  first server + client render to avoid hydration mismatch, then ticks per
 *  minute (the compact format only changes at minute boundaries). */
function useDropOpenCountdownString() {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(id);
  }, []);
  return now ? formatCompactCountdown(nextDropMoment(now), now) : "";
}
import {
  Search, Heart, Clock, MapPin, Package, ChevronLeft, ChevronRight, ChevronDown, SlidersHorizontal,
  LayoutGrid, ArrowUpDown,
  Check, X, User, ShoppingBag, MessageSquare, Lightbulb, Calendar,
  Star, Shield, Send, ArrowRight, ArrowLeft, Home, Tag, Bell, MessageCircle,
  CalendarDays, Compass, Archive, RefreshCw, Eye, Info, TrendingDown,
  DollarSign, AlertCircle, CheckCircle, Award, Leaf,
  Smile, Paperclip, Flag, ExternalLink,
  Mail,
  Banknote, Wallet,
  LogOut,
  Lock,
  KeyRound,
  Loader2,
  ShieldCheck,
  Settings as SettingsIcon,
  Bookmark, History as HistoryIcon, Store,
  Hourglass,
} from "lucide-react";
import { Ban } from "lucide-react";
import { BlockDialog } from "@/components/safety/BlockDialog";
import BlockedMembersSection from "@/components/settings/BlockedMembersSection";
import { publicName } from "@/lib/blocks";

// Short relative-time string used in inbox previews ("3h ago"). Mirrors the
// helper in the seller dashboard.
// Lifted from MessagesPage to module scope so the dashboard root can adapt
// the conversation list before MessagesPage even mounts (the nav badge needs
// to count from this lifted state). Buyer-perspective adapter — `from === "you"`
// for messages this user sent.
function adaptBuyerConversation(api, myId) {
  if (!api) return null;
  // Buyer view only shows conversations where the current user IS the buyer.
  // The backend returns conversations for both sides; when this user is the
  // seller in a thread, that thread belongs in the Seller Messages view, not
  // here. Filtering at the adapter (vs the fetcher) keeps the indices and
  // socket handlers consistent for both personas.
  if (api.buyerId && myId && api.buyerId !== myId) return null;
  const layer = api.item?.placement === "SHELF" ? "shelf" : "drop";
  const lastFromMe = api.lastMessage && api.lastMessage.senderId === myId;
  // Whose turn it is, read from the buyer's side: if the last word in the
  // thread is mine, I'm waiting on the seller; if it's theirs, they answered.
  // This was `lastFromMe ? "answered" : "answered"` — both branches the same,
  // so every thread claimed to be answered, including ones where the buyer
  // had just sent an offer and nobody had replied. Unread count deliberately
  // plays no part: an unread message can only have come from the seller, so
  // it IS an answer; the unread dot is what marks it as new.
  const status = lastFromMe ? "pending" : "answered";
  return {
    id:     api.id,
    itemId: api.itemId || api.item?.id || null,
    type:   "question",
    status,
    unread: (api.unreadCount || 0) > 0,
    unreadCount: api.unreadCount || 0,
    group:  "active",
    item: {
      id:    api.item?.id || api.itemId || null,
      title: api.item?.title || "Item",
      price: api.item?.price ?? 0,
      img:   (Array.isArray(api.item?.photos) && api.item.photos[0])
               ? api.item.photos[0]
               : (CATEGORY_EMOJI[api.item?.category] || "\u{1F4E6}"),
      layer,
      // Raw backend status (LIVE / CLAIMED / SOLD / DRAFT) so the chat
      // composer can lock once the transaction completes (item SOLD after
      // pickup). LIVE / CLAIMED keep chat open for pickup coordination.
      status: api.item?.status || null,
    },
    seller: {
      id:     api.otherUser?.id || api.sellerId || null,
      name:   memberName(api.otherUser?.name, "Seller"),
      hood:   api.otherUser?.neighborhood || "—",
      avatar: api.otherUser?.avatar || null,
      usesAI: false,
    },
    // How far the seller has read. Any message I sent at or before this
    // moment has been seen — that's the whole basis of the read ticks.
    otherLastReadAt: api.otherLastReadAt || null,
    // A photo sent without a caption has an empty body; say "Photo" rather
    // than leaving the preview blank.
    lastMsg:  previewText(api.lastMessage),
    lastTime: relativeTimeShort(api.lastMessageAt),
    // Raw timestamp — `lastTime` above is a display string and can't be
    // compared. The inbox groups Active vs Earlier on this, and
    // the shared inbox (NotificationsProvider) keeps it current on every
    // incoming message.
    lastMessageAt: api.lastMessageAt || null,
    messages: [],
  };
}

// Read receipts, the date separators and the bubbles themselves now live in
// components/messages/ (MessageRow), shared with the seller dashboard.

// ─── "I've read that answer" state ──────────────────────────────────────────
// A seller's answer is posted on the item page, which the buyer who asked has
// no reason to revisit — so the reply they were waiting for sat there unseen.
// The badge that fixes that needs to know what has already been read.
//
// This lives in localStorage rather than the database: it's a per-viewer
// convenience, not shared state, and the cost of getting it wrong is a badge
// reappearing on a second device. Keyed question id -> the answeredAt it was
// read at, so a seller editing their answer surfaces it again.
const ANSWER_SEEN_KEY = "dy_seen_answers";
function answerStamp(q) {
  return q?.answeredAt ? String(q.answeredAt) : "answered";
}
function readSeenAnswers() {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(ANSWER_SEEN_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    // Private mode, blocked storage, or corrupt JSON — every answer simply
    // reads as unseen, which is the safe direction to fail in.
    return {};
  }
}
function writeSeenAnswers(map) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(ANSWER_SEEN_KEY, JSON.stringify(map)); } catch { /* ignore */ }
}

function relativeTimeShort(iso) {
  if (!iso) return "";
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return "";
  const mins = Math.floor(ms / 60000);
  if (mins < 1)  return "just now";
  if (mins < 60) return mins + "m ago";
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return hrs + "h ago";
  const days = Math.floor(hrs / 24);
  if (days < 30) return days + "d ago";
  const months = Math.floor(days / 30);
  return months + "mo ago";
}

// "Listed" value on the item detail grid. A Drop item counts from queuedAt,
// when the seller put it into this Drop: createdAt can be a draft written
// weeks earlier, which made an item that hadn't even opened yet read as
// "21d ago". Shelf items, rolled-over ones included (rollover clears
// queuedAt), count from createdAt, as does a Drop item with no queuedAt.
// Demo items on /preview carry a plain `days` number instead. With none of
// these we print an em dash rather than a number — this used to guess the age
// from the save count (`Math.max(1, saves / 3)`), so every real listing, which
// starts at zero saves, claimed to be "1d ago" no matter when it was posted.
function listedAgoLabel(item) {
  const since = (item.layer === "drop" && item.queuedAt) || item.createdAt;
  const real = relativeTimeShort(since);
  if (real) return real;
  if (typeof item.daysListed === "number") return item.daysListed + "d ago";
  return "—";
}

// Backend ItemCategory enum -> emoji shown on inbox row when the item has no
// photo. Matches the seller dashboard table.
const CATEGORY_EMOJI = Object.fromEntries(
  [...CATEGORIES.map(c => [c.value, c.emoji]), ["HOME", categoryEmoji("HOME")]],
);

// Stored category -> UI label (lib/categories.ts). One stored value per
// category; legacy HOME reads as Appliances & Kitchen.
const BUYER_ENUM_TO_CATEGORY = Object.fromEntries(
  [...CATEGORIES.map(c => [c.value, c.label]), ["HOME", categoryLabel("HOME")]],
);
const BUYER_ENUM_TO_CONDITION = {
  EXCELLENT: "New",
  LIKE_NEW:  "Used - Like New",
  GOOD:      "Used - Good",
  FAIR:      "Used - Fair",
};
const BUYER_ENUM_TO_PAYMENT = {
  CASH:      "cash",
  ETRANSFER: "etransfer",
  EITHER:    "either",
};

// Backend Claim -> UI claim shape that ClaimsPage already renders. Status
// mapping follows what a buyer expects to see:
//   PENDING   -> "offer-pending"   (waiting on the seller to confirm)
//   CONFIRMED -> "pickup-scheduled" (with date/time from pickupSlot)
//   WAITLISTED -> "waitlisted"     (the seller accepted another buyer; this
//                                   offer waits in case that sale falls through)
// REJECTED / CANCELLED / PICKED_UP are filtered out before this runs.
function adaptBuyerClaim(api, now = new Date()) {
  if (!api) return null;
  // The pickup time (feedback point 4): only a time saved on the claim
  // (pickupAt) is a date and time on the card, and only it makes the pickup
  // "today". The buyer's own pick from the claim form is shown as theirs
  // ("You suggested: …"). `now` is the page's clock (?simulate= in development).
  const savedAt = savedPickupAt(api.pickupAt);
  const saved = savedAt ? savedPickupText(savedAt) : null;
  const isToday = !!savedAt && sameTorontoDay(savedAt, now);
  // BUG-055 — new lifecycle: PROPOSED (was PENDING) is the "offer pending"
  // state; ACCEPTED (was CONFIRMED) is the "ready for pickup" state.
  let uiStatus;
  if (api.status === "PROPOSED")        uiStatus = "offer-pending";
  // Receipt confirmed = transaction complete. New confirmations become
  // PICKED_UP server-side and leave this list; an older claim confirmed before
  // that change is still ACCEPTED, and reads as Completed (no Cancel), not
  // as a scheduled pickup.
  else if (api.status === "ACCEPTED" && api.buyerConfirmedReceiptAt) uiStatus = "completed";
  else if (api.status === "ACCEPTED")   uiStatus = isToday ? "pickup-today" : "pickup-scheduled";
  else if (api.status === "PICKED_UP")  uiStatus = "picked-up";
  else                                  uiStatus = (api.status || "").toLowerCase();
  return {
    id:            api.id,
    itemId:        api.item?.id || null,
    e:             CATEGORY_EMOJI[api.item?.category] || "📦",
    img:           Array.isArray(api.item?.photos) && api.item.photos[0] ? api.item.photos[0] : null,
    t:             api.item?.title || "Item",
    // Prefer the agreed claim amount (BUG-055 — was claim.price, now claim.amount).
    // Falls back to the item's listed price if the field is missing.
    price:         (typeof api.amount === "number" ? api.amount : api.item?.price) ?? 0,
    listedPrice:   api.item?.price ?? null,
    seller:        memberName(api.seller?.name, "Seller"),
    sellerAvatar:  api.seller?.avatar || null,
    status:        uiStatus,
    date:          saved ? (isToday ? "Today" : saved.day) : null,
    time:          saved ? saved.clock : null,
    pickupSaved:   !!saved,
    suggestion:    saved ? "" : tidyPickupTime(api.pickupSlot),
    // No pickup address: it's private to the seller, who shares it in
    // Messages if and when they choose. The API doesn't send one.
    channel:       "drop",
    paymentMethod: "either",
    // Buyer's "Confirm receipt" flag — drives the "Receipt confirmed, waiting
    // for seller" pill instead of the action button.
    buyerConfirmedReceipt: !!api.buyerConfirmedReceiptAt,
    expiresAt:     api.expiresAt || null,
    // BUG-055.1 — whose turn is it? GET /mine only returns claims where I'm
    // the buyer, so lastAmountBy === buyerId means I made the last offer and
    // am waiting on the seller. lastAmountBy === sellerId means the seller's
    // counter is on the table and I can Accept/Counter/Decline.
    iMadeTheOffer: api.lastAmountBy === api.buyerId,
    raw:           api,
  };
}

// Backend PICKED_UP Claim -> UI transaction shape that HistoryPage's TxRow
// already renders. Origin price comes from the item's originalPrice if it was
// higher than what the buyer paid; otherwise we leave it null so no
// "Save $X" pill appears.
function adaptBuyerHistory(api) {
  if (!api || !api.item) return null;
  const photos = Array.isArray(api.item.photos) ? api.item.photos.filter(Boolean) : [];
  // BUG-055 — claim.price → claim.amount, claim.completedAt → claim.pickedUpAt,
  // claim.reviewRating → claim.buyerReviewRating (buyer's rating of seller).
  const soldPrice = typeof api.amount === "number" ? api.amount : (api.item.price ?? 0);
  const listedPrice = api.item.price ?? null;
  const origPrice = listedPrice && listedPrice > soldPrice
    ? listedPrice
    : (api.item.originalPrice && api.item.originalPrice > soldPrice ? api.item.originalPrice : null);
  return {
    id:        api.id,
    title:     api.item.title || "Item",
    price:     soldPrice,
    origPrice: origPrice,
    img:       photos[0] || CATEGORY_EMOJI[api.item.category] || "📦",
    cat:       BUYER_ENUM_TO_CATEGORY[api.item.category] || "Other",
    seller:    memberName(api.seller?.name, "Seller"),
    sellerAvatar: api.seller?.avatar || null,
    hood:      api.seller?.neighborhood || "—",
    date:      api.pickedUpAt || api.updatedAt || api.createdAt,
    layer:     api.item.placement === "SHELF" ? "shelf" : "drop",
    rated:     api.buyerReviewRating != null,
    rating:    api.buyerReviewRating ?? null,
    raw:       api,
  };
}

// Backend Item -> UI item shape consumed by Discover / Saved / ItemDetail.
// Fields that the buyer UI uses but the backend doesn't track yet (`dist`,
// `saves`) are filled with reasonable placeholders so the cards render
// without breaking.
function adaptBuyerItem(api) {
  if (!api) return null;
  const photos = Array.isArray(api.photos) ? api.photos.filter(Boolean) : [];
  return {
    id:            api.id,
    t:             api.title,
    p:             api.price,
    op:            api.originalPrice && api.originalPrice > api.price ? api.originalPrice : null,
    cond:          BUYER_ENUM_TO_CONDITION[api.condition] || "Used - Good",
    cat:           BUYER_ENUM_TO_CATEGORY[api.category]   || "Other",
    // The stored value the category filter compares (HOME → APPLIANCES_KITCHEN).
    catValue:      categoryFor(api.category).value,
    seller:        memberName(api.seller?.name, "Neighbour"),
    sellerId:      api.seller?.id || null,
    // Photo / DropYard avatar / initials, resolved by the API.
    sellerAvatar:  api.seller?.avatar || null,
    sellerHood:    api.seller?.neighborhood || null,
    // Average of the ratings buyers left this seller, computed server-side.
    // null until someone has actually rated them — the card then shows no
    // star rather than an invented score.
    sellerRating:  typeof api.seller?.rating === "number" ? api.seller.rating : null,
    sellerRatingCount: api.seller?.ratingCount ?? 0,
    // BUG-070 — distance label from the backend (server computes server-side
    // for signed-in viewers). Falls back to the seller's neighborhood or
    // "Nearby" when the viewer is anonymous or hasn't entered their postal
    // code yet.
    dist:          api.distanceLabel || api.seller?.neighborhood || "Nearby",
    distBucket:    api.distanceBucket || null,
    saves:         api._count?.watchlist ?? 0,
    img:           photos[0] || CATEGORY_EMOJI[api.category] || "📦",
    photos,
    layer:         api.placement === "SHELF" ? "shelf" : "drop",
    // Where the item sits in the Drop cycle (the backend's dropPlacementOf)
    // and its Drop's window, which the badges and the claim button read via
    // useItemPlacement so they switch when the Drop opens or closes.
    dropPlacement: api.dropPlacement || null,
    dropOpensAt:   api.dropOpensAt || null,
    dropClosesAt:  api.dropClosesAt || null,
    // Every non-CLAIMED backend status used to collapse to "live", which made
    // Drop-pool items claimable during PREVIEW. They are DRAFT until the Drop
    // opens, so POST /:id/claim always rejected them — the buyer filled in the
    // whole modal only to be told the item was "no longer available".
    // RESERVED is the current name for CLAIMED; both are accepted so a stale
    // response during a rolling restart doesn't flip an item back to claimable.
    // SOLD, ARCHIVED (taken down) and REMOVED are "closed": nobody can claim
    // them. They used to fall through to "live", so a sold item on the Saved
    // page wore a working Claim Now button.
    status:        (api.status === "CLAIMED" || api.status === "RESERVED") ? "claimed"
                 :  (api.status === "SOLD" || api.status === "ARCHIVED" || api.status === "REMOVED") ? "closed"
                 :  api.status === "DRAFT"                                 ? "preview"
                 :                                                           "live",
    // Why it's no longer available (Sold / Taken down / Removed / Reserved),
    // or null: lib/savedCount.ts, the rule behind the Saved badge and the
    // Saved page's groups, the phone app's too.
    closedReason:  savedUnavailableReason(api),
    paymentMethod: BUYER_ENUM_TO_PAYMENT[api.paymentMethod] || "either",
    createdAt:     api.createdAt || null,
    // When it was queued into its Drop (null on the Shelf); see listedAgoLabel.
    queuedAt:      api.queuedAt || null,
    fromPeek:      false,
    description:   api.description || "",
    // The seller removed the listing (GET /api/watchlist marks it): Saved
    // keeps a greyed "No longer available" card the buyer can remove.
    unavailable:   !!api.unavailable || api.status === "REMOVED",
    raw:           api,
  };
}

/* ============================================================
   DESIGN SYSTEM — brand palette, site font
   Brand: green #308424, amber #F09000 (from DropYard logo)
   ============================================================ */
const C = {
  paper:     "#FFFFFF",
  // Off-white, deliberately NOT #FFFFFF. The item cards are C.paper (pure
  // white), so the page tint is what separates a card from the page now that
  // the cards carry no outline — the contrast does the job the border used
  // to. Warm rather than grey to sit with the amber/sand side of the palette,
  // and lighter than C.sand so sand-filled surfaces (inputs, empty states)
  // still read as a distinct layer on top of it.
  page:      "#F3F8F3",
  sand:      "#FBFDFB",
  fawn:      "#E3EAE2",
  smoke:     "#D4DDD3",
  ash:       "#60745D",
  mink:      "#5F755C",
  // A step darker than mink, for the Discover search bar's grey values: they
  // sit on white and on the pale green (or amber) search pill, where mink
  // drops to 4.2:1. This one is 6.4:1 on white and 5.3:1 on greenMist.
  slate:     "#4F654C",
  ink:       "#0F360B",
  green:     "#33802B",
  greenDeep: "#2C6126",
  greenMist: "#E2EFE0",
  amber:     "#F99605",
  amberDeep: "#A35C00",
  amberSoft: "#FFE4C4",
  amberMist: "#FFF7ED",
  claret:    "#CC3B2A",
  claretMist:"#FDECEC",
  sky:       "#2F6FB3",
  teal:      "#0F766E",
  tealMist:  "#CCFBF1",
  purple:    "#7C3AED",
  purpleMist:"#F5F3FF",
  ai:        "#7C3AED",
  aiMist:    "#F5F3FF",
  wa:        "#25D366",
};

const F = {
  head: 'var(--font-instrument-sans), -apple-system, BlinkMacSystemFont, sans-serif',
  body: 'var(--font-instrument-sans), -apple-system, BlinkMacSystemFont, sans-serif',
};

/* ============================================================
   PRICE DISPLAY
   A $0 listing is a giveaway, not an item that costs nothing —
   "$0" reads like a bug or a missing value. Everywhere a price
   is printed it becomes "Free", in claret rather than the usual
   green, so it reads as its own thing and not as the cheapest
   price on the page.

   Two helpers rather than one component: the price sits inside
   a dozen different type scales and accents, so each call site
   keeps its own styling and only swaps the text and the colour.
   `normal` is whatever colour that site already used.
   ============================================================ */
function isFreePrice(p) {
  return typeof p === "number" && p <= 0;
}
function priceText(p) {
  return isFreePrice(p) ? "Free" : "$" + p;
}
function priceColor(p, normal) {
  return isFreePrice(p) ? C.claret : normal;
}

/* ============================================================
   ITEM DETAIL TOKENS
   A quieter, more product-first treatment for the item page:
   a neutral grotesque, 1px
   borders, radii capped at 16, and shadows light enough to
   read as separation rather than decoration.

   Geist is already loaded by app/layout.tsx as the
   --font-geist-sans variable, so this costs no extra font
   request; Inter and the system stack follow as fallbacks.

   Colours deliberately stay on C.green / C.amber: those are
   the values taken from the DropYard logo, and the brand note
   says the logo's own green and orange win over the proposed
   #27852F / #F39200 where they differ.
   ============================================================ */
const D = {
  font: 'var(--font-instrument-sans), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  border: "1px solid " + C.fawn,
  // One restrained elevation, used sparingly — the purchase panel and
  // nothing else. Everything else separates with a border alone.
  shadow: "0 1px 3px rgba(31, 29, 25, 0.05)",
};

// Wordmark without the "From one home to another" tagline. The tagline is
// unreadable at nav height and repeats what the page already says, so the
// title bar uses the clean mark. Was a ~73KB base64 data URI inlined into
// all six dashboard files; public/Logo_1.png is the same artwork, cached
// by the browser and shared across every surface.
const LOGO_SRC = "/logo-wordmark.png";

// Between-drops banner — the Saturday driveway-sale scene, framed so the
// left third stays open for the band's copy. Was a ~230KB base64 data URI
// inlined here; public/banner-between.jpg is the same artwork served as a
// file, so it stays out of the JS bundle and the browser caches it.
const BANNER_BETWEEN_SRC = "/banner-between.jpg";

// Live-Drop banner — a driveway sale in full swing, framed like the
// between-drops artwork: the left third is open street and lawn, so the
// band's copy sits on quiet pixels instead of fighting a tabletop of goods.
// Served from public/ for the same reason as the one above — the LIVE band
// used to carry a ~128KB base64 JPEG inlined in this bundle.
const BANNER_LIVE_SRC = "/banner-live-drop.jpg";

/* ============================================================
   DATA
   ============================================================ */
// Category filter values: "All" or a stored category value, shown by label.
// The filter used to compare labels against a list that had drifted from the
// item labels ("Home Decor", "Kids & Baby"…), so several options matched
// nothing. Phones show "All" + the six popular categories, with the rest a
// search away ("More categories…").
const POPULAR_CATEGORIES = ["All", ...QUICK_PICK_VALUES];
const catFilterLabel = (v) => (v === "All" ? "All" : categoryLabel(v));
// The condition filter's options. Fixed, unlike the neighbourhood list, which
// is built from whoever is actually selling — these are the four values the
// backend enum can produce, in the order a buyer would rank them.
const conditions = ["All", ...Object.values(BUYER_ENUM_TO_CONDITION)];



const allItems = [
  {id:1,  t:"Sectional Sofa",              p:450, op:null, cond:"Used - Good",     cat:"Furniture",                seller:"Jane D.",               dist:"1.0 km", saves:14, img:"🛋",    layer:"drop",      status:"live",    ded:null,     sellerId:null , paymentMethod:"cash" },
  {id:2,  t:"iPhone 13 - 128GB",           p:320, op:null, cond:"Used - Like New", cat:"Electronics",              seller:"Mike T.",               dist:"2.0 km", saves:22, img:"📱",   layer:"drop",      status:"live",    ded:null,     sellerId:null , paymentMethod:"etransfer" },
  {id:3,  t:"Vintage Wooden Table",        p:120, op:null, cond:"Used - Good",     cat:"Furniture",                seller:"Alex K.",               dist:"1.0 km", saves:8,  img:"🪑",   layer:"drop",      status:"live",    ded:null,     sellerId:null , paymentMethod:"either" },
  {id:4,  t:"Kids Bicycle 16 inch",        p:30,  op:null, cond:"Used - Good",     cat:"Sports & Outdoor",         seller:"Tom R.",                dist:"0.3 km", saves:5,  img:"🚲",    layer:"drop",      status:"live",    ded:null,     sellerId:null , paymentMethod:"either" },
  {id:5,  t:"Dyson V8 Vacuum",             p:120, op:null, cond:"New",             cat:"Electronics",              seller:"Anna W.",               dist:"2.1 km", saves:18, img:"🧹",  layer:"drop",      status:"claimed", ded:null,     sellerId:null , paymentMethod:"cash" },
  {id:12, t:"Samsung Galaxy Tab A7",       p:65,  op:80,   cond:"Used - Fair",     cat:"Electronics",              seller:"Mike T.",               dist:"2.0 km", saves:4,  img:"📲",  layer:"shelf",          status:"live",    ded:null,     sellerId:null, days:10, priceDrop:true  , paymentMethod:"either" },
  {id:13, t:"Standing Desk",               p:140, op:175,  cond:"Used - Good",     cat:"Furniture",                seller:"David N.",              dist:"2.4 km", saves:11, img:"🖥",    layer:"shelf",          status:"live",    ded:null,     sellerId:null, days:12, priceDrop:true  , paymentMethod:"cash" },
  {id:14, t:"Winter Jacket - Mens L",      p:20,  op:null, cond:"Used - Like New", cat:"Clothing & Accessories",   seller:"Omar H.",               dist:"1.1 km", saves:5,  img:"🧥",    layer:"shelf",          status:"live",    ded:null,     sellerId:null, days:7,  priceDrop:false , paymentMethod:"etransfer" },
  {id:15, t:"Yoga Mat + Bands",            p:15,  op:null, cond:"New",             cat:"Fitness & Exercise Equipment",         seller:"Chloe D.",              dist:"0.6 km", saves:3,  img:"🧘",    layer:"shelf",          status:"live",    ded:null,     sellerId:null, days:5,  priceDrop:false , paymentMethod:"either" },
  {id:16, t:"Kitchen Utensils Box",        p:10,  op:null, cond:"Used - Good",     cat:"Appliances & Kitchen",     seller:"Raj P.",                dist:"0.9 km", saves:2,  img:"🍽",  layer:"shelf",          status:"live",    ded:null,     sellerId:null, days:3,  priceDrop:false , paymentMethod:"cash" },
  {id:101, t:"IKEA Malm Dresser (6-drawer)", p:150, op:null, cond:"Used - Good",     cat:"Furniture",                seller:"Jane D.",               dist:"1.8 km", saves:9,  img:"🗄️",   layer:"drop",      status:"live",    ded:null,     sellerId:null, paymentMethod:"cash",      fromPeek:true },
  {id:102, t:"Cuisinart Coffee Grinder",     p:35,  op:null, cond:"Used - Like New", cat:"Appliances & Kitchen",     seller:"Sarah L.",              dist:"0.6 km", saves:4,  img:"☕",    layer:"drop",      status:"live",    ded:null,     sellerId:null, paymentMethod:"etransfer", fromPeek:true },
  {id:104, t:"Kids Balance Bike",            p:30,  op:null, cond:"Used - Good",     cat:"Sports & Outdoor",         seller:"Tom R.",                dist:"0.8 km", saves:6,  img:"🚴",    layer:"drop",      status:"live",    ded:null,     sellerId:null, paymentMethod:"either",    fromPeek:true },
  {id:105, t:"Vintage Turntable",            p:220, op:null, cond:"Used - Good",     cat:"Electronics",              seller:"Alex K.",               dist:"3.2 km", saves:11, img:"🎵",    layer:"drop",      status:"live",    ded:null,     sellerId:null, paymentMethod:"cash",      fromPeek:true },
];

const previewSellers = [
  { name:"Jane D.",  hood:"Bridlewood",      cats:[{label:"Furniture",       count:2}, {label:"Home Décor",  count:1}],                 totalItems:3, note:"Moving into a smaller place."        },
  { name:"Anna W.",  hood:"Barrhaven East",  cats:[{label:"Appliances",      count:3}, {label:"Kitchen",     count:2}],                 totalItems:5, note:"Kitchen overhaul — lots to go."      },
  { name:"Tom R.",   hood:"Stonebridge",     cats:[{label:"Sports & Outdoor",count:1}],                                                 totalItems:1, note:"Kid outgrew the bike."                },
  { name:"Alex K.",  hood:"Half Moon Bay",   cats:[{label:"Furniture",       count:2}],                                                 totalItems:2, note:"Vintage pieces from my parents."     },
  { name:"Mike T.",  hood:"Barrhaven",       cats:[{label:"Electronics",     count:2}, {label:"Clothing",    count:1}],                 totalItems:3, note:"Upgraded my setup this year."        },
];

const sneakPeekItems = [
  { id: 101, t: "IKEA Malm Dresser (6-drawer)",     estPrice: 150, img: "\uD83D\uDDC4\uFE0F",  cat: "Furniture",       seller: "Jane D.",  hood: "Bridlewood",      dist: "1.8 km" },
  { id: 102, t: "Cuisinart Coffee Grinder",         estPrice: 35,  img: "\u2615",  cat: "Appliances & Kitchen",      seller: "Sarah L.", hood: "Barrhaven East",  dist: "0.6 km" },
  { id: 103, t: "Standing Desk (electric)",         estPrice: 180, img: "\uD83D\uDDA5\uFE0F",  cat: "Furniture",       seller: "Mike T.",  hood: "Barrhaven",       dist: "1.1 km" },
  { id: 104, t: "Kids Balance Bike",                estPrice: 30,  img: "\uD83D\uDEB4",  cat: "Kids & Baby",     seller: "Tom R.",   hood: "Stonebridge",     dist: "0.8 km" },
  { id: 105, t: "Vintage Turntable",                estPrice: 220, img: "\uD83C\uDFB5",  cat: "Electronics",     seller: "Alex K.",  hood: "Half Moon Bay",   dist: "3.2 km" },
  { id: 106, t: "KitchenAid Stand Mixer",           estPrice: 240, img: "\uD83E\uDDC1",  cat: "Appliances & Kitchen",      seller: "Anna W.",  hood: "Barrhaven East",  dist: "1.4 km" },
  { id: 107, t: "Mountain Bike (adult, M frame)",   estPrice: 280, img: "\uD83D\uDEB2",  cat: "Sports & Outdoor", seller: "Raj P.",   hood: "Barrhaven",       dist: "0.9 km" },
  { id: 108, t: "Leather Couch (3-seater)",         estPrice: 320, img: "\uD83D\uDECB\uFE0F",  cat: "Furniture",       seller: "Priya M.", hood: "Barrhaven South", dist: "1.5 km" },
];

// Every profile-initial avatar is the brand green (the Seller button's), with
// white initials. Call sites still pass the name; it no longer matters.
function avatarBg() {
  return C.green;
}


// Distinct sellers of a list of adapted items, for the Discover banners.
function uniqueSellers(items) {
  const byKey = new Map();
  for (const i of items) {
    const key = i.sellerId || (i.seller ? "name:" + i.seller : null);
    if (key && !byKey.has(key)) byKey.set(key, { id: key, name: i.seller, avatar: i.sellerAvatar || null });
  }
  return Array.from(byKey.values());
}

// The official Barrhaven neighbourhood names: the only values the Discover
// Neighbourhood filter offers (see hoods in the Discover view).
const OFFICIAL_HOOD_NAMES = new Set(BARRHAVEN_NEIGHBOURHOODS.map((n) => n.name));

/* ============================================================
   NEIGHBOURS SELLING NOW — the avatar row on the Discover hero
   ============================================================ */
// Every seller with something for sale right now: available Shelf items,
// items queued for the current Drop and, while it's live, live Drop items.
// GET /api/drop/sellers works this out on the server (the item feed is
// paginated, so the loaded items would miss sellers), de-duplicated by seller
// id, the signed-in viewer included like anyone else (so the total is the
// homepage's "Neighbours selling" for everyone), first lister first (by each
// seller's earliest available item). Refetched when the Drop's status changes
// (e.g. it opens), on a timer (every minute while live, every five minutes
// otherwise), when the tab comes back into view, and when the viewer's own
// claims move.
// null until the first answer, or if the server can't be reached: the row then
// stays hidden rather than showing invented neighbours.
// 40 is more than the widest row shows (about 20 at 1440px); the rest are
// counted in the "+N".
const SELLER_ROW_FETCH = 40;
function useActiveSellers(status) {
  const [summary, setSummary] = useState(null);
  const loadRef = useRef(null);
  useEffect(() => {
    let cancelled = false;
    const load = () => apiRequest("/api/drop/sellers?limit=" + SELLER_ROW_FETCH)
      .then((d) => {
        if (cancelled || !d || typeof d.total !== "number") return;
        // viewer: the signed-in seller's own entry (see SellerAvatarRow), null otherwise.
        setSummary({ total: d.total, sellers: Array.isArray(d.sellers) ? d.sellers : [], viewer: d.viewer && d.viewer.id ? d.viewer : null });
      })
      .catch(() => { /* keep what's shown */ });
    load();
    const id = setInterval(load, status === "LIVE" ? 60_000 : 5 * 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    loadRef.current = load;
    return () => { cancelled = true; clearInterval(id); document.removeEventListener("visibilitychange", onVisible); loadRef.current = null; };
  }, [status]);
  useSocketEvent("claim:new", () => loadRef.current?.());
  useSocketEvent("claim:updated", () => loadRef.current?.());
  return summary;
}

// ── The row's geometry ──────────────────────────────────────────────────────
// A 36px picture with a thin white edge (UserAvatar's ring, 1.5px): 39px
// across (it was 32). Neighbours overlap by 10px, so each new circle adds 29px.
const ROW_PIC = 36;
const ROW_EDGE = 1.5;
const ROW_D = ROW_PIC + 2 * ROW_EDGE;  // 39
const ROW_OVERLAP = 10;
const ROW_STEP = ROW_D - ROW_OVERLAP;  // 29
// The "+N" bubble: a circle the same size as the others (36px + the white
// edge), a pill when the number needs more room. Width as seen, edge included,
// estimated a little generously (8px a character + 9px padding each side).
const rowBubbleWidth = (more) => Math.max(ROW_D, 18 + 8 * ("+" + more).length + 2 * ROW_EDGE);

// How many circles fit in `avail` px with the "+N" bubble (tucked 10px under
// the last circle) when not everyone fits. Not a fixed count: it follows the
// space measured on screen.
function sellerRowFit(avail, total, loaded) {
  let n = Math.min(total, loaded);
  const width = (k) => ROW_D + (k - 1) * ROW_STEP + (total - k > 0 ? rowBubbleWidth(total - k) - ROW_OVERLAP : 0);
  while (n > 1 && width(n) > avail) n--;
  return Math.max(n, Math.min(1, loaded));
}

// One group, one label ("12 neighbours are selling right now"); the avatars
// inside are decorative. Nothing at all when nobody is selling.
//
// Spreads across the banner: on phones (under 640px) the whole width of its
// column; wider, its column up to the banner's halfway line, so it never
// reaches the countdown. The first listers come first (the server's order);
// whoever doesn't fit is counted in the "+N", which sits behind the last
// circle. No coloured outlines: a thin white edge keeps overlapping circles
// apart on any banner.
function SellerAvatarRow({ summary, label, pillBg }) {
  const ref = useRef(null);
  const [avail, setAvail] = useState(null);
  const hasRow = !!summary && summary.total > 0 && summary.sellers.length > 0;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const hero = el.closest(".dy-hero-bleed") || el.closest("section");
    const measure = () => {
      const r = el.getBoundingClientRect();
      let w = r.width;
      if (hero && window.innerWidth >= PHONE_HERO_MAX) {
        const h = hero.getBoundingClientRect();
        w = Math.min(w, h.left + h.width / 2 - r.left);
      }
      setAvail(Math.max(0, Math.floor(w)));
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) { ro.observe(el); if (hero) ro.observe(hero); }
    window.addEventListener("resize", measure);
    return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [hasRow]);
  if (!hasRow) return null;
  const count = avail === null ? 0 : sellerRowFit(avail, summary.total, summary.sellers.length);
  // A seller always sees themselves. If their place in the order (earliest
  // listers first) falls in the "+N", or past the list the API sent, their
  // avatar takes the last visible circle, just before "+N": everyone else
  // keeps their order, and "+N" still counts exactly the people not shown
  // (the one their avatar displaced, instead of them). Already among the
  // visible circles, they stay where they are.
  const viewer = summary.viewer || null;
  let shown = summary.sellers.slice(0, count);
  if (viewer && count > 0 && !shown.some((s) => s.id === viewer.id)) {
    shown = [...summary.sellers.filter((s) => s.id !== viewer.id).slice(0, count - 1), viewer];
  }
  const more = summary.total - shown.length;
  return (
    <div ref={ref} role="img" aria-label={label} style={{ width: "100%", height: ROW_D, display: "flex", alignItems: "center", flexWrap: "nowrap", overflow: "visible" }}>
      {shown.map((n, i) => (
        <UserAvatar key={n.id} avatar={n.avatar} name={n.name} size={ROW_PIC} decorative initialsBg={avatarBg(n.name)} fontFamily={F.head} fontSize={13}
          ring={{ width: ROW_EDGE, color: "#fff" }}
          // The ring takes no layout space, so the margins add it back: each
          // circle is ROW_D wide in the layout and overlaps the one before.
          style={{ margin: ROW_EDGE, marginLeft: i === 0 ? ROW_EDGE : ROW_EDGE - ROW_OVERLAP, zIndex: shown.length - i + 1, position: "relative", flexShrink: 0 }}/>
      ))}
      {shown.length > 0 && more > 0 && (
        <div aria-hidden="true" style={{
          minWidth: ROW_PIC, height: ROW_PIC, padding: "0 9px", boxSizing: "border-box", borderRadius: 999,
          background: pillBg, color: "#fff", boxShadow: "0 0 0 " + ROW_EDGE + "px #fff",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: F.head, fontSize: 12.5, fontWeight: 800, letterSpacing: "-0.01em", fontVariantNumeric: "tabular-nums",
          // Behind the last circle, which overlaps it.
          marginLeft: -ROW_OVERLAP + ROW_EDGE, position: "relative", zIndex: 1, flexShrink: 0,
        }}>
          +{more}
        </div>
      )}
    </div>
  );
}

// The group's label, worded for the state the hero is in.
function sellersLabel(total, mode, openDay) {
  const who = total === 1 ? "1 neighbour is" : total + " neighbours are";
  if (mode === "live") return who + " selling in the live Drop";
  if (mode === "preview") return who + " selling now or in " + openDay + "'s Drop";
  return who + " selling right now";
}

/* ============================================================
   GLOBAL STYLE
   ============================================================ */
// Viewport hook — used by TopBar, MobileBottomNav, and every view that has
// a mobile branch. 768px matches the seller dashboard breakpoint.
const MOBILE_BREAKPOINT = 768;
function useViewport() {
  const [width, setWidth] = useState(typeof window !== "undefined" ? window.innerWidth : 1280);
  useEffect(() => {
    if (typeof window === "undefined") return;
    let raf = null;
    const onResize = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setWidth(window.innerWidth));
    };
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("resize", onResize); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return { width, isMobile: width <= MOBILE_BREAKPOINT };
}

// `item.img` carries either a real photo URL (when adaptBuyerItem found
// item.photos[0]) OR a fallback category emoji like "🛋️". Every render site
// previously stuffed the value inside a <span style="font-size: 72px">,
// which silently broke when a URL landed there — buyers saw the URL text
// rendered as 72px characters. This helper detects URLs (http(s) or data
// images) and renders an <img>; everything else falls back to the emoji
// span using the size the caller asked for. Pass `emojiSize` matching the
// surrounding visual rhythm; img always fills its container.
function ItemImage({ src, emojiSize, imgStyle, spanStyle }) {
  const isUrl = typeof src === "string" && /^(https?:\/\/|data:image\/)/i.test(src);
  if (isUrl) {
    return (
      <img
        src={src}
        alt=""
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", ...(imgStyle || {}) }}
        onError={(e) => {
          // If the URL fails (S3 misconfig, removed file), hide the broken
          // image so it doesn't leak its alt text or default browser glyph.
          e.currentTarget.style.display = "none";
        }}
      />
    );
  }
  return (
    <span style={{ fontSize: emojiSize, lineHeight: 1, ...(spanStyle || {}) }}>
      {src || "📦"}
    </span>
  );
}

function GlobalStyle() {
  const css = "*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; } body { background: #F3F8F3; color: #0F360B; font-family: var(--font-instrument-sans), sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden; } ::selection { background: #E2EFE0; color: #2C6126; } button { font-family: inherit; } input, textarea { font-family: inherit; } @keyframes fadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } } @keyframes pulseGreen { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } } @keyframes pulseAmber { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } } @keyframes slideIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } } .fade-in { animation: fadeUp 0.55s cubic-bezier(0.25, 1, 0.5, 1) both; }   .preview-scroll::-webkit-scrollbar { height: 6px; } .preview-scroll::-webkit-scrollbar-track { background: #F4EFE6; border-radius: 3px; } .preview-scroll::-webkit-scrollbar-thumb { background: #D6CFC4; border-radius: 3px; } .chip-hover:hover { border-color: #60745D !important; } @keyframes pulseLive { 0% { transform: scale(1); opacity: 0.8; } 70% { transform: scale(2.2); opacity: 0; } 100% { transform: scale(2.2); opacity: 0; } } @keyframes aiShimmer { 0%, 100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } } @keyframes sellAiPulse { 0%, 100% { transform: scale(1); box-shadow: 0 4px 14px #7C3AED40; } 50% { transform: scale(1.05); box-shadow: 0 6px 20px #7C3AED60; } } @keyframes skel { 0% { background-position: -200px 0; } 100% { background-position: calc(200px + 100%) 0; } } @keyframes bump { 0% { transform: scale(1); } 30% { transform: scale(1.18); } 60% { transform: scale(0.95); } 100% { transform: scale(1); } } @keyframes spin { to { transform: rotate(360deg); } } .skel { background: linear-gradient(90deg, #F4EFE6 0%, #FAF6EE 50%, #F4EFE6 100%); background-size: 400px 100%; animation: skel 1.6s ease-in-out infinite; border-radius: 8px; } .skel-card { background: #FFFFFF; border-radius: 22px; overflow: hidden; border: 1px solid #E7E3DD; box-shadow: 0 1px 2px rgba(31, 29, 25, 0.03); } .bump { animation: bump 0.5s cubic-bezier(0.25, 1, 0.5, 1); } .dy-hero-bleed { width: 100vw; margin-left: calc(50% - 50vw); margin-right: calc(50% - 50vw); margin-top: -24px; padding: 26px 40px; border-radius: 0; } @media (max-width: 768px) { .dy-hero-bleed { margin-top: -16px; padding: 20px 20px; } }";
  // 100vw counts the vertical scrollbar, so the bleed overhangs the viewport
  // by its width. The clip goes on body, not on the dashboard wrapper: an
  // overflow value there would make that div a scroll container and break the
  // sticky TopBar and sticky filter rails inside it. body's overflow
  // propagates to the viewport instead, leaving sticky positioning alone.
  return (
    <>
      <style>{css}</style>
    </>
  );
}

/* ============================================================
   TOP BAR
   ============================================================ */
// Drop schedule: owned by lib/dropCycle.ts — DO NOT hardcode a day/hour here,
// and do not re-derive the window from the constants either. The boundaries
// are Toronto wall-clock, so they can only be resolved by the library. Checked
// against the real clock on an interval, so the UI flips on its own when the
// Drop opens and closes.
// `now` defaults to the real clock. The caller passes the DropCycle
// provider's clock instead, so the dev-only `?simulate=<ISO>` override
// reaches this dashboard too — without it, the band here stayed on whatever
// the real weekday said while the rest of the UI simulated, and the LIVE
// state could only be seen between Saturday 8am and Sunday 7pm.
function computeDropState(now = new Date()) {
  // The phase comes from getDropCycleInfo, which resolves the window on
  // Toronto wall-clock. This used to read `now.getDay()` / `now.getHours()`
  // off the BROWSER, which is the exact mistake lib/dropCycle.ts was rewritten
  // to remove: every viewer outside Eastern computed their own phase. From
  // IST the dashboard went "LIVE NOW" at Sat 08:00 local — 9.5 hours before
  // the Drop actually opened — and offered Claim buttons on items the API
  // still had as DRAFT.
  return getDropCycleInfo(now).phase === "LIVE" ? "live" : "between";
}

// Avatar with dropdown menu - the user's profile picture (photo, avatar or
// initials) and sign-out. Click outside (the invisible overlay) to close.
function UserMenu({ user, onSignout, onOpenSettings, dropState, round = false }) {
  const [open, setOpen] = useState(false);
  // The sign-out dialog hands focus back to whatever had it when it opened.
  // The menu item that opens it disappears with the menu, so focus moves to
  // the account button first and Esc / "Stay" land back there.
  const buttonRef = useRef(null);
  return (
    <div style={{ position: "relative" }}>
      <button
        ref={buttonRef}
        onClick={() => setOpen(o => !o)}
        title={user?.name || "Account"}
        aria-label={"Account menu" + (user?.name ? " for " + user.name : "")}
        aria-expanded={open}
        style={round ? {
          // Phone: a white 44px circle like the bell and Switch, the avatar
          // inside it with a thin white ring.
          width: 44, height: 44, borderRadius: "50%",
          display: "flex", alignItems: "center", justifyContent: "center",
          background: C.paper, border: "none", boxShadow: HEADER_ROUND_SHADOW,
          cursor: "pointer", padding: 0, overflow: "hidden", flexShrink: 0,
        } : {
          // The white band and green outline are the avatar's own ring (below),
          // drawn round the 34px picture; this button only holds it.
          width: 38, height: 38, borderRadius: "50%",
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "transparent", border: "none",
          cursor: "pointer", padding: 0,
        }}
      >
        {/* The buyer's own initials keep the Drop colours (Point 2): brown
            between Drops, green while one is live, like the active tab. A
            photo or avatar shows as-is. Updates the moment Settings saves. */}
        <UserAvatar
          avatar={user?.avatar}
          name={user?.name}
          size={round ? 38 : 34}
          decorative
          eager
          initialsBg={dropState === "live" ? C.green : C.amberDeep}
          fontFamily={F.head}
          fontSize={14}
          ring={round ? null : { gap: 2, gapColor: C.paper, width: 1.5, color: C.greenMist }}
        />
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 49 }}/>
          <div className="dy-rise" style={{
            position: "absolute", right: 0, top: "calc(100% + 10px)", zIndex: 50,
            minWidth: 240, borderRadius: 14, background: C.paper,
            border: "1px solid " + C.fawn, boxShadow: "0 12px 32px rgba(31, 29, 25, 0.12)",
            overflow: "hidden",
          }}>
            <div style={{ padding: "14px 16px", borderBottom: "1px solid " + C.fawn }}>
              <p style={{ fontFamily: F.head, fontSize: 14, fontWeight: 800, color: C.ink, marginBottom: 2 }}>
                {user?.name || "Guest"}
              </p>
              <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.mink, wordBreak: "break-all" }}>
                {user?.email || ""}
              </p>
            </div>
            <button
              onClick={() => { setOpen(false); onOpenSettings && onOpenSettings(); }}
              style={{
                width: "100%", display: "flex", alignItems: "center", gap: 10,
                padding: "12px 16px", border: "none", background: "transparent",
                cursor: "pointer", fontFamily: F.head, fontSize: 13, fontWeight: 700,
                color: C.ink, textAlign: "left",
                borderBottom: "1px solid " + C.fawn,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = C.greenMist; }}
              onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
            >
              <SettingsIcon size={14}/> Settings
            </button>
            <button
              onClick={() => { setOpen(false); buttonRef.current?.focus(); onSignout && onSignout(); }}
              style={{
                width: "100%", display: "flex", alignItems: "center", gap: 10,
                padding: "12px 16px", border: "none", background: "transparent",
                cursor: "pointer", fontFamily: F.head, fontSize: 13, fontWeight: 700,
                color: C.claret, textAlign: "left",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = C.claretMist; }}
              onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
            >
              <LogOut size={14}/> Sign out
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// "Switch to Seller": a solid pill in the Drop's colour (brand green while a
// Drop is live, brand brown between Drops, the same pair as the Discover
// search button), with a shop icon, white bold label and an arrow that
// slides on hover. White on green is 4.9:1 and on brown 5.1:1 (AA).
// `unread` = seller-side conversations with unread messages, so a message to
// the side you aren't looking at still shows: an envelope tag on the pill's
// top-right corner, white so it reads against the solid fill.
// Phones under 640px: the bell, Switch and account buttons are three equal
// 44px circles with one soft shadow (the client's mockup), and Switch is
// icon-only. The bell's size comes from .dy-buyer-actions in globals.css.
// `compact` (640–1,099px) is the same icon-only circle: 40px on tablets,
// 36px at 640–768px to match the bell there.
const HEADER_ROUND_SHADOW = "0 4px 14px -6px rgba(15, 54, 11, 0.30), 0 0 0 1px rgba(15, 54, 11, 0.06)";

// Visually hidden but focusable and read by screen readers: the claim
// dialog's native radios (the drawn circles are the visible part) and text
// only meant to be heard.
const SR_ONLY_INPUT = { position: "absolute", width: 1, height: 1, margin: -1, padding: 0, border: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", opacity: 0 };

// Why an amount field's action is disabled ("Enter an amount"), under or beside
// the field. A polite live region, so it's announced when it appears; the
// field and the disabled button point at it with aria-describedby. Always
// rendered (empty when there's nothing to say) so the live region exists
// before its text does.
function AmountHint({ id, problem, style = null }) {
  return (
    <span id={id} role="status" aria-live="polite" style={problem
      ? { fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink, ...style }
      // Empty: no space taken, but still in the accessibility tree so the
      // live region is there when its text arrives.
      : { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>
      {problem || ""}
    </span>
  );
}

function SwitchToSellerButton({ onClick, compact = false, unread = 0, round = false, live = false, small = false }) {
  const [hover, setHover] = useState(false);
  const fill = live ? C.green : C.amberDeep;
  const tagText = live ? C.greenDeep : C.amberDeep;
  const iconOnly = compact || round;
  const unreadLabel = unread > 0 ? `, ${unread} unread seller conversation${unread === 1 ? "" : "s"}` : "";
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      aria-label={iconOnly || unread > 0 ? "Switch to Seller" + unreadLabel : undefined}
      title={iconOnly || unread > 0 ? "Switch to Seller" + unreadLabel : undefined}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        gap: 8,
        ...(iconOnly
          ? { width: round ? 44 : small ? 36 : 40, height: round ? 44 : small ? 36 : 40, padding: 0 }
          : { height: 40, padding: "0 16px 0 14px" }),
        borderRadius: 999,
        border: "none",
        background: fill,
        filter: hover ? "brightness(0.9)" : "none",
        cursor: "pointer",
        fontFamily: F.head,
        fontSize: 13,
        fontWeight: 800,
        color: "#fff",
        whiteSpace: "nowrap",
        boxShadow: round ? HEADER_ROUND_SHADOW : "0 4px 12px " + fill + "40",
        transition: "filter 180ms ease, background-color 200ms ease, box-shadow 200ms ease",
      }}
    >
      <Store size={iconOnly ? 18 : 16} strokeWidth={2.3} aria-hidden="true"/>
      {!iconOnly && <span style={{ letterSpacing: "0.01em" }}>Switch to Seller</span>}
      {!iconOnly && (
        <ArrowRight
          size={15}
          strokeWidth={2.6}
          aria-hidden="true"
          style={{ transform: hover ? "translateX(3px)" : "translateX(0)", transition: "transform 200ms ease" }}
        />
      )}
      {unread > 0 && (
        <span aria-hidden="true" style={{
          position: "absolute", top: -7, right: -7,
          display: "inline-flex", alignItems: "center", gap: 3,
          padding: "2px 6px", borderRadius: 999,
          background: C.paper, color: tagText,
          boxShadow: "0 0 0 1.5px " + fill + ", 0 0 0 3.5px " + C.page,
          fontFamily: F.head, fontSize: 10, fontWeight: 800, lineHeight: 1.2,
          pointerEvents: "none",
        }}>
          <Mail size={11} strokeWidth={2.4}/>
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </button>
  );
}

// Mobile primary nav — fixed to the bottom of the viewport, replaces the
// top-bar nav row on small screens. 5 tabs with badges for saved/claims/
// unread. Active tile picks up the drop-state palette (amber between Drops,
// green during a live Drop) for a subtle weekend cue.
function MobileBottomNav({ page, setPage, savedCount, claimsCount, unreadCount = 0, onReset, dropState }) {
  const accent = dropState === "between" ? C.amber : C.green;
  const accentMist = dropState === "between" ? C.amberMist : C.greenMist;
  // The count badges: white on C.amber was 2.2:1, so between Drops they use
  // C.amberDeep (5.1:1); live, C.green (4.9:1).
  const badgeFill = dropState === "between" ? C.amberDeep : C.green;
  const navItems = [
    { id: "discover", label: "Discover", icon: Compass },
    { id: "saved",    label: "Saved",    icon: Heart,         badge: savedCount  > 0 ? savedCount  : null },
    { id: "claims",   label: "Claims",   icon: ShoppingBag,   badge: claimsCount > 0 ? claimsCount : null },
    { id: "messages", label: "Messages", icon: MessageSquare, badge: unreadCount > 0 ? unreadCount : null },
    { id: "history",  label: "You",      icon: User },
  ];
  return (
    <nav role="navigation" aria-label="Primary" className="dy-mobile-bottom-nav" style={{
      position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 60,
      background: "rgba(255, 255, 255, 0.96)",
      backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
      borderTop: "1px solid " + C.fawn,
      boxShadow: "0 -2px 16px rgba(31, 29, 25, 0.05)",
      paddingBottom: "env(safe-area-inset-bottom, 0)",
    }}>
      <div style={{ display: "flex", alignItems: "stretch", justifyContent: "space-around", maxWidth: 600, margin: "0 auto" }}>
        {navItems.map(item => {
          const active = page === item.id;
          const Ic = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => { onReset && onReset(); setPage(item.id); }}
              // The count is drawn as a bare number; say what it counts.
              aria-label={item.id === "messages" && item.badge ? item.label + ", " + item.badge + " unread conversation" + (item.badge === 1 ? "" : "s") : item.label}
              aria-current={active ? "page" : undefined}
              style={{
                position: "relative",
                flex: 1, minWidth: 0,
                display: "flex", flexDirection: "column", alignItems: "center", gap: 3,
                padding: "10px 4px 8px",
                border: "none", background: "transparent", cursor: "pointer",
                color: active ? accent : C.ash,
                transition: "color 150ms",
              }}
            >
              {active && (
                <span aria-hidden="true" style={{
                  position: "absolute", top: 6, left: "50%", transform: "translateX(-50%)",
                  width: 48, height: 32, borderRadius: 999,
                  background: accentMist,
                  border: "1px solid " + accent + "20",
                }}/>
              )}
              <span style={{ position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center", transform: active ? "scale(1.05)" : "scale(1)" }}>
                <Ic size={22} strokeWidth={active ? 2.4 : 2}/>
                {item.badge != null && (
                  <span style={{ position: "absolute", top: -4, right: -10, minWidth: 16, height: 16, padding: "0 4px", borderRadius: 999, background: badgeFill, color: "#fff", fontFamily: F.head, fontSize: 9, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", border: "1.5px solid " + C.page }}>
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                )}
              </span>
              <span style={{ position: "relative", fontFamily: F.head, fontSize: 10, fontWeight: active ? 800 : 600, letterSpacing: active ? "-0.005em" : "0.02em", whiteSpace: "nowrap" }}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// The active tab is underlined, never filled, in both Drop states (the
// client's header). Its colour follows the Drop: brown between Drops, green
// while one is live, the same split as the bell, the Switch pill and the
// search button. Label contrast on the page: green 4.6:1, brown 4.8:1 (AA).
function TopBar({ page, setPage, savedCount, claimsCount, messagesUnread = 0, otherUnread = 0, onSwitchRole, onReset, user, onSignout, dropState }) {
  const activeColor = dropState === "live" ? C.green : C.amberDeep;
  const { isMobile, width } = useViewport();
  const roundButtons = width < PHONE_HERO_MAX;
  // Tablet widths (769–1,099px): the full header needs ~1,010px (logo 153,
  // five tabs 452, bell + Switch to Seller + avatar 294, plus gutters), so at
  // 769 it ran 57px off the side and squeezed the logo to nothing. Here the
  // logo keeps its size (a bit smaller), tabs and gutters tighten, and Switch
  // to Seller becomes the icon-only button phones use (same name, tooltip).
  const tablet = !isMobile && width < 1100;
  // Small decorative icons before the tab labels (the client's header). The
  // four icons take ~88px. From 900px the compact tablet layout has ~230px
  // to spare around the tabs, so they show; at 769–899 it has as little as
  // 120px, which two-digit Saved/Claims counts already need, so they hide.
  // The label stays each tab's accessible name.
  const tabIcons = !tablet || width >= 900;
  // 1,100–1,199px: the full Switch pill and the tab icons need ~70px more
  // than the roomy desktop spacing leaves when Saved and Claims both show
  // two-digit counts (History slid under the bell), so tabs and gaps tighten.
  const snug = !tablet && width < 1200;
  const navItems = [
    { id:"discover", label:"Discover" },
    { id:"saved",    label:"Saved",    icon: Bookmark,      badge: savedCount  > 0 ? savedCount  : null },
    { id:"claims",   label:"Claims",   icon: ShoppingBag,   badge: claimsCount > 0 ? claimsCount : null },
    // Messages carries the green envelope tag below instead of the neutral
    // fawn counter: unread messages need action, a saved count doesn't.
    { id:"messages", label:"Messages", icon: MessageCircle, envelope: messagesUnread > 0 ? messagesUnread : null },
    { id:"history",  label:"History",  icon: HistoryIcon },
  ];
  return (
    <header style={{ borderBottom: "1px solid " + C.fawn, background: C.page, position: "sticky", top: 0, zIndex: Z.header }}>
      <div style={{ maxWidth: 1280, margin: "0 auto", padding: isMobile ? "10px 16px" : tablet ? "14px 20px" : "14px 32px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: isMobile ? 10 : tablet ? 12 : snug ? 16 : 24 }}>
        <Link href="/" style={{ display: "block", border: "none", background: "transparent", cursor: "pointer", padding: 0, textDecoration: "none", ...(roundButtons ? { flex: "0 1 129px", minWidth: 0 } : isMobile ? {} : { flexShrink: 0 }) }}>
          {/* Sizes are for the trimmed asset, whose artwork fills ~94% of the
              box. Logo_1.png was 54% whitespace, so its 44px box only drew a
              ~20px mark — which is why the logo looked small next to the nav. */}
          {/* With the round buttons on a 320px phone there isn't room for the
              full 129px, so the logo scales down whole rather than squashing. */}
          <img src={LOGO_SRC} alt="DropYard" style={roundButtons ? { width: "100%", maxWidth: 129, height: "auto", display: "block" } : { height: isMobile || tablet ? 32 : 38, width: "auto", display: "block" }}/>
        </Link>

        {/* Desktop primary nav — replaced by MobileBottomNav on small screens. */}
        {!isMobile && (
          <nav style={{ display: "flex", alignItems: "center", gap: tablet ? 0 : snug ? 2 : 4, minWidth: 0 }}>
            {navItems.map(item => {
              const active = page === item.id;
              // Same padding active or not, so the underline never shifts
              // the tabs around it.
              return (
                <button key={item.id} aria-current={active ? "page" : undefined} onClick={() => { onReset && onReset(); setPage(item.id); }} style={{
                  position: "relative",
                  display: "flex", alignItems: "center", gap: 7,
                  // 8px under 880: room for two-digit Saved/Claims counts at 769.
                  padding: tablet ? (width < 880 ? "9px 8px" : "9px 10px") : snug ? "9px 11px" : "9px 16px",
                  border: "none", borderRadius: 999,
                  background: "transparent",
                  color: active ? activeColor : C.mink,
                  fontSize: tablet ? 14 : 15, fontWeight: active ? 800 : 600, whiteSpace: "nowrap",
                  cursor: "pointer", fontFamily: F.head,
                  transition: "color 200ms, background-color 200ms",
                }}>
                  {tabIcons && item.icon && <item.icon size={16} strokeWidth={active ? 2.4 : 2.1} aria-hidden="true" style={{ flexShrink: 0, marginRight: -1 }}/>}
                  {item.label}
                  {/* Unread conversations — the buyer's counterpart of the
                      seller sidebar's envelope tag (same green, icon and
                      count, same server-backed unreadCount). Pinned to the
                      tab's top-right corner rather than inline, so a message
                      arriving doesn't widen the tab and nudge the others. */}
                  {item.envelope && (
                    <span
                      role="img"
                      aria-label={item.envelope + " unread conversation" + (item.envelope === 1 ? "" : "s")}
                      title={item.envelope + " unread conversation" + (item.envelope === 1 ? "" : "s")}
                      style={{
                        position: "absolute", top: -7, right: -9,
                        display: "inline-flex", alignItems: "center", gap: 3,
                        padding: "2px 6px", borderRadius: 999,
                        background: C.green, color: "#fff",
                        boxShadow: "0 0 0 2px " + C.page,
                        fontFamily: F.head, fontSize: 10, fontWeight: 800, lineHeight: 1.2,
                        pointerEvents: "none",
                      }}
                    >
                      <Mail size={11} strokeWidth={2.4} aria-hidden="true"/>
                      {item.envelope > 99 ? "99+" : item.envelope}
                    </span>
                  )}
                  {item.badge && (
                    // The bell's fill, text and edge (HEADER_BADGE), selected or not:
                    // the old fawn chip was 1.1:1 against the header.
                    <span style={{ fontSize: 11, fontWeight: 800, padding: "0 7px", borderRadius: 20, background: HEADER_BADGE[dropState === "live" ? "live" : "between"].bg, color: HEADER_BADGE[dropState === "live" ? "live" : "between"].text, border: "1px solid " + HEADER_BADGE[dropState === "live" ? "live" : "between"].border }}>{item.badge}</span>
                  )}
                  {active && (
                    <span aria-hidden="true" style={{ position: "absolute", left: tablet || snug ? 8 : 12, right: tablet || snug ? 8 : 12, bottom: 0, height: 3, borderRadius: "3px 3px 0 0", background: activeColor }}/>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {/* --dy-bell-ring: the gap ring around the bell's red badge, in the
            header's own background colour. */}
        <div className={roundButtons ? "dy-buyer-actions" : undefined} style={{ display: "flex", alignItems: "center", flexShrink: 0, gap: roundButtons ? (width < 360 ? 7 : 10) : isMobile ? 6 : tablet ? 8 : 12, "--dy-bell-ring": C.page }}>
          {/* Thin divider between the tabs and this group (desktop and tablet,
              where the tabs show). */}
          {!isMobile && <span aria-hidden="true" style={{ width: 1, height: 28, background: C.fawn, flexShrink: 0, marginRight: tablet || snug ? 0 : 4 }}/>}
          {/* Everything waiting on BOTH sides: unread conversations and claim,
              offer, pickup and question events. See NotificationBell. Its
              circle follows the Drop: pale green live, pale amber between. */}
          <NotificationBell tone={dropState === "live" ? "live" : "between"}/>
          {/* Switch-to-Seller pill. Icon-only below 1,100px so it fits beside
             the tabs (tablet) or the logo and avatar (phones). */}
          <SwitchToSellerButton onClick={() => onSwitchRole && onSwitchRole()} compact={isMobile || tablet} round={roundButtons} unread={otherUnread} live={dropState === "live"} small={isMobile && !roundButtons}/>
          <UserMenu user={user} onSignout={onSignout} onOpenSettings={() => { onReset && onReset(); setPage("settings"); }} dropState={dropState} round={roundButtons}/>
        </div>
      </div>
    </header>
  );
}

/* ============================================================
   PAGE BAR — shared header for Saved / Claims / Messages / History

   Replaces PageTitle, which stacked an uppercase eyebrow, a 38px
   h1, a subtitle and a 56px icon tile above every one of these
   pages. The redesign drops all four: the tab you're on already
   names the page, so the h1 repeated it, and the icon tile
   repeated the icon in the nav. What's left is the back pill and
   a count chip on the right.

   The h1 survives as screen-reader-only text. A page with no
   heading at all is hostile to anyone navigating by headings, and
   nothing in the design depends on it being visible.
   ============================================================ */
function PageBar({ title, chip, chipIcon: ChipIcon, chipTone = "green", onBack }) {
  const { isMobile } = useViewport();
  const tone = chipTone === "amber"
    ? { bg: C.amberMist, fg: C.amberDeep, ring: C.amber + "33" }
    : { bg: C.greenMist, fg: C.greenDeep, ring: C.green + "2E" };
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", rowGap: 10, marginBottom: isMobile ? 16 : 22 }}>
      <h1 style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0,0,0,0)", whiteSpace: "nowrap", border: 0 }}>{title}</h1>
      {onBack ? (
        <button
          onClick={onBack}
          style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: isMobile ? "9px 16px" : "11px 20px", borderRadius: 999, border: "1px solid " + C.fawn, background: C.paper, cursor: "pointer", fontFamily: F.head, fontSize: isMobile ? 13 : 15, fontWeight: 700, color: C.ink, boxShadow: "0 1px 2px rgba(31,29,25,0.04)" }}
          onMouseEnter={(e) => { e.currentTarget.style.background = C.sand; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = C.paper; }}
        >
          <ArrowLeft size={isMobile ? 15 : 17} strokeWidth={2.2}/>
          Back to Discover
          {/* Decorative, not a second control — the pill it sits in is the
              only thing clickable here. It's the shape of the grid this
              button goes back to. */}
          <GridGlyph/>
        </button>
      ) : <span/>}
      {chip && (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: isMobile ? "8px 14px" : "9px 18px", borderRadius: 999, background: tone.bg, border: "1px solid " + tone.ring, fontFamily: F.head, fontSize: isMobile ? 12 : 14, fontWeight: 700, color: tone.fg, whiteSpace: "nowrap" }}>
          {ChipIcon && <ChipIcon size={isMobile ? 13 : 15} strokeWidth={2.2}/>}
          {chip}
        </span>
      )}
    </div>
  );
}

// Summary tile for the Claims and History stat rows. Desktop: icon beside the
// figure. Phones: the tiles are half the screen wide, and an icon beside the
// figure left the label ~50px, so single words like "Completed" ran out of
// the tile — there the icon sits above the figure instead.
//   stat: { label, value, icon, color, bg, sub?, urgent? }
function StatTile({ stat, index = 0 }) {
  const { isMobile } = useViewport();
  return <SharedStatTile stat={stat} index={index} isMobile={isMobile}/>;
}

// 3×3 dot grid drawn inline — lucide has no 9-dot icon at this weight, and
// LayoutGrid's four fat squares read as a view-mode toggle rather than the
// item grid.
function GridGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
      {[1, 6.5, 12].map((cy) => [1, 6.5, 12].map((cx) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.3" fill={C.amber}/>
      )))}
    </svg>
  );
}

/* ============================================================
   HILLS BACKDROP
   The neighbourhood the whole product is about, drawn once at the
   bottom of the viewport. Fixed rather than page-bottom so a short
   page (an empty Saved tab) and a long one (History) both sit on
   the same horizon instead of the art sliding up into the content.

   aria-hidden + pointerEvents:none — it is decoration and must
   never swallow a click meant for the content above it.
   ============================================================ */
function HillsBackdrop() {
  return (
    <div
      aria-hidden="true"
      style={{ position: "fixed", left: 0, right: 0, bottom: 0, pointerEvents: "none", zIndex: 0 }}
    >
      {/* No fixed height and no `slice`. The band used to be a clamped height
          with preserveAspectRatio="xMidYMax slice", which crops whichever axis
          overflows — on a wide desktop that ate the top of the village and cut
          the houses in half. Here `width: 100%` + `height: auto` lets the
          viewBox's own 1440:190 ratio set the height, so the artwork is always
          drawn whole, full-bleed, at any viewport width. */}
      <svg viewBox="0 0 1440 190" preserveAspectRatio="xMidYMax meet" style={{ width: "100%", height: "auto", display: "block" }}>
        {/* Back ridge — the village stands on this one */}
        <path d="M0 112 C 180 92, 360 124, 540 120 C 740 115, 880 74, 1060 80 C 1220 86, 1340 112, 1440 104 L1440 190 L0 190 Z" fill="#EDF4E6"/>
        {/* Village spans x 941–1424, which keeps the rightmost cottage 16
            units clear of the viewBox edge. An SVG clips to its viewport, so
            anything past x=1440 would have its wall sliced flat against the
            screen edge. */}
        <g fill="#DCE9CF">
          {/* left cottage */}
          <path d="M1008 96 L1044 72 L1080 96 L1080 122 L1008 122 Z"/>
          <rect x="1036" y="104" width="13" height="18" rx="2" fill="#F5F9F0"/>
          {/* tall house — the centrepiece, two storeys */}
          <path d="M1206 80 L1264 46 L1322 80 L1322 122 L1206 122 Z"/>
          <rect x="1226" y="88" width="15" height="14" rx="2" fill="#F5F9F0"/>
          <rect x="1256" y="88" width="15" height="14" rx="2" fill="#F5F9F0"/>
          <rect x="1286" y="88" width="15" height="14" rx="2" fill="#F5F9F0"/>
          <rect x="1226" y="108" width="15" height="14" rx="2" fill="#F5F9F0"/>
          <rect x="1286" y="108" width="15" height="14" rx="2" fill="#F5F9F0"/>
          <rect x="1256" y="106" width="15" height="16" rx="2" fill="#F5F9F0"/>
          {/* right cottage */}
          <path d="M1360 98 L1392 76 L1424 98 L1424 122 L1360 122 Z"/>
          <rect x="1386" y="106" width="12" height="16" rx="2" fill="#F5F9F0"/>
          {/* trees */}
          <circle cx="960" cy="96" r="19"/>
          <rect x="956" y="106" width="7" height="20" rx="3"/>
          <circle cx="1116" cy="92" r="15"/>
          <rect x="1113" y="100" width="6" height="24" rx="3"/>
          <circle cx="1158" cy="101" r="22"/>
          <rect x="1154" y="114" width="7" height="14" rx="3"/>
          <circle cx="1342" cy="100" r="14"/>
          <rect x="1339" y="108" width="6" height="18" rx="3"/>
        </g>
        {/* Front ridge — sits lower than the village baseline so it frames the
            houses rather than swallowing them */}
        <path d="M0 150 C 170 132, 330 158, 520 154 C 700 150, 860 126, 1040 132 C 1200 138, 1330 156, 1440 148 L1440 190 L0 190 Z" fill="#E2EDD6"/>
      </svg>
    </div>
  );
}

/* ============================================================
   PHONE DROP HERO — the top of Discover on phones (under 640px)
   The client's mockup: photo on the right under a cream wash that is solid
   where the text sits, so the copy always reads on cream; status pill,
   headline, body; then a cream countdown card overlapping the bottom of the
   photo, with the open (or close) moment and the action under the digits.
   Both bands render it on phones and keep their own content; tablets and
   desktops keep the bands' wide layouts.
   ============================================================ */
const PHONE_HERO_MAX = 640;
const HERO_CREAM = "#FFF6E8";
const HERO_CARD = "#FFF9F0";
// Body copy: 8.4:1 on the cream (CARD.muted was 4.2:1 even on solid cream,
// and ~1:1 where the photo showed through).
const HERO_TEXT = "#454A52";
// "Drop opens in": 6.6:1 on the card.
const HERO_LABEL = "#555A62";
// The wash: solid cream across the left 42%, then never thinner than 74%
// cream, so even the photo's darkest pixel under the right end of a line
// keeps HERO_TEXT above 4.5:1. Measured on the real pixels in testing.
const HERO_WASH = "linear-gradient(90deg, " + HERO_CREAM + " 0%, " + HERO_CREAM + " 42%, rgba(255, 246, 232, 0.86) 66%, rgba(255, 246, 232, 0.74) 100%)";

function countdownParts(totalSec) {
  return [
    { unit: "d", word: "day",    value: Math.floor(totalSec / 86400) },
    { unit: "h", word: "hour",   value: Math.floor((totalSec % 86400) / 3600) },
    { unit: "m", word: "minute", value: Math.floor((totalSec % 3600) / 60) },
    { unit: "s", word: "second", value: totalSec % 60 },
  ];
}

// totalSec: null until the schedule is known (shown as "--").
// The live hero's sentence, on phones and desktop: "21 items live in
// Barrhaven until Sunday at 7 PM. No rush to be first: sellers choose from
// every claim." The count is the server's (liveStats), the day and time the
// Drop record's end, in Toronto time. True to the claim rules: every claim,
// at the listed price too, waits for the seller to accept it (PROPOSED), and
// the seller can choose any of them.
function LiveHeroSentence({ count, day, time, countColor }) {
  const rule = "No rush to be first: sellers choose from every claim.";
  if (count === null) return <>Items are live in Barrhaven until {day} at {time}. {rule}</>;
  if (count === 0) return <>Nothing is claimable in this Drop right now — new items show up here the moment a neighbour posts one. The window closes {day} at {time}.</>;
  return <><b style={{ color: countColor, fontWeight: 800 }}>{count} item{count === 1 ? "" : "s"}</b> live in Barrhaven until {day} at {time}. {rule}</>;
}

// pillNode / card / bodyStyle: the between-Drops hero passes the kraft chip
// and sign (KraftChip, KraftSign) and the client's sub-text size; without
// them (the live hero) it renders its own pill and countdown card.
function PhoneDropHero({ live = false, photo, pill, headline, body, avatars = null, cardLabel, totalSec, when, action = null, pillNode = null, card = null, bodyStyle = null }) {
  const parts = totalSec == null ? null : countdownParts(totalSec);
  // Screen readers get the countdown to the minute, as plain text that is not
  // a live region: it reads when reached, and never announces the ticking.
  const spoken = parts
    ? cardLabel + " " + parts.slice(0, 3).filter((p, i) => p.value > 0 || i === 2).map((p) => p.value + " " + p.word + (p.value === 1 ? "" : "s")).join(", ")
    : cardLabel;
  const accent = live ? C.green : C.amberDeep;
  return (
    // dy-hero-bleed: full width, flush under the top bar (see AnticipationBand).
    <section className="fade-in dy-hero-bleed" style={{
      background: HERO_CREAM,
      marginBottom: 20,
      position: "relative",
      overflow: "hidden",
      paddingBottom: 24,
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a packaged backdrop, like the bands' own */}
      <img src={photo} alt="" aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "72% 35%" }}/>
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: HERO_WASH }}/>

      <div style={{ position: "relative" }}>
        {/* Status pill. Live: solid green with a pulsing dot (white, 4.9:1).
            Between Drops: the client's pale green "NEXT LIVE DROP" pill with a
            calendar (greenDeep on greenMist, 6.2:1), as on wider screens. */}
        {pillNode ? pillNode : live ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 14px 6px 11px", borderRadius: 999, background: accent, boxShadow: "0 2px 10px " + accent + "40" }}>
            <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: "#fff", flexShrink: 0, animation: "pulseGreen 1.6s ease-in-out infinite" }}/>
            <span style={{ fontFamily: F.head, fontSize: 13, fontWeight: 800, color: "#fff", letterSpacing: "0.06em", textTransform: "uppercase" }}>{pill}</span>
          </span>
        ) : (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 14px 6px 11px", borderRadius: 999, background: C.greenMist, boxShadow: "inset 0 0 0 1px " + C.green + "30" }}>
            <CalendarDays size={15} strokeWidth={2.4} style={{ color: C.greenDeep, flexShrink: 0 }} aria-hidden="true"/>
            <span style={{ fontFamily: F.head, fontSize: 13, fontWeight: 800, color: C.greenDeep, letterSpacing: "0.06em", textTransform: "uppercase" }}>{pill}</span>
          </span>
        )}

        <h1 style={{ fontFamily: F.head, fontSize: "clamp(25px, 7.4vw, 32px)", fontWeight: 800, color: CARD.ink, letterSpacing: "-0.025em", lineHeight: 1.14, marginTop: 14, overflowWrap: "anywhere" }}>
          {headline}
        </h1>

        <p className={bodyStyle ? "dy-kraft-sub" : undefined} style={{ fontFamily: F.body, fontSize: 15, fontWeight: 450, color: HERO_TEXT, lineHeight: 1.55, marginTop: 12, ...bodyStyle }}>
          {body}
        </p>

        {avatars && <div style={{ marginTop: 12 }}>{avatars}</div>}

        {/* Countdown card (or the between-Drops kraft sign) */}
        {card ? <div style={{ marginTop: 22 }}>{card}</div> : <div style={{
          marginTop: 22,
          background: HERO_CARD,
          borderRadius: 28,
          padding: "18px 18px 16px",
          border: "1px solid rgba(163, 92, 0, 0.10)",
          boxShadow: "0 18px 36px -20px rgba(120, 72, 0, 0.45), 0 2px 6px rgba(120, 72, 0, 0.06)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {/* Live: white clock on green. Between Drops: the client's brown
                clock on a pale cream circle (4.1:1; icons need 3:1). */}
            <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: "50%", background: live ? accent : C.amberSoft, boxShadow: live ? "none" : "inset 0 0 0 1px " + C.amberDeep + "26", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Clock size={20} strokeWidth={2.4} style={{ color: live ? "#fff" : C.amberDeep }}/>
            </span>
            <span aria-hidden="true" style={{ fontFamily: F.head, fontSize: 16, fontWeight: 500, color: HERO_LABEL }}>{cardLabel}</span>
            <span style={visuallyHiddenStyle}>{spoken}</span>
          </div>

          {/* Digits: four equal cells with hairlines between. The size follows
              the card's width (cqi), so the row fits every phone; tabular
              figures and a fixed minimum width keep it from shifting as it
              ticks. With very large text it wraps to two rows. */}
          <div aria-hidden="true" style={{ containerType: "inline-size", marginTop: 14 }}>
            <div style={{ display: "flex", flexWrap: "wrap", rowGap: 8, fontSize: "clamp(22px, 10.5cqi, 42px)" }}>
              {(parts || countdownParts(0)).map((p, i) => (
                <div key={p.unit} data-cd-unit="" style={{
                  flex: "1 1 0", minWidth: "fit-content",
                  display: "flex", alignItems: "baseline", justifyContent: "center", gap: "0.08em",
                  padding: "0 0.1em",
                  borderLeft: i > 0 ? "1px solid rgba(163, 92, 0, 0.18)" : "none",
                }}>
                  <span style={{ fontFamily: F.head, fontSize: "1em", fontWeight: 800, color: CARD.ink, letterSpacing: "-0.02em", lineHeight: 1.05, fontVariantNumeric: "tabular-nums", display: "inline-block", minWidth: (i === 0 && parts && p.value > 9 ? String(p.value).length : i === 0 ? 1 : 2) + "ch", textAlign: "center" }}>
                    {parts ? (i === 0 ? p.value : String(p.value).padStart(2, "0")) : "--"}
                  </span>
                  {/* amberDeep, not amber: 4.9:1 on the card (amber was 2.1:1). */}
                  <span style={{ fontFamily: F.head, fontSize: "0.46em", fontWeight: 700, color: C.amberDeep }}>{p.unit}</span>
                </div>
              ))}
            </div>
          </div>

          <div aria-hidden="true" style={{ height: 1, background: "rgba(163, 92, 0, 0.14)", margin: "16px 0 14px" }}/>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span style={{ fontFamily: F.head, fontSize: 17, fontWeight: 800, color: C.greenDeep, letterSpacing: "-0.01em" }}>{when}</span>
            {action}
          </div>
        </div>}
      </div>
    </section>
  );
}

// The Remind me control on the phone card: a brown pill, or a quiet
// "Reminders enabled" pill once they're on (it still opens the settings).
function PhoneRemindButton({ reminded, onClick }) {
  return (
    <button onClick={onClick} aria-haspopup="dialog" style={{
      flex: "1 1 auto", minHeight: 48,
      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
      padding: "12px 20px", borderRadius: 999, border: "none",
      background: reminded ? C.paper : C.amberDeep,
      color: reminded ? C.amberDeep : "#fff",
      fontFamily: F.head, fontSize: 16, fontWeight: 800, whiteSpace: "nowrap",
      cursor: "pointer",
      boxShadow: reminded ? "inset 0 0 0 1.5px " + C.amberDeep + "55" : "0 2px 0 #7A4500, 0 8px 18px -10px " + C.amberDeep,
    }}>
      {reminded ? <><Check size={18} aria-hidden="true"/> Reminders enabled</> : <><Bell size={18} aria-hidden="true"/> Remind me</>}
    </button>
  );
}

const visuallyHiddenStyle = { position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0 };

/* ============================================================
   KRAFT SIGN — the Discover hero between Drops (client redesign)
   The two-part chip ("NOVEMBER 28 · NEXT LIVE DROP") and the countdown as
   a cardboard yard-sale sign: "Drop opens in" handwritten, the time left on
   three price stickers, when the doors open, and "Remind me" as a hanging
   price tag. Styles: .dy-kraft-* in globals.css (tape and the tag's hole are
   pseudo-elements; under 900px the board wraps, untilted).
   The numbers come from the Drop record (useDropSchedule, Toronto time).
   Stickers are decorative for screen readers; they get one sentence instead,
   which only changes once a minute (it is not a live region).
   ============================================================ */
function KraftChip({ opensAt }) {
  // "November 28": the Toronto calendar date of the Drop record's opening.
  const date = opensAt ? opensAt.toLocaleDateString("en-US", { timeZone: OPERATING_TIMEZONE, month: "long", day: "numeric" }) : null;
  return (
    <span className="dy-kraft-chip">
      {date && <span className="dy-kraft-chip__date">{date}</span>}
      <span className="dy-kraft-chip__label">Next Live Drop</span>
    </span>
  );
}

function KraftSign({ totalSec, opensAt, reminded, onRemindMe }) {
  // The stickers, the spoken sentence and the tag are shared with the
  // seller's My items sign (components/kraft/KraftParts.jsx). "--" until the
  // schedule is known.
  // "Saturday, 8:00 AM" (Toronto).
  const when = opensAt ? dropDayOf(opensAt) + ", " + dropTimeOf(opensAt) : "";
  return (
    <div className="dy-kraft-sign">
      <div className="dy-kraft-board">
        <div className="dy-kraft-title">
          <span className="dy-kraft-hand" aria-hidden="true">Drop opens in</span>
          <span className="dy-kraft-small" aria-hidden="true">Don&apos;t miss it</span>
          <span className="dy-kraft-sr">{kraftSpoken(totalSec)}</span>
        </div>
        <KraftStickers totalSec={totalSec}/>
        <span className="dy-kraft-spacer" aria-hidden="true"/>
        <div className="dy-kraft-when">
          <span className="dy-kraft-small">Doors open</span>
          <span className="dy-kraft-time">{when}</span>
        </div>
        {/* Opens the reminder settings, as before; once they're on it reads
            "Reminders enabled" on the darker "pressed" brown. */}
        <KraftTag onClick={onRemindMe} aria-haspopup="dialog" data-on={reminded ? "true" : undefined}>
          {reminded ? <><Check size={15} strokeWidth={2.4} aria-hidden="true"/> Reminders enabled</> : <><Bell size={15} strokeWidth={2.2} aria-hidden="true"/> Remind me</>}
        </KraftTag>
      </div>
    </div>
  );
}

/* ============================================================
   ANTICIPATION BAND (Between Drops state)
   Soft amber gradient panel. Pulsing dot, eyebrow, headline,
   subtitle, "Remind me" CTA. Lighter outline (12% amber).
   ============================================================ */
/* ============================================================
   DROP REMINDER MODAL — opened by both "Remind me" controls
   (the countdown band and the bottom strip). Reads and writes
   /api/drop-reminders; the root holds the server's answer, so
   both buttons always show the same saved state.
   ============================================================ */
const REMINDER_INTERVALS = [
  { id: "HOURS_24",   label: "24 hours before",   minutes: 24 * 60 },
  { id: "HOURS_1",    label: "1 hour before",     minutes: 60 },
  { id: "MINUTES_15", label: "15 minutes before", minutes: 15 },
];
// "Friday 8:00 AM", on the Drop's own clock (Toronto), from the server's
// next opening time.
function reminderSlotLabel(nextDropAt, minutes) {
  if (!nextDropAt) return null;
  const at = new Date(new Date(nextDropAt).getTime() - minutes * 60000);
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", weekday: "long", hour: "numeric", minute: "2-digit" }).format(at);
}

function DropReminderModal({ view, accessToken, onClose, onSaved }) {
  const { isMobile } = useViewport();
  const saved = view?.reminder || { enabled: false, intervals: [] };
  const fromSaved = (r) => new Set(r?.enabled && r.intervals.length ? r.intervals : REMINDER_INTERVALS.map((i) => i.id));
  const [picked, setPicked] = useState(() => fromSaved(saved));
  // The settings are re-read when the dialog opens; until the buyer touches a
  // box, show whatever the server says is saved.
  const [touched, setTouched] = useState(false);
  const savedKey = saved.enabled + ":" + saved.intervals.join(",");
  useEffect(() => {
    if (!touched) setPicked(fromSaved(view?.reminder));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);
  const [busy, setBusy] = useState(null); // "save" | "off"
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null); // confirmation text, shown only after the server confirmed
  const usable = !!view?.emailUsable;

  const toggle = (id) => { setTouched(true); setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; }); };

  async function submit(kind) {
    if (busy) return;
    setBusy(kind); setError(null);
    try {
      const res = kind === "off"
        ? await apiRequest("/api/drop-reminders", { method: "DELETE", token: accessToken })
        : await apiRequest("/api/drop-reminders", { method: "PUT", token: accessToken, body: JSON.stringify({ intervals: REMINDER_INTERVALS.map((i) => i.id).filter((id) => picked.has(id)) }) });
      onSaved(res);
      setDone(kind === "off"
        ? "Drop reminders are off. You can turn them back on anytime."
        : saved.enabled ? "Reminders updated. We'll email you before Saturday's Drop." : "You're all set! We'll email you before Saturday's Drop.");
    } catch (err) {
      setError(err?.message || "Couldn't save your reminders. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const pad = isMobile ? "20px 18px" : "26px 28px";
  const btn = (primary) => ({ minHeight: 44, padding: "0 18px", borderRadius: 999, border: primary ? "none" : "1.5px solid " + C.fawn, background: primary ? C.green : C.paper, color: primary ? "#fff" : C.mink, fontFamily: F.head, fontSize: 14, fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, boxShadow: primary ? "0 2px 0 " + C.greenDeep : "none" });

  return (
    <ModalPortal>
    <div onClick={busy ? undefined : onClose} style={{ position: "fixed", inset: 0, background: "rgba(31, 29, 25, 0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: Z.modal, padding: isMobile ? 12 : 24, backdropFilter: "blur(4px)" }}>
      <ModalA11y label="Drop reminders" onClose={busy ? null : onClose}/>
      <div onClick={(e) => e.stopPropagation()} className={"fade-in " + DIALOG_PANEL} style={{ background: C.paper, borderRadius: 24, width: "100%", maxWidth: 460, boxShadow: "0 24px 64px rgba(31, 29, 25, 0.2)", padding: pad }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, paddingBottom: 10, ...dialogHead(isMobile ? 20 : 26) }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
            <span style={{ width: 44, height: 44, borderRadius: 14, background: C.amberSoft, color: C.amberDeep, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Bell size={20}/></span>
            <h2 style={{ fontFamily: F.head, fontSize: isMobile ? 19 : 21, fontWeight: 900, color: C.ink, letterSpacing: "-0.02em", lineHeight: 1.2 }}>Get reminded before the Drop!</h2>
          </div>
          <button onClick={onClose} disabled={!!busy} aria-label="Close" style={{ border: "none", background: C.sand, width: 44, height: 44, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", cursor: busy ? "not-allowed" : "pointer", flexShrink: 0 }}><X size={18}/></button>
        </div>

        {done ? (
          <div role="status" style={{ marginTop: 8 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "14px 16px", borderRadius: 14, background: C.greenMist, border: "1px solid " + C.green + "30" }}>
              <CheckCircle size={18} style={{ color: C.greenDeep, flexShrink: 0, marginTop: 1 }}/>
              <p style={{ fontFamily: F.head, fontSize: 14, fontWeight: 700, color: C.greenDeep, lineHeight: 1.45 }}>{done}</p>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
              <button onClick={onClose} className="cta-primary" style={btn(true)}>Done</button>
            </div>
          </div>
        ) : !accessToken ? (
          <>
            <p style={{ fontFamily: F.body, fontSize: 14, color: C.mink, lineHeight: 1.55, margin: "4px 0 18px" }}>Sign in to get an email before the Saturday Drop opens.</p>
            <div style={{ display: "flex", justifyContent: "flex-end" }}><button onClick={onClose} style={btn(false)}>Close</button></div>
          </>
        ) : !view ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "18px 0", color: C.mink, fontFamily: F.body, fontSize: 14 }}><Loader2 size={18} style={{ animation: "spin 1s linear infinite" }}/> Loading your reminder settings…</div>
        ) : (
          <>
            <p style={{ fontFamily: F.body, fontSize: 14, color: C.mink, lineHeight: 1.55, margin: "4px 0 16px" }}>We&apos;ll email you before the Saturday Drop opens so you don&apos;t miss the latest finds.</p>

            <fieldset style={{ border: "none", padding: 0, margin: "0 0 16px" }}>
              <legend style={{ fontFamily: F.head, fontSize: 12, fontWeight: 800, color: C.mink, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 8 }}>Email me</legend>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {REMINDER_INTERVALS.map((it) => {
                  const on = picked.has(it.id);
                  const when = reminderSlotLabel(view.nextDropAt, it.minutes);
                  return (
                    <label key={it.id} style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 48, padding: "10px 14px", borderRadius: 14, border: "1.5px solid " + (on ? C.green + "70" : C.fawn), background: on ? C.greenMist : C.paper, cursor: usable ? "pointer" : "not-allowed", opacity: usable ? 1 : 0.6 }}>
                      <input type="checkbox" checked={on} disabled={!usable || !!busy} onChange={() => toggle(it.id)} style={{ width: 18, height: 18, accentColor: C.green, flexShrink: 0 }}/>
                      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                        <span style={{ fontFamily: F.head, fontSize: 14, fontWeight: 800, color: C.ink }}>{it.label}</span>
                        {when && <span style={{ fontFamily: F.body, fontSize: 12, color: C.mink }}>{when}</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {view.email && (
              <p style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: F.body, fontSize: 13, color: C.mink, margin: "0 0 12px", minWidth: 0 }}>
                <Mail size={15} style={{ flexShrink: 0 }}/>
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>Reminders go to <b style={{ color: C.ink }}>{view.email}</b></span>
              </p>
            )}
            {!usable && (
              <p role="alert" style={{ padding: "10px 14px", borderRadius: 12, background: C.amberMist, border: "1px solid " + C.amber + "40", fontFamily: F.body, fontSize: 13, color: C.amberDeep, lineHeight: 1.5, margin: "0 0 12px" }}>
                {view.emailReason || "An email address is required for reminders."}
              </p>
            )}
            {error && <p role="alert" style={{ fontFamily: F.body, fontSize: 13, fontWeight: 600, color: C.claret, margin: "0 0 12px" }}>{error}</p>}

            <div style={dialogFoot(isMobile ? 20 : 26)}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "flex-end", alignItems: "center", paddingTop: 6 }}>
              {saved.enabled && (
                <button onClick={() => submit("off")} disabled={!!busy} style={{ ...btn(false), marginRight: "auto", color: C.claret, borderColor: C.claret + "40" }}>
                  {busy === "off" ? <><Loader2 size={15} style={{ animation: "spin 1s linear infinite" }}/> Turning off…</> : "Turn off reminders"}
                </button>
              )}
              <button onClick={onClose} disabled={!!busy} style={btn(false)}>Cancel</button>
              <button onClick={() => submit("save")} disabled={!usable || !!busy || picked.size === 0} className="cta-primary" style={{ ...btn(true), opacity: (!usable || picked.size === 0) ? 0.5 : 1, cursor: (!usable || busy || picked.size === 0) ? "not-allowed" : "pointer" }}>
                {busy === "save" ? <><Loader2 size={15} style={{ animation: "spin 1s linear infinite" }}/> Saving…</> : saved.enabled ? "Update reminders" : "Enable Reminders"}
              </button>
            </div>
            {picked.size === 0 && usable && <p style={{ fontFamily: F.body, fontSize: 12, color: C.mink, textAlign: "right", marginTop: 8 }}>Choose at least one reminder time.</p>}
            </div>
          </>
        )}
      </div>
    </div>
    </ModalPortal>
  );
}

function AnticipationBand({ onRemindMe, reminded, queuedCount = null }) {
  // Counts to the Drop record's opening: useDropSchedule reads the backend's
  // Drop row (Toronto time) and only falls back to the local Saturday 8 AM
  // calculation when the row can't be read, or under ?simulate=. This used to
  // tick a private clock to a locally computed Saturday. Zeros until the
  // schedule is known, as before (SSR-safe: the clock starts on the client).
  const { width } = useViewport();
  const schedule = useDropSchedule();
  const opensAt = schedule.opensAt;
  const totalSec = schedule.ready ? Math.max(0, Math.floor((opensAt.getTime() - schedule.now.getTime()) / 1000)) : 0;
  const openDay = dropDayOf(opensAt);
  const openWhen = openDay + " " + dropTimeOf(opensAt);
  // The client's sign (KraftSign) and chip (KraftChip), on every width.
  const sign = <KraftSign totalSec={schedule.ready ? totalSec : null} opensAt={opensAt} reminded={reminded} onRemindMe={onRemindMe}/>;
  const chip = <KraftChip opensAt={opensAt}/>;

  // The avatar row: every neighbour selling right now (useActiveSellers), not
  // only those with items queued for the Drop. Preview gets its own wording.
  const sellerSummary = useActiveSellers(schedule.status);
  const inPreview = schedule.ready && getDropCycleInfo(schedule.now).phase === "PREVIEW";
  const sellerRow = () => (
    <SellerAvatarRow summary={sellerSummary} pillBg={C.amberDeep}
      label={sellerSummary ? sellersLabel(sellerSummary.total, inPreview ? "preview" : "between", openDay) : ""}/>
  );
  const hasSellers = !!sellerSummary && sellerSummary.total > 0;
  // Display count: prefer the real queued seller count when provided; fall
  // back to the demo's "47 neighbours" only when no prop was passed (i.e.
  // the standalone /preview/buyer-dashboard route).
  const displayCount = queuedCount == null ? 47 : queuedCount;

  // Body copy. The zero case keeps its own: "preview what your neighbours are
  // selling" is an empty promise when nothing has been queued yet, so it points
  // at the Shelf (the client's wording), adding "Your reminder is on." once
  // the buyer has turned it on; the Remind me button speaks for itself. It must
  // stay accurate: Remind me emails the buyer BEFORE the Drop opens (24h, 1h,
  // 15m), and only once they've turned it on. It used to say "we'll notify
  // you the moment the Drop opens", which nothing does.
  const bodyCopy = displayCount > 0
    ? <>Preview what your neighbours are selling and save your favourites before the {openDay} Drop opens.</>
    : reminded
    ? <>Explore great finds on The Shelf before the next Live Drop. Your reminder is on.</>
    : <>Explore great finds on The Shelf before the next Live Drop.</>;
  // The client's sub-text: 19px in #4A4F48 (7.8:1 on the cream); a little
  // smaller on the narrowest phones.
  const SUB_COLOR = "#4A4F48";

  if (width < PHONE_HERO_MAX) {
    return (
      <PhoneDropHero
        photo={BANNER_BETWEEN_SRC}
        pill="Next Live Drop"
        headline="Good finds. Right around the corner."
        body={bodyCopy}
        avatars={hasSellers ? sellerRow() : null}
        cardLabel="Drop opens in"
        totalSec={schedule.ready ? totalSec : null}
        when={openWhen}
        action={<PhoneRemindButton reminded={reminded} onClick={onRemindMe}/>}
        pillNode={chip}
        card={sign}
        bodyStyle={{ fontSize: "clamp(16px, 4.6vw, 19px)", color: SUB_COLOR }}
      />
    );
  }

  return (
    // dy-hero-bleed breaks the band out of the dashboard's centred 1280px
    // column so it spans the viewport and sits flush under the nav — it reads
    // as a continuation of the header, not a card floating on the page. The
    // class owns the width, side offsets, negative top margin (cancelling the
    // column's own padding), padding and square corners, so none of those are
    // set inline here or they'd win over it.
    <section className="fade-in dy-hero-bleed" style={{
      background: "#FFE4B0",
      marginBottom: 20,
      position: "relative",
      overflow: "hidden",
      boxShadow: "0 4px 24px rgba(240, 144, 0, 0.14)",
      minHeight: 168,
    }}>
      {/* Background — the packaged driveway-sale scene, and only that. This
          band used to tile the queued listings' own photos over it
          (HeroPhotoMosaic): the grid paints at inset 0, so a beat after the
          feed resolved it covered the artwork completely. The LIVE band still
          tiles — its backdrop is meant to be the neighbourhood's own items. */}
      <img src={BANNER_BETWEEN_SRC} alt="" aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 50%" }}/>

      {/* Primary scrim — cream on the left where the text lives, fading right
          so the image shines through. Stops in px, not %: the text column is
          up to ~560px wide at every width, so it stays on near-solid cream
          (it used to fade to 62% by 58% of the width, which at 768-1024px
          put the copy over the photo at ~1.9:1). */}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, rgba(255, 250, 240, 0.98) 0px, rgba(255, 246, 232, 0.96) 600px, rgba(255, 238, 210, 0.55) 860px, rgba(255, 228, 176, 0.10) 100%)" }}/>

      {/* Secondary scrim — soft amber kiss at the bottom for cohesion */}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, transparent 0%, transparent 60%, rgba(240, 138, 0, 0.10) 100%)" }}/>

      {/* Decorative blurred orbs — amber + green echoes from WelcomeBand */}
      <div style={{ position: "absolute", top: -50, right: -30, width: 200, height: 200, borderRadius: "50%", background: "radial-gradient(circle, " + C.amber + "32 0%, transparent 70%)", filter: "blur(8px)" }}/>
      <div style={{ position: "absolute", bottom: -70, left: 100, width: 160, height: 160, borderRadius: "50%", background: "radial-gradient(circle, " + C.green + "20 0%, transparent 70%)", filter: "blur(10px)" }}/>

      <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
        {/* Left side */}
        <div style={{ flex: 1, minWidth: "min(280px, 100%)" }}>
          {/* The client's two-part chip: the Drop's date on espresso, then
              NEXT LIVE DROP (12.1:1 and 14.4:1). */}
          <div style={{ marginBottom: 12 }}>{chip}</div>

          {/* Headline — the countdown pill below already spells out the day and
              hour, so this sells the idea rather than repeating the schedule. */}
          <h1 style={{ fontFamily: F.head, fontSize: 22, fontWeight: 700, color: CARD.ink, letterSpacing: "-0.02em", lineHeight: 1.2, marginBottom: 10 }}>
            Good finds. Right around the corner.
          </h1>

          {/* Body (see bodyCopy). HERO_TEXT, not CARD.muted: 8:1 on the cream. */}
          <p className="dy-kraft-sub" style={{ fontFamily: F.body, fontSize: 19, fontWeight: 400, color: SUB_COLOR, maxWidth: 620, lineHeight: 1.45, marginBottom: 12 }}>
            {bodyCopy}
          </p>

          {/* Avatar row — every neighbour selling right now (see sellerRow). */}
          {hasSellers && sellerRow()}
        </div>

      </div>

      {/* Countdown: the client's cardboard sign (KraftSign), under the copy. */}
      <div style={{ position: "relative", marginTop: 18 }}>{sign}</div>
    </section>
  );
}

/* ============================================================
   DROP CLOSE DIAL
   The live band's countdown, as a ring rather than the bordered
   rectangle it used to be. The arc is the information the digits
   can't give you: "32h 54m" means nothing on its own, but an arc
   two-thirds spent reads as late in the weekend at a glance.

   Drains clockwise from a full circle at Saturday open to empty at
   Sunday close. The window is derived from the two schedule
   constants rather than hardcoded, so moving the Drop moves the
   dial with it.
   ============================================================ */
const LIVE_WINDOW_SEC = (() => {
  // Days from the open weekday to the close weekday, wrapping the week.
  const days = (DROP_CLOSE_DAY - DROP_OPEN_DAY + 7) % 7;
  return ((days * 24 + DROP_CLOSE_HOUR - DROP_OPEN_HOUR) * 3600) || 36 * 3600;
})();

function DropCloseDial({ t, pad, remainingSec }) {
  // Sized against the taller band — a 124px dial read as a small token once
  // the band grew to fit the photo.
  const SIZE = 146;
  const STROKE = 6;
  const radius = (SIZE - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  // Clamped: a clock that keeps ticking past the cutoff (or a window someone
  // widened mid-Drop) must not draw an arc longer than the circle.
  const remaining = Math.max(0, Math.min(1, remainingSec / LIVE_WINDOW_SEC));
  // Under an hour left, the ring turns from amber to red — the last stretch
  // is the one worth reacting to. The `> 0` guard keeps the first paint amber:
  // the clock reads 0 until the client mounts, and a red flash on every load
  // would cry wolf.
  const arcColor = remainingSec > 0 && remainingSec < 3600 ? "#FF6B4A" : C.amber;

  return (
    <div style={{ position: "relative", flexShrink: 0, width: SIZE, height: SIZE }}>
      {/* Dark disc behind the dial so the digits hold up wherever the photo
          happens to be bright. */}
      <div style={{
        position: "absolute", inset: 0, borderRadius: "50%",
        background: "rgba(16, 13, 10, 0.68)",
        backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
        boxShadow: "0 10px 30px rgba(0,0,0,0.32)",
      }}/>

      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }} aria-hidden="true">
        <circle
          cx={SIZE / 2} cy={SIZE / 2} r={radius}
          fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={STROKE}
        />
        <circle
          cx={SIZE / 2} cy={SIZE / 2} r={radius}
          fill="none" stroke={arcColor} strokeWidth={STROKE} strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - remaining)}
          style={{ transition: "stroke-dashoffset 0.6s linear, stroke 0.4s ease" }}
        />
      </svg>

      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, padding: "0 12px", textAlign: "center" }}>
        <p style={{ fontFamily: F.head, fontSize: 10, fontWeight: 800, color: "rgba(255,255,255,0.58)", letterSpacing: "0.16em", textTransform: "uppercase" }}>
          Closes in
        </p>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "center", gap: 1, fontFamily: F.head, fontSize: 22, fontWeight: 900, color: "#fff", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
          <span>{t.h}</span>
          <span style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", fontWeight: 700, marginRight: 5 }}>h</span>
          <span>{pad(t.m)}</span>
          <span style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", fontWeight: 700, marginRight: 5 }}>m</span>
          <span style={{ color: arcColor }}>{pad(t.s)}</span>
          <span style={{ fontSize: 12, color: arcColor, fontWeight: 700, opacity: 0.8 }}>s</span>
        </div>
        <p style={{ fontFamily: F.body, fontSize: 10, fontWeight: 500, color: "rgba(255,255,255,0.55)", lineHeight: 1.3 }}>
          {dropCloseDay() + " " + dropCloseHour() + " cutoff"}
        </p>
      </div>
    </div>
  );
}

/* ============================================================
   WELCOME BAND (Live Drop state)
   Deep ink/charcoal hero. LIVE NOW pill, headline with amber
   underline on "Barrhaven", avatar stack, countdown dial.
   ============================================================ */
function WelcomeBand() {
  // Countdown to Drop close (Sunday 7 PM by default), read from the shared
  // Drop clock rather than a private `new Date()` tick. Two reasons: the band
  // now draws an arc of the window remaining, which is nonsense if it
  // disagrees with the phase that decided to render this band in the first
  // place; and `?simulate=<ISO>` (dev only) then moves the dial too, so the
  // LIVE state can be seen on a Tuesday instead of only at the weekend.
  //
  // SSR-safe: the provider leaves `now` null until the client mounts, so the
  // first render on both sides produces the same markup.
  // The provider holds effectiveNow at epoch 0 until the client mounts —
  // that's its own "no clock yet" sentinel, so treat it as such.
  // Now the Drop record's close (useDropSchedule; ?simulate= still works).
  const { width } = useViewport();
  const schedule = useDropSchedule();
  const closesAt = schedule.closesAt;
  const now = schedule.ready ? schedule.now : null;
  const totalSec = now ? Math.max(0, Math.floor((closesAt.getTime() - now.getTime()) / 1000)) : 0;
  const t = {
    h: Math.floor(totalSec / 3600),
    m: Math.floor((totalSec % 3600) / 60),
    s: totalSec % 60,
  };
  const pad = (n) => n < 10 ? "0" + n : "" + n;

  // Items claimable now, Drop and Shelf: the server's count (liveStats from
  // GET /api/drop/current), the same figure as "Items available" on the
  // homepage's live card. Null until it arrives: the copy then leaves the
  // number out rather than inventing one.
  const displayCount = typeof schedule.liveStats?.items === "number" ? schedule.liveStats.items : null;
  // The avatar row: every neighbour selling in the live Drop (Shelf included,
  // since it joins the Drop), from useActiveSellers. Its total is the
  // homepage's "Neighbours selling" (same server rule, viewer included).
  const sellerSummary = useActiveSellers(schedule.status);
  const hasSellers = !!sellerSummary && sellerSummary.total > 0;
  const sellerRow = () => (
    <SellerAvatarRow summary={sellerSummary} pillBg={C.green}
      label={sellerSummary ? sellersLabel(sellerSummary.total, "live") : ""}/>
  );

  if (width < PHONE_HERO_MAX) {
    const closeDay = dropDayOf(closesAt);
    const closeTime = dropTimeOf(closesAt);
    return (
      <PhoneDropHero
        live
        photo={BANNER_LIVE_SRC}
        pill="Live now"
        headline={<>The Drop is live in{" "}
          <span style={{ position: "relative", display: "inline-block" }}>
            Barrhaven
            <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: -2, height: 3, background: C.amber, borderRadius: 2 }}/>
          </span>
        </>}
        body={<LiveHeroSentence count={displayCount} day={closeDay} time={dropTimeShortOf(closesAt)} countColor={CARD.ink}/>}
        avatars={hasSellers ? sellerRow() : null}
        cardLabel="Drop closes in"
        totalSec={now ? totalSec : null}
        when={closeDay + " " + closeTime}
      />
    );
  }

  return (
    // Full bleed, like AnticipationBand: dy-hero-bleed breaks the band out of
    // the centred 1280px column so it spans the viewport and sits flush under
    // the nav, with no gap above or at the sides. The class owns the width,
    // side offsets, negative top margin, padding and square corners, so none
    // of those are set inline here or they'd win over it.
    //
    // This used to be a contained card because the 3:1 artwork crops harder
    // the wider the band gets (object-fit: cover shows a narrower slice at
    // 1920px). The live band is now full width by request; height stays
    // pinned so it doesn't eat the fold.
    <section className="fade-in dy-hero-bleed" style={{
      background: "#1F1A14",
      marginBottom: 20,
      position: "relative",
      overflow: "hidden",
      boxShadow: "0 4px 24px rgba(31, 29, 25, 0.18)",
      // Pinned at 250px on desktop; the vw term only takes over on narrow
      // screens, where a short band would crop hard.
      minHeight: "clamp(190px, 19vw, 250px)",
    }}>
      {/* Background — one photo, edge to edge, exactly as the between-drops
          band does it. This used to be HeroPhotoMosaic: the live Drop's own
          listing photos tiled over the artwork in a 3px-gapped grid. The idea
          was that the backdrop should be the neighbourhood's own items, but
          the grid paints at inset 0 across the whole band, so what you
          actually got was a patchwork of mismatched crops with seams running
          through it — a tyre, a treadmill, a bag of coffee — rather than a
          photograph. One scene reads as a place; ten thumbnails read as a
          contact sheet. */}
      <img
        src={BANNER_LIVE_SRC}
        alt=""
        aria-hidden="true"
        // Full bleed at a fixed height, a wide screen shows only a band of the
        // 3:1 photo (~39% of it at 1920px). 60% centres that band on the sale
        // itself — tables, toy car, books — where 46% kept the tree tops and
        // cut the tables off at the bottom edge. Phones are height-limited, so
        // the position barely moves them.
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 60%" }}
      />

      {/* Primary scrim — dark on the left where text lives, fading right so the
          image shines through. Lighter than the mosaic version needed: a single
          photograph survives being seen, where tiled thumbnails needed burying. */}
      {/* Stops in px like the between band's: at 768px the % stops left
          the end of the copy over the photo's bright patches at ~3.6:1.
          Lighter than it was (0.90 → 0.58 at the edge, 0.84 → 0.50 at 600px),
          so the photo shows on the left too, with a soft darkening only behind
          the text block (the ellipse) to keep it readable: measured against the
          photo behind every line at 768–1600px, the body text stays at 4.5:1
          or more (lowest 4.56:1) and the heading far above 3:1. From 880px
          rightwards it's unchanged, so the countdown dial reads as before. */}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 640px 230px at 290px 52%, rgba(20, 16, 12, 0.30) 0%, rgba(20, 16, 12, 0.18) 55%, rgba(20, 16, 12, 0) 100%), linear-gradient(90deg, rgba(20, 16, 12, 0.58) 0px, rgba(20, 16, 12, 0.50) 600px, rgba(20, 16, 12, 0.40) 880px, rgba(20, 16, 12, 0.06) 100%)" }}/>

      {/* Secondary scrim — adds warmth and depth at the bottom */}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, transparent 0%, transparent 55%, rgba(31, 90, 24, 0.18) 100%)" }}/>

      {/* Decorative orbs — warmer accents now layered above the scrim */}
      <div style={{ position: "absolute", top: -40, right: -50, width: 200, height: 200, borderRadius: "50%", background: "radial-gradient(circle, " + C.green + "30 0%, transparent 70%)", filter: "blur(8px)" }}/>
      <div style={{ position: "absolute", bottom: -70, left: 100, width: 160, height: 160, borderRadius: "50%", background: "radial-gradient(circle, " + C.amber + "28 0%, transparent 70%)", filter: "blur(10px)" }}/>

      <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
        {/* Left: LIVE NOW pill, headline, body, avatars */}
        <div style={{ flex: 1, minWidth: "min(280px, 100%)" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 12px 4px 10px", borderRadius: 999, background: C.green, boxShadow: "0 2px 10px " + C.green + "55", marginBottom: 8 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#fff", boxShadow: "0 0 0 3px rgba(255,255,255,0.3)", animation: "pulseLive 1.6s ease-in-out infinite" }}/>
            <span style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: "#fff", letterSpacing: "0.1em" }}>LIVE NOW</span>
          </span>
          <h1 style={{ fontFamily: F.head, fontSize: 22, fontWeight: 900, color: "#fff", letterSpacing: "-0.025em", lineHeight: 1.2, marginBottom: 10 }}>
            The Drop is live in{" "}
            <span style={{ position: "relative", display: "inline-block" }}>
              Barrhaven
              <span style={{ position: "absolute", left: 0, right: 0, bottom: -2, height: 3, background: C.amber, borderRadius: 2, opacity: 0.85 }}/>
            </span>
          </h1>
          <p style={{ fontFamily: F.body, fontSize: 14, fontWeight: 500, color: "rgba(255,255,255,0.92)", maxWidth: 520, lineHeight: 1.55, marginBottom: 12 }}>
            <LiveHeroSentence count={displayCount} day={dropDayOf(closesAt)} time={dropTimeShortOf(closesAt)} countColor="#fff"/>
          </p>
          {/* Avatar row — every neighbour selling in the live Drop. */}
          {hasSellers && sellerRow()}
        </div>
        {/* Right: countdown dial */}
        <DropCloseDial t={t} pad={pad} remainingSec={totalSec}/>
      </div>
    </section>
  );
}

/* ============================================================
   FILTER RAIL — Airbnb-style segmented capsule
   ============================================================ */
// Mobile filter bar — replaces FilterRail on small screens. Search input is
// the primary surface (always visible). The full category + sort pickers live
// in a slide-up bottom sheet behind a filter pill that surfaces the active
// filter count. State toggle (Everything / On the Shelf) sits below when
// applicable. Activated by the parent (DiscoverPage) via useViewport().
const SEARCH_PLACEHOLDER_FULL = "Search items, categories…";

function MobileFilterBar({ filter, setFilter, search, setSearch, cat, setCat, hood, setHood, cond, setCond, sort, setSort, state, accent, chipFill, sorts, hoods = [], activeFilterCount, onReset }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  // The full, searchable category list, expanded inside the filter sheet.
  const [moreCats, setMoreCats] = useState(false);
  const accentDeep = accent === C.green ? C.greenDeep : C.amberDeep;
  const accentMist = accent === C.green ? C.greenMist : C.amberMist;
  // Selected chips use the rail's chipFill so the sheet matches the desktop
  // panel; the rest of the sheet (focus ring, count badge, Show results) stays
  // on the lighter accent.
  const selected = chipFill || accent;
  // The full placeholder where it fits; "Search items…" where it would be cut
  // off (a 320px phone, or larger text). Measured against the field's own font
  // and padding, again whenever the field or window resizes or the font loads.
  const searchRef = useRef(null);
  const [shortPlaceholder, setShortPlaceholder] = useState(false);
  useEffect(() => {
    const el = searchRef.current;
    if (!el || typeof window === "undefined") return;
    const ctx = document.createElement("canvas").getContext("2d");
    const measure = () => {
      if (!ctx) return;
      const cs = getComputedStyle(el);
      ctx.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
      const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      setShortPlaceholder(ctx.measureText(SEARCH_PLACEHOLDER_FULL).width > room - 2);
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);
    window.addEventListener("resize", measure);
    if (document.fonts) document.fonts.ready.then(measure).catch(() => {});
    return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", measure); };
  }, []);
  return (
    <section style={{ padding: "8px 0 16px", position: "relative" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ flex: 1, position: "relative" }}>
          <Search size={16} style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: C.ash }}/>
          <input
            ref={searchRef}
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            aria-label="Search items and categories"
            placeholder={shortPlaceholder ? "Search items…" : SEARCH_PLACEHOLDER_FULL}
            style={{
              width: "100%", height: 44, padding: "0 14px 0 38px",
              borderRadius: 999, border: "1.5px solid " + C.fawn,
              background: C.paper, fontFamily: F.body, fontSize: 14, fontWeight: 500,
              color: C.ink, outline: "none",
              transition: "border-color 180ms",
            }}
            onFocus={e => { e.target.style.borderColor = accent; }}
            onBlur={e => { e.target.style.borderColor = C.fawn; }}
          />
          {search && (
            <button onClick={() => setSearch("")} aria-label="Clear search" style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", width: 28, height: 28, borderRadius: "50%", border: "none", background: C.fawn, color: C.mink, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <X size={13}/>
            </button>
          )}
        </div>
        <button
          onClick={() => setSheetOpen(true)}
          aria-label="Open filters"
          style={{
            position: "relative", flexShrink: 0,
            width: 44, height: 44, borderRadius: "50%",
            border: "1.5px solid " + (activeFilterCount > 0 ? accent : C.fawn),
            background: activeFilterCount > 0 ? accentMist : C.paper,
            color: activeFilterCount > 0 ? accentDeep : C.mink,
            cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center",
            transition: "all 180ms",
          }}>
          <SlidersHorizontal size={18} strokeWidth={2.2}/>
          {activeFilterCount > 0 && (
            <span style={{
              position: "absolute", top: -4, right: -4,
              minWidth: 18, height: 18, padding: "0 5px",
              borderRadius: 999, background: accent, color: "#fff",
              fontFamily: F.head, fontSize: 10, fontWeight: 900,
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              border: "2px solid " + C.paper,
            }}>{activeFilterCount}</span>
          )}
        </button>
      </div>

      {state === "between" && (
        <div style={{ display: "flex", gap: 6, marginTop: 12, padding: 4, background: C.fawn + "60", borderRadius: 999 }}>
          {[
            { id: "all",   label: "Everything" },
            { id: "shelf", label: "On the Shelf" },
          ].map(opt => {
            const active = filter === opt.id;
            return (
              <button key={opt.id} onClick={() => setFilter(opt.id)} aria-pressed={active} style={{
                flex: 1,
                padding: "8px 14px", borderRadius: 999,
                border: "none",
                background: active ? C.paper : "transparent",
                color: active ? C.ink : C.mink,
                fontFamily: F.head, fontSize: 12, fontWeight: active ? 800 : 600,
                cursor: "pointer",
                boxShadow: active ? "0 1px 3px rgba(31,29,25,0.08)" : "none",
                transition: "all 180ms",
              }}>{opt.label}</button>
            );
          })}
        </div>
      )}

      {sheetOpen && (
        <ModalPortal>
          <div onClick={() => setSheetOpen(false)} style={{
            position: "fixed", inset: 0, zIndex: Z.modal,
            background: "rgba(31, 29, 25, 0.45)",
            backdropFilter: "blur(2px)",
          }}/>
          <div role="dialog" aria-label="Filters" className="fade-in" style={{
            position: "fixed", left: 0, right: 0, bottom: 0, zIndex: Z.modal,
            background: C.paper,
            borderRadius: "20px 20px 0 0",
            padding: "10px 20px 28px",
            maxHeight: "82vh", overflowY: "auto", overscrollBehavior: "contain",
            boxShadow: "0 -8px 32px rgba(31, 29, 25, 0.18)",
          }}>
            <ModalA11y label="Filters" onClose={() => setSheetOpen(false)}/>
            <div style={dialogHead(10)}>
            <div aria-hidden="true" style={{ width: 38, height: 4, borderRadius: 2, background: C.smoke, margin: "4px auto 14px" }}/>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 18 }}>
              <h2 style={{ fontFamily: F.head, fontSize: 18, fontWeight: 900, color: C.ink, letterSpacing: "-0.01em" }}>Filters</h2>
              <button onClick={() => setSheetOpen(false)} aria-label="Close" style={{ width: 36, height: 36, borderRadius: "50%", border: "none", background: C.sand, color: C.mink, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <X size={16}/>
              </button>
            </div>
            </div>

            <div style={{ marginBottom: 22 }}>
              <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 10 }}>Category</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {/* The chosen category stays visible even when it isn't one of the popular ones. */}
                {(POPULAR_CATEGORIES.includes(cat) ? POPULAR_CATEGORIES : [...POPULAR_CATEGORIES, cat]).map(c => {
                  const active = cat === c;
                  return (
                    <button key={c} onClick={() => { setCat(c); setMoreCats(false); }} aria-pressed={active} style={{
                      padding: "9px 14px", borderRadius: 999,
                      border: "1.5px solid " + (active ? selected : C.fawn),
                      background: active ? selected : C.paper,
                      color: active ? "#fff" : C.mink,
                      fontFamily: F.head, fontSize: 13, fontWeight: active ? 800 : 700,
                      cursor: "pointer", transition: "all 150ms",
                    }}>{catFilterLabel(c)}</button>
                  );
                })}
                <button onClick={() => setMoreCats(m => !m)} aria-expanded={moreCats} style={{
                  padding: "9px 14px", borderRadius: 999, border: "1.5px dashed " + C.smoke, background: C.paper,
                  color: C.ink, fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: "pointer",
                }}>{moreCats ? "Fewer categories" : "More categories…"}</button>
              </div>
              {moreCats && (
                <div style={{ marginTop: 12 }}>
                  <CategoryPicker value={cat} allowAll accent={selected} autoFocus listMaxHeight={300}
                    onSelect={(v) => { setCat(v); setMoreCats(false); }} onEscape={() => setMoreCats(false)}/>
                </div>
              )}
            </div>

            {hoods.length > 0 && (
              <div style={{ marginBottom: 22 }}>
                <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 10 }}>Neighbourhood</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {["All", ...hoods].map(h => {
                    const active = hood === h;
                    return (
                      <button key={h} onClick={() => setHood(h)} style={{
                        padding: "9px 14px", borderRadius: 999,
                        border: "1.5px solid " + (active ? selected : C.fawn),
                        background: active ? selected : C.paper,
                        color: active ? "#fff" : C.mink,
                        fontFamily: F.head, fontSize: 13, fontWeight: active ? 800 : 700,
                        cursor: "pointer", transition: "all 150ms",
                      }}>{h === "All" ? "Any neighbourhood" : h}</button>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ marginBottom: 22 }}>
              <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 10 }}>Condition</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {conditions.map(cn => {
                  const active = cond === cn;
                  return (
                    <button key={cn} onClick={() => setCond(cn)} style={{
                      padding: "9px 14px", borderRadius: 999,
                      border: "1.5px solid " + (active ? selected : C.fawn),
                      background: active ? selected : C.paper,
                      color: active ? "#fff" : C.mink,
                      fontFamily: F.head, fontSize: 13, fontWeight: active ? 800 : 700,
                      cursor: "pointer", transition: "all 150ms",
                    }}>{cn === "All" ? "Any condition" : cn}</button>
                  );
                })}
              </div>
            </div>

            <div style={{ marginBottom: 22 }}>
              <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 10 }}>Sort by</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {sorts.map(so => {
                  const active = sort === so.id;
                  return (
                    <button key={so.id} onClick={() => setSort(so.id)} style={{
                      padding: "9px 14px", borderRadius: 999,
                      border: "1.5px solid " + (active ? selected : C.fawn),
                      background: active ? selected : C.paper,
                      color: active ? "#fff" : C.mink,
                      fontFamily: F.head, fontSize: 13, fontWeight: active ? 800 : 700,
                      cursor: "pointer", transition: "all 150ms",
                    }}>{so.label}</button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: "flex", gap: 10, paddingTop: 24, ...dialogFoot(28) }}>
              <button onClick={onReset} style={{
                flex: 1, padding: "12px 0", borderRadius: 999,
                border: "1.5px solid " + C.fawn, background: C.paper,
                color: C.mink, fontFamily: F.head, fontSize: 13, fontWeight: 700,
                cursor: "pointer",
              }}>Reset</button>
              <button onClick={() => setSheetOpen(false)} className="cta-primary" style={{
                flex: 2, padding: "12px 0", borderRadius: 999,
                border: "none", background: accent, color: "#fff",
                fontFamily: F.head, fontSize: 13, fontWeight: 800,
                cursor: "pointer",
                boxShadow: "0 2px 0 " + accentDeep,
              }}>Show results</button>
            </div>
          </div>
        </ModalPortal>
      )}
    </section>
  );
}

function FilterRail({ filter, setFilter, search, setSearch, cat, setCat, hood, setHood, cond, setCond, sort, setSort, panelOpen, setPanelOpen, state, hoods = [] }) {
  const { isMobile, width: viewportWidth } = useViewport();
  // All hooks must run unconditionally — when the viewport crosses the mobile
  // breakpoint at hydration (SSR width default → real client width), the early
  // return below would change the hook count and React errors out. Hooks first,
  // then branch.
  const [activeSegment, setActiveSegment] = useState(null); // "search" | "category" | "hood" | "cond" | "sort" | null
  const [hoveredSegment, setHoveredSegment] = useState(null);
  // The segment with keyboard focus, raised above its neighbours so its
  // focus ring isn't painted over by the next segment.
  const [focusedSegment, setFocusedSegment] = useState(null);
  // The capsule's own width, measured, picks how roomy the segments can be
  // (see barFit below). null until measured: then the viewport stands in.
  const [barWidth, setBarWidth] = useState(null);
  const barObserver = useRef(null);
  const capsuleRef = useCallback((node) => {
    if (barObserver.current) { barObserver.current.disconnect(); barObserver.current = null; }
    if (!node || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => setBarWidth(Math.round(entry.contentRect.width)));
    ro.observe(node);
    barObserver.current = ro;
  }, []);
  // An open panel closes with Escape (focus goes back to its segment, so a
  // keyboard user isn't left on a removed element) or with a click anywhere
  // outside the bar and its panel. Done and the round button close it too.
  const railRef = useRef(null);
  const closePanel = useCallback((returnFocus) => {
    setActiveSegment((open) => {
      if (open && returnFocus) {
        requestAnimationFrame(() => railRef.current?.querySelector(`[data-seg="${open}"]`)?.focus());
      }
      return null;
    });
  }, []);
  useEffect(() => {
    if (!activeSegment) return;
    const onKey = (e) => { if (e.key === "Escape") closePanel(true); };
    const onDown = (e) => {
      // Pressing the page's scrollbar reaches the page as a mousedown on
      // <html> (Chrome): that's scrolling, not a click outside, and closing
      // the panel there is what let the bar collapse mid-search. A real
      // click on the page lands on an element inside it.
      if (e.target === document.documentElement) return;
      if (railRef.current && !railRef.current.contains(e.target)) closePanel(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [activeSegment, closePanel]);
  const sorts = [
    { id: "newest",    label: "Just listed" },
    { id: "nearest",   label: "Closest to you" },
    { id: "priceLow",  label: "Price: low to high" },
    { id: "priceHigh", label: "Price: high to low" },
  ];
  const activeFilterCount = (cat !== "All" ? 1 : 0) + (hood !== "All" ? 1 : 0) + (cond !== "All" ? 1 : 0) + (sort !== "newest" ? 1 : 0);
  const accent = state === "between" ? C.amber : C.green;
  // Selected chips and the active-filter tips follow the drop state too.
  // Between Drops the dashboard runs golden brown, so they take the same
  // amberDeep as the Remind me CTA on the anticipation band rather than
  // dropping a lone green pill into an amber page. During a Live Drop the
  // page is green and so are they.
  const chipFill = state === "between" ? C.amberDeep : C.green;
  const chipMist = state === "between" ? C.amberSoft : C.greenMist;
  // Ink rather than amberDeep on the tinted tips: amberDeep on amberSoft only
  // reaches 3.6:1, well short of the 6.7:1 greenDeep/greenMist manages at the
  // same 12px. The amber fill carries the theme; the label stays readable —
  // the same trade the countdown pill on the anticipation band makes.
  const chipText = state === "between" ? C.ink : C.greenDeep;
  const clearAll = () => { setCat("All"); setHood("All"); setCond("All"); setSort("newest"); setSearch(""); };

  // On mobile, swap to the sheet-based filter UI. Branch AFTER all hooks.
  if (isMobile) {
    return (
      <MobileFilterBar
        filter={filter} setFilter={setFilter}
        search={search} setSearch={setSearch}
        cat={cat} setCat={setCat}
        hood={hood} setHood={setHood}
        cond={cond} setCond={setCond}
        sort={sort} setSort={setSort}
        state={state}
        accent={accent}
        chipFill={chipFill}
        sorts={sorts}
        hoods={hoods}
        activeFilterCount={activeFilterCount}
        onReset={clearAll}
      />
    );
  }


  function toggleSegment(seg) {
    setActiveSegment(cur => cur === seg ? null : seg);
    setPanelOpen(true);
  }

  const sortLabel = sorts.find(so => so.id === sort)?.label || "Just listed";
  const sortShort = sort === "newest" ? "Just listed" : sort === "nearest" ? "Closest" : sort === "priceLow" ? "Price: low\u2192high" : "Price: high\u2192low";

  // How roomy the bar can be, from its measured width (the viewport less the
  // page gutters until the first measurement). The client's design (15px
  // labels, 14px values, 21px icons, the full search hint) needs about
  // 1,100px for all five segments, which the bar has from ~1,180px wide
  // screens up (it tops out at 1,216px).
  //   full    ≥ 1,100px: the design as drawn.
  //   medium  ≥ 880px (around 1024): tighter padding, a shorter search hint
  //           ("Items or categories") and "Any" for an unset filter.
  //   narrow  < 880px (769–~950): also 14/13px text, no icons on the four
  //           filters (Search keeps its own) and "Keywords" for the hint.
  //           Still larger than before (11/13px).
  // A long chosen value ("Appliances & Kitchen") ends in "…" at any size;
  // its full text is the segment's tooltip.
  const measuredBar = barWidth ?? Math.min(1216, viewportWidth - 64);
  const barFit = measuredBar >= 1100 ? "full" : measuredBar >= 880 ? "medium" : "narrow";
  const narrow = barFit === "narrow";
  const isLiveState = state === "live";

  // Segment style helpers — state-aware
  const segStyleBase = {
    // Sized by content, then sharing what's left: "Neighbourhood" gets the
    // room its longer words need instead of the same width as "Sort by".
    flex: "1 1 auto",
    // Lets a segment shrink below its text, which then truncates, rather than
    // pushing the capsule past the page edge at tablet widths.
    minWidth: 0,
    padding: barFit === "full" ? "10px 18px" : barFit === "medium" ? "10px 14px" : "9px 11px",
    background: "transparent",
    border: "none",
    cursor: "pointer",
    textAlign: "left",
    fontFamily: F.head,
    transition: "background-color 180ms, box-shadow 180ms",
    position: "relative",
    borderRadius: 999,
  };
  // Only the ACTIVE segment is highlighted: the one whose panel is open
  // (Search's panel holds its text field). It gets the tinted pill, green
  // during the live Drop, pale amber between Drops, with a faint edge and
  // glow in the same hue. Every other segment, Search included, is plain;
  // hovering one shows a fainter wash of the same tint. Nothing open,
  // nothing highlighted. Text on both tints stays AA: values (slate) 5.3:1
  // on greenMist and 6.0:1 on amberMist; labels (ink) far above.
  const segStyle = (seg) => {
    const isActive = activeSegment === seg;
    const isHovered = hoveredSegment === seg && !isActive;
    const activeFill   = isLiveState ? C.greenMist : C.amberMist;
    const activeBorder = "1px solid " + (isLiveState ? C.green + "30" : C.amber + "40");
    const activeShadow = "0 6px 20px " + (isLiveState ? C.green : C.amber) + "25";
    const hoverFill    = isLiveState ? C.green + "0F" : C.amber + "12";
    return {
      ...segStyleBase,
      background: isActive ? activeFill : isHovered ? hoverFill : "transparent",
      boxShadow: isActive ? activeShadow : "none",
      // Same box either way: a transparent 1px edge when inactive, so the
      // highlight moving never nudges the text.
      border: isActive ? activeBorder : "1px solid transparent",
      // Focused: above the next segment, so the whole focus ring shows.
      zIndex: focusedSegment === seg ? 4 : isActive ? 2 : 1,
    };
  };
  // Hover and focus handlers shared by the five segments.
  const segEvents = (seg) => ({
    "data-seg": seg,
    onMouseEnter: () => setHoveredSegment(seg),
    onMouseLeave: () => setHoveredSegment(null),
    onFocus: () => setFocusedSegment(seg),
    onBlur: () => setFocusedSegment(cur => cur === seg ? null : cur),
  });

  const segLabel = { fontFamily: F.head, fontSize: narrow ? 14 : 15, fontWeight: 700, color: C.ink, letterSpacing: "-0.005em", marginBottom: 2, lineHeight: 1.25, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
  const segValue = (filled) => ({ fontFamily: F.body, fontSize: narrow ? 13 : 14, fontWeight: filled ? 600 : 500, color: filled ? C.ink : C.slate, lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" });
  const dividerStyle = { width: 1, background: C.smoke, margin: "14px 0", flexShrink: 0 };

  // Every segment is laid out the same way: what it filters on the left, the
  // label and current value in the middle, and — on the four that open a
  // chooser — a chevron on the right. Search has no chevron: it opens a text
  // field, not a list. Narrow bars drop the four filter icons (icon: null).
  //
  // Called as a function rather than rendered as <SegBody/>: a component
  // declared inside a render is a brand-new type on every pass, so React
  // would throw the segment away and rebuild it each keystroke.
  const segBody = ({ icon: Icon, label, value, filled, chevron = true }) => (
    <span title={label + ": " + value} style={{ display: "flex", alignItems: "center", gap: narrow ? 8 : 11, width: "100%", minWidth: 0 }}>
      {Icon && <Icon size={narrow ? 19 : 21} strokeWidth={2.1} style={{ color: filled ? C.ink : C.slate, flexShrink: 0 }} aria-hidden/>}
      <span style={{ flex: 1, minWidth: 0 }}>
        <p style={segLabel}>{label}</p>
        <p style={segValue(filled)}>{value}</p>
      </span>
      {chevron && <ChevronDown size={18} strokeWidth={2.3} style={{ color: C.slate, flexShrink: 0 }} aria-hidden/>}
    </span>
  );
  // What an unset filter says: "Any category", or just "Any" below full width
  // (the label above already says what it's for).
  const anyLabel = (what) => barFit === "full" ? "Any " + what : "Any";
  const searchHint = barFit === "full" ? "Items, categories, neighbours" : barFit === "medium" ? "Items or categories" : "Keywords";

  // Same spacing above the bar in both Drop states (only colours change with
  // the Drop): it used to be 28px between Drops and 14px live.
  return (
    // The full bar at every scroll position: it used to collapse into a
    // compact "Search DropYard" pill once the page was scrolled down, which
    // could happen mid-search. It now always stays as it is, in the page.
    <section ref={railRef} style={{ padding: "14px 0 12px", position: "relative" }}>
      <>
      {/* FULL CAPSULE */}
      {/* A white rounded bar with a soft shadow. The 6px inset lets the
          search pill and the hover/active fills sit inside the edge. */}
      <div ref={capsuleRef} style={{
        display: "flex",
        alignItems: "stretch",
        gap: 0,
        padding: 6,
        background: C.paper,
        borderRadius: 999,
        border: "1px solid " + C.fawn,
        boxShadow: activeSegment ? "0 12px 32px rgba(31, 29, 25, 0.10)" : "0 6px 22px rgba(31, 29, 25, 0.07), 0 1px 3px rgba(31, 29, 25, 0.05)",
        transition: "box-shadow 180ms",
        overflow: "visible",
        position: "relative",
      }}>
        {/* SEGMENT 1 — SEARCH (tinted only while its panel is open) */}
        <button
          onClick={() => toggleSegment("search")}
          {...segEvents("search")}
          style={{ ...segStyle("search"), flex: barFit === "full" ? "1.3 1 auto" : "1.05 1 auto" }}
        >
          {segBody({ icon: Search, label: "Search", value: search || searchHint, filled: !!search, chevron: false })}
        </button>

        {/* Divider: a 1px line centred in the gap Search has always had, hidden
            beside a highlighted or hovered segment like the others. */}
        <div aria-hidden style={{
          width: barFit === "full" ? 10 : 6, flexShrink: 0,
          background: activeSegment !== "search" && activeSegment !== "category" && hoveredSegment !== "search" && hoveredSegment !== "category"
            ? `linear-gradient(${C.smoke}, ${C.smoke}) center / 1px calc(100% - 28px) no-repeat` : "none",
        }}/>

        {/* SEGMENT 2 — CATEGORY */}
        <button
          onClick={() => toggleSegment("category")}
          {...segEvents("category")}
          style={segStyle("category")}
        >
          {segBody({ icon: narrow ? null : LayoutGrid, label: "Category", value: cat === "All" ? anyLabel("category") : categoryLabel(cat), filled: cat !== "All" })}
        </button>

        {/* Divider */}
        {activeSegment !== "category" && activeSegment !== "hood" && hoveredSegment !== "category" && hoveredSegment !== "hood" ? (
          <div aria-hidden style={dividerStyle}/>
        ) : <div aria-hidden style={{ ...dividerStyle, background: "transparent" }}/>}

        {/* SEGMENT 3 — NEIGHBOURHOOD */}
        <button
          onClick={() => toggleSegment("hood")}
          {...segEvents("hood")}
          style={segStyle("hood")}
        >
          {segBody({ icon: narrow ? null : MapPin, label: "Neighbourhood", value: hood === "All" ? anyLabel("neighbourhood") : hood, filled: hood !== "All" })}
        </button>

        {/* Divider */}
        {activeSegment !== "hood" && activeSegment !== "cond" && hoveredSegment !== "hood" && hoveredSegment !== "cond" ? (
          <div aria-hidden style={dividerStyle}/>
        ) : <div aria-hidden style={{ ...dividerStyle, background: "transparent" }}/>}

        {/* SEGMENT 4 — CONDITION */}
        <button
          onClick={() => toggleSegment("cond")}
          {...segEvents("cond")}
          style={segStyle("cond")}
        >
          {segBody({ icon: narrow ? null : Tag, label: "Condition", value: cond === "All" ? anyLabel("condition") : cond, filled: cond !== "All" })}
        </button>

        {/* Divider */}
        {activeSegment !== "cond" && activeSegment !== "sort" && hoveredSegment !== "cond" && hoveredSegment !== "sort" ? (
          <div aria-hidden style={dividerStyle}/>
        ) : <div aria-hidden style={{ ...dividerStyle, background: "transparent" }}/>}

        {/* SEGMENT 5 — SORT */}
        <button
          onClick={() => toggleSegment("sort")}
          {...segEvents("sort")}
          style={segStyle("sort")}
        >
          {segBody({ icon: narrow ? null : ArrowUpDown, label: "Sort by", value: sortShort, filled: sort !== "newest" })}
        </button>

        {/* The round search button: a 48px circle with just the magnifying
            glass, at the far right, state-aware (green live, amber between).
            In the flex row now, not laid over the Sort segment, so nothing
            hides under it and Sort no longer needs 80px of padding for it.
            Its accessible name stays "Search"; it closes any open panel, as
            before. zIndex 3 keeps it above the segments' fills (BUG-065). */}
        <button
          aria-label="Search"
          onClick={() => setActiveSegment(null)}
          style={{
            alignSelf: "center",
            flexShrink: 0,
            marginLeft: barFit === "full" ? 10 : 6,
            position: "relative",
            zIndex: 3,
            width: 48,
            height: 48,
            padding: 0,
            borderRadius: "50%",
            border: "none",
            background: state === "between" ? C.amberDeep : C.green,
            color: "#fff",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 4px 12px " + (state === "between" ? C.amberDeep : C.green) + "40",
            transition: "box-shadow 180ms, filter 180ms",
          }}
          onMouseEnter={e => { e.currentTarget.style.filter = "brightness(0.92)"; }}
          onMouseLeave={e => { e.currentTarget.style.filter = ""; }}
        >
          <Search size={21} strokeWidth={2.5} aria-hidden/>
        </button>
      </div>

      {/* Active filter chips — when filters applied but no segment open */}
      {!activeSegment && (cat !== "All" || hood !== "All" || cond !== "All" || sort !== "newest" || search) && (
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap", alignItems: "center" }}>
          {search && (
            <button onClick={() => setSearch("")} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 13px", borderRadius: 999, background: chipMist, border: "none", color: chipText, fontSize: 12, fontFamily: F.head, fontWeight: 700, cursor: "pointer" }}>
              "{search}" <X size={12}/>
            </button>
          )}
          {cat !== "All" && (
            <button onClick={() => setCat("All")} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 13px", borderRadius: 999, background: chipMist, border: "none", color: chipText, fontSize: 12, fontFamily: F.head, fontWeight: 700, cursor: "pointer" }}>
              {categoryLabel(cat)} <X size={12}/>
            </button>
          )}
          {hood !== "All" && (
            <button onClick={() => setHood("All")} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 13px", borderRadius: 999, background: chipMist, border: "none", color: chipText, fontSize: 12, fontFamily: F.head, fontWeight: 700, cursor: "pointer" }}>
              {hood} <X size={12}/>
            </button>
          )}
          {cond !== "All" && (
            <button onClick={() => setCond("All")} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 13px", borderRadius: 999, background: chipMist, border: "none", color: chipText, fontSize: 12, fontFamily: F.head, fontWeight: 700, cursor: "pointer" }}>
              {cond} <X size={12}/>
            </button>
          )}
          {sort !== "newest" && (
            <button onClick={() => setSort("newest")} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 13px", borderRadius: 999, background: chipMist, border: "none", color: chipText, fontSize: 12, fontFamily: F.head, fontWeight: 700, cursor: "pointer" }}>
              {sortLabel} <X size={12}/>
            </button>
          )}
        </div>
      )}

      {/* Contextual panel — controls for the active segment */}
      {activeSegment && (
        <div className="fade-in" style={{ marginTop: 10, padding: 24, borderRadius: 24, background: C.paper, border: "1px solid " + C.fawn, boxShadow: "0 16px 48px rgba(31, 29, 25, 0.12)" }}>
          {activeSegment === "search" && (
            <div>
              <label style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 10, display: "block" }}>Search keywords</label>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderRadius: 14, background: C.sand, border: "1.5px solid " + (search ? (state === "between" ? C.amber : C.green) : C.fawn), transition: "border-color 150ms" }}>
                <Search size={16} style={{ color: search ? (state === "between" ? C.amber : C.green) : C.mink, flexShrink: 0 }} strokeWidth={2.4}/>
                <input autoFocus value={search} onChange={e => setSearch(e.target.value)} placeholder="e.g. bookshelf, electronics, Sarah M." style={{ border: "none", outline: "none", flex: 1, fontSize: 15, fontWeight: 600, color: C.ink, fontFamily: F.body, background: "transparent" }}/>
                {search && <button onClick={() => setSearch("")} style={{ border:"none", background:"none", cursor:"pointer", padding:0, display:"flex" }}><X size={15} style={{ color: C.mink }}/></button>}
              </div>
              <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.ash, marginTop: 10, fontStyle: "italic" }}>Match item names, categories, or seller first names.</p>
            </div>
          )}
          {activeSegment === "category" && (
            <div>
              <label style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12, display: "block" }}>Choose a category</label>
              {/* 24 categories: a searchable list instead of a wall of pills. */}
              <div style={{ maxWidth: 560 }}>
                <CategoryPicker value={cat} allowAll quickPicks accent={chipFill} autoFocus listMaxHeight={320}
                  onSelect={(v) => { setCat(v); setActiveSegment(null); }} onEscape={() => closePanel(true)}/>
              </div>
            </div>
          )}
          {activeSegment === "hood" && (
            <div>
              <label style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12, display: "block" }}>Choose a neighbourhood</label>
              {hoods.length === 0 ? (
                <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.ash, fontStyle: "italic" }}>No neighbourhoods to filter by yet — sellers add theirs to their profile.</p>
              ) : (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {["All", ...hoods].map(h => {
                    const active = hood === h;
                    return (
                      <button key={h} onClick={() => { setHood(h); if (h === "All") setActiveSegment(null); }} style={{ padding: "9px 16px", borderRadius: 999, border: "1.5px solid " + (active ? chipFill : C.fawn), background: active ? chipFill : C.paper, color: active ? "#fff" : C.mink, fontFamily: F.head, fontSize: 13, fontWeight: active ? 800 : 700, cursor: "pointer", transition: "all 150ms" }}>{h === "All" ? "Any neighbourhood" : h}</button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {activeSegment === "cond" && (
            <div>
              <label style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12, display: "block" }}>Choose a condition</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {conditions.map(cn => {
                  const active = cond === cn;
                  return (
                    <button key={cn} onClick={() => { setCond(cn); if (cn === "All") setActiveSegment(null); }} style={{ padding: "9px 16px", borderRadius: 999, border: "1.5px solid " + (active ? chipFill : C.fawn), background: active ? chipFill : C.paper, color: active ? "#fff" : C.mink, fontFamily: F.head, fontSize: 13, fontWeight: active ? 800 : 700, cursor: "pointer", transition: "all 150ms" }}>{cn === "All" ? "Any condition" : cn}</button>
                  );
                })}
              </div>
            </div>
          )}
          {activeSegment === "sort" && (
            <div>
              <label style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12, display: "block" }}>Sort items</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {sorts.map(so => {
                  const active = sort === so.id;
                  return (
                    <button key={so.id} onClick={() => { setSort(so.id); setActiveSegment(null); }} style={{ padding: "9px 16px", borderRadius: 999, border: "1.5px solid " + (active ? chipFill : C.fawn), background: active ? chipFill : C.paper, color: active ? "#fff" : C.mink, fontFamily: F.head, fontSize: 13, fontWeight: active ? 800 : 700, cursor: "pointer", transition: "all 150ms" }}>{so.label}</button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer */}
          {activeSegment !== "search" && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 22, paddingTop: 18, borderTop: "1px solid " + C.fawn }}>
              <button onClick={() => { clearAll(); setActiveSegment(null); }} style={{ minHeight: 44, padding: "9px 16px", borderRadius: 999, border: "none", background: "transparent", fontSize: 13, color: C.mink, fontWeight: 700, cursor: "pointer", fontFamily: F.head, textDecoration: "underline", textUnderlineOffset: 3 }}>
                Clear all
              </button>
              {/* The Drop's own colour, like the round search button: brand
                  green during the live Drop, golden brown (amberDeep, with the
                  Remind me button's #7A4500 base) between Drops. cta-primary
                  lift on hover and press, the site-wide focus ring. White on
                  either passes AA. It was near-black (ink). */}
              <button onClick={() => setActiveSegment(null)} className="cta-primary" style={{ minHeight: 44, padding: "10px 24px", borderRadius: 999, border: "none", background: isLiveState ? C.green : C.amberDeep, color: "#fff", fontSize: 14, fontWeight: 800, cursor: "pointer", fontFamily: F.head, boxShadow: "0 2px 0 " + (isLiveState ? C.greenDeep : "#7A4500") }}>
                Done
              </button>
            </div>
          )}
        </div>
      )}
      </>
    </section>
  );
}

// An item as the share button needs it: the dashboard's items carry the
// title and price as t / p in places, title / price in others.
function shareableOf(item) {
  return { id: String(item?.id ?? ""), title: item?.title || item?.t || "DropYard listing", price: item?.p ?? item?.price ?? null };
}

/* ============================================================
   PRODUCT CARD TOKENS
   From the "Premium buyer marketplace item card" handoff: white
   card and photo backdrop, a 1px warm border instead of a heavy
   lift, a much larger title/price pair, and pale-green icon discs.

   Two values deliberately diverge from the handoff sheet, which
   says itself that its hexes approximate a screenshot and must be
   validated against the logo before release:
     green — stays C.green (#308424, the logo's own), not the
             sheet's #287D26. Same call the ITEM DETAIL TOKENS
             note above already made for #27852F.
     font  — D.font, which is Geist (loaded by app/layout.tsx) with
             Inter next in the stack. The sheet asks for Inter as a
             stand-in for "clean contemporary sans"; D.font is that,
             already paid for, and keeps the card matching the item
             page it opens into.
   ============================================================ */
const CARD = {
  font:       D.font,
  ink:        "#111827",
  muted:      "#74777D",
  border:     "#E7E3DD",
  iconBg:     "#EFF7ED",
  red:        "#E11D2E",
  green:      C.green,
  greenHover: C.greenDeep,
};

/* ============================================================
   THE BUYER'S OWN CLAIM ON AN ITEM
   One reading of it, shared by the item card and the item page so the
   two can't disagree. (They did: the card said "Claim pending" while the
   page still offered "Claim at $120", which only led to the backend's
   "You already have an offer on this item".)
   ============================================================ */
// "pending"   — my claim or offer is waiting for the seller
// "countered" — the seller has put a different amount on the table: my turn
// "accepted"  — the seller accepted; the pickup is still to come
// null        — no open claim. Declined, expired and cancelled claims never
//               reach the claims list, so the item is claimable again.
function myClaimState(claim) {
  if (!claim) return null;
  if (claim.status === "offer-pending") return claim.iMadeTheOffer === false ? "countered" : "pending";
  if (claim.status === "pickup-scheduled" || claim.status === "pickup-today") return "accepted";
  return null;
}
// The card's claim pill colours. The text is a shade darker than
// C.amberDeep: amberDeep on amberSoft is 4.2:1, under AA for text this
// size; this ink is 5.6:1 on the same background.
const CLAIM_AMBER_INK = "#8A4B00";
const CLAIM_TONE = {
  amber: { bg: C.amberSoft, color: CLAIM_AMBER_INK, border: C.amber + "55" },
  green: { bg: C.greenMist, color: C.greenDeep,     border: C.green + "55" },
};
// Every word the card and the item page say about the claim, per state.
// The amount is the claim's current one (mine, or the seller's counter).
function myClaimLabels(kind, claim, sellerName, listedPrice) {
  const amount = priceText(claim && typeof claim.price === "number" ? claim.price : listedPrice);
  const seller = sellerName || "The seller";
  if (kind === "countered") return {
    tone: CLAIM_TONE.amber, Icon: RefreshCw,
    badge: "Seller countered", cta: "Respond to " + amount + " counter",
    status: "Seller countered: " + amount,
    note: seller + " offered " + amount + " instead. Accept, counter or decline in Messages.",
    link: "Respond in Messages",
  };
  if (kind === "accepted") return {
    tone: CLAIM_TONE.green, Icon: Check,
    badge: "Item claimed", cta: "Pickup pending",
    status: "Item claimed · pickup pending",
    note: seller + " accepted at " + amount + ". Arrange the pickup in Messages.",
    link: "Arrange pickup in Messages",
  };
  return {
    tone: CLAIM_TONE.amber, Icon: Clock,
    badge: "Claim pending", cta: "Waiting for seller",
    status: "Claim pending",
    note: claim && typeof claim.price === "number" && typeof listedPrice === "number" && claim.price !== listedPrice
      ? "You offered " + amount + " (listed at " + priceText(listedPrice) + "). Waiting for " + seller + " to answer."
      : "You claimed it at " + amount + ". Waiting for " + seller + " to accept.",
    link: "View in Messages",
  };
}

/* ============================================================
   CLAIM THREADS
   An item the buyer has a claim in play on, with a Messages thread
   (lib/claimThreads.ts): its card shows an envelope instead of the heart,
   and its page drops Save and Ask, because buyer and seller talk in
   Messages now. Provided by the dashboard root from /api/claims/mine (on the
   shared claims version, so it switches at once) and the inbox's unread
   counts. Null outside the dashboard (previews): cards keep the heart.
   ============================================================ */
const ClaimThreadsContext = createContext(null);
/** { conversationId, unread } for this item, or null. */
function useClaimThread(itemId) {
  const ctx = useContext(ClaimThreadsContext);
  if (!ctx || itemId == null) return null;
  return ctx.threadFor(itemId);
}
function useOpenClaimThread() {
  return useContext(ClaimThreadsContext)?.open ?? null;
}

/* ============================================================
   DROP CLOCK — where each item sits in the Drop cycle, right now
   The root's Drop schedule (useDropSchedule: the backend's Drop record on
   the shared one-second clock, ?simulate= in development), handed to every
   card and item page so their badges ("Sneak Peek", "Live Drop", "On the
   Shelf") and claim buttons come from one rule (lib/dropPlacement.ts) and
   switch at the second the Drop opens or closes, without a reload. Outside
   the dashboard there's no clock, and the API's placement stands as sent.
   ============================================================ */
const DropClockContext = createContext(null);
function useItemPlacement(item) {
  const clock = useContext(DropClockContext);
  return placementAt(item, clock ? clock.nowMs : null, !!clock?.dropIsLive);
}
function useDropClockNow() {
  return useContext(DropClockContext)?.nowMs ?? null;
}

/* ============================================================
   ITEM CARD  — works for drop / shelf
   ============================================================ */
function ItemCard({ item, saved, onToggleSave, onOpen, onClaimNow, index, liveMode, fromPeek, claimedByMe = false, purchasedByMe = false, offerPending = false, isOwn = false, onSwitchRole = null, answerReady = false, myClaim = null, onOpenClaimThread = null }) {
  const claimThread = useClaimThread(item.id);
  const openClaimThreadById = useOpenClaimThread();
  const { isMobile } = useViewport();
  const [hovered, setHovered] = useState(false);
  // This viewer's own open claim on the item (myClaimState above), when the
  // page passes it. offerPending / claimedByMe still work on their own.
  const claimKind = myClaimState(myClaim);
  const claimUi = claimKind ? myClaimLabels(claimKind, myClaim, item.seller, item.p) : null;
  // Tracked separately from `hovered` so the CTA only darkens when the
  // pointer is actually on it, not anywhere on the card.
  const [ctaHovered, setCtaHovered] = useState(false);
  const discount = item.op ? Math.round((1 - item.p / item.op) * 100) : null;
  // No "Live Drop" pill — the handoff drops it, and every card under the
  // Live Drop header was wearing one, so it repeated the heading. The
  // state badges below (Sneak Peek, Claim pending, Your listing) stay:
  // those report whether the card can be acted on, which the heading
  // doesn't say.
  // badgeBg is a real tint, not C.paper. The photo backdrop is white now, so
  // the white pills these badges used to be were a border floating on nothing.
  let badgeBg = C.greenMist, badgeColor = C.greenDeep, badgeLabel = null, ctaLabel = "Claim Now";
  // Where the item sits right now (lib/dropPlacement.ts): a queued item is
  // a Sneak Peek until its Drop opens, then claimable like any live item.
  const placement = useItemPlacement(item);
  if (item.layer === "shelf" && !liveMode) {
    // No badge. A Shelf item outside a live Drop only ever appears under the
    // "Available now" header, and every card in that section is one — so the
    // pill repeated the heading on each card and said nothing the heading
    // hadn't. The per-layer accent on the price is gone with the handoff: the
    // price is the green token on every card now, so a Shelf item is told
    // apart by its section and its CTA, not by a second colour.
    badgeBg = C.amberSoft; badgeColor = C.amberDeep; badgeLabel = null;
  }
  // Queued for the next Drop — browsable, not claimable yet. "Live Drop" here
  // contradicted the disabled CTA right below it on the same card.
  if (placement === "queued") {
    badgeBg = C.amberSoft; badgeColor = C.amberDeep; badgeLabel = "Sneak Peek";
  }
  // Three distinct overlay states share the same "no claim button" treatment but each has
  // its own copy and accent colour:
  //   isClaimedByOther   — seed data marks this as already claimed by another neighbour (amber)
  //   isClaimedByMe      — the seller accepted this viewer's claim; pickup pending (green)
  //   isPurchasedByMe    — current user has completed pickup; item is theirs (sand/grey)
  // Purchased takes precedence over claimed (a completed claim is no longer "active").
  // Only the first and last use the overlay. A claim the seller accepted
  // is still in progress, so it keeps the card readable and reports its
  // stage the way a pending claim does: a badge ("Item claimed") and a
  // parked CTA ("Pickup pending").
  const isPurchasedByMe = purchasedByMe === true;
  const isClaimedByMe = (claimedByMe === true || claimKind === "accepted") && !isPurchasedByMe;
  // An accepted claim makes the item RESERVED, which adapts to "claimed".
  // When the claim is this viewer's, it isn't someone else's.
  const isClaimedByOther = item.status === "claimed" && !isClaimedByMe;
  // Queued for the next Drop — browsable now, claimable when the Drop opens.
  // Treated as un-actionable here so the card can't start a claim the backend
  // will refuse.
  const isPreview = placement === "queued";
  const isClaimed = isClaimedByOther || isClaimedByMe || isPurchasedByMe;
  // This viewer has a claim on the item that the seller hasn't answered. The
  // card stays in the feed and keeps its normal look — only the badge above
  // and this CTA change, and only for them; every other buyer sees an ordinary
  // claimable card and can claim it too. The button is parked rather than live
  // because the backend refuses a second claim from the same buyer ("you
  // already have an offer on this item"), so offering it would be an
  // invitation to an error toast.
  const hasPendingOffer = (offerPending === true || claimKind === "pending" || claimKind === "countered") && !isClaimed && !isPreview;
  // The seller countered: it's this buyer's move, so the CTA is live again
  // and goes to the claim's conversation, where they answer it.
  const isCountered = hasPendingOffer && claimKind === "countered";
  // The viewer is the seller. The card stays in the feed — this is how a
  // seller sees their listing exactly as the neighbourhood sees it — but
  // every buyer-side action comes off it: no claim (the backend refuses a
  // self-claim), no save (watching your own item is meaningless). Opening
  // the card still works; ItemDetail offers the Seller-view switch there.
  const ctaDisabled = isOwn || isClaimed || isPreview || (hasPendingOffer && !isCountered);
  // The claim CTA is always the brand green. It's the same action on every
  // card, so it reads as one button across the feed.
  const ctaBg = CARD.green;

  // The card carries a 1px warm border again and only a whisper of shadow —
  // the handoff asks for the edge to come from the border, not a lift, so the
  // two-layer float that used to stand in for it is gone. The hover lift
  // survives as a 2px nudge because the whole card is clickable and needs to
  // say so. The fromPeek amber bar stays: it marks "saved from your sneak
  // peek", which is information, not decoration.
  const peekBar = fromPeek ? "inset 4px 0 0 " + C.amber + ", " : "";
  const cardShadow = hovered
    ? peekBar + "0 4px 16px rgba(31, 29, 25, 0.08)"
    : peekBar + "0 1px 2px rgba(31, 29, 25, 0.03)";

  // The distance wins whenever the server could compute one. This used to
  // prefer the neighbourhood — "In Barrhaven" — which is the one thing every
  // buyer already knows, since the whole product is one neighbourhood deep.
  // It also hid the km even when the backend had sent it. "~2.4 km" answers
  // the question the buyer is actually asking: walk, drive, or skip.
  //
  // distanceBucket is "unknown" when one side has no coordinates yet; only
  // then does the place name carry any information, so only then is it shown.
  const hasRealDistance = item.distBucket && item.distBucket !== "unknown";
  const sellerPlace = hasRealDistance
    ? item.dist
    : (item.sellerHood ? "In " + item.sellerHood : (item.dist || null));

  return (
    // data-card-id / tabIndex -1: the claim dialog hands focus back to the
    // card when its claim button has turned into a disabled "Waiting for
    // seller" (not in the tab order; only focused from script).
    <article data-card-id={item.id} tabIndex={-1} onClick={onOpen} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} className="fade-in dy-card-lift dy-focus" style={{ background: C.paper, borderRadius: 22, overflow: "hidden", border: "1px solid " + CARD.border, cursor: "pointer", transition: "all 250ms cubic-bezier(0.25, 1, 0.5, 1)", transform: hovered ? "translateY(-2px)" : "translateY(0)", boxShadow: cardShadow, animationDelay: Math.min(index * 40, 400) + "ms", display:"flex", flexDirection:"column" }}>
      {/* Full-bleed photo: it fills the whole 4:3 frame edge to edge, cropping
          to fit rather than shrinking into a white inset. ItemImage's own
          default is cover, so this card no longer overrides it. */}
      <div style={{ position: "relative", aspectRatio: "4/3", background: C.paper, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <ItemImage
          src={item.img}
          emojiSize={72}
          imgStyle={{ transform: hovered ? "scale(1.03)" : "scale(1)", transition: "transform 400ms ease" }}
          spanStyle={{ transform: hovered ? "scale(1.03)" : "scale(1)", transition: "transform 400ms ease" }}
        />
        <div style={{ position: "absolute", top: 14, right: 14, display: "flex", gap: 10 }}>
          {/* Share (components/share/ItemShareButton, as on the homepage):
              the device's share sheet on phones, the share menu (WhatsApp,
              Facebook, X, Email, Messages, Copy link) elsewhere. It keeps its
              clicks to itself, so the card doesn't open the item. */}
          <ItemShareButton item={shareableOf(item)} look="card" className="h-11 w-11"/>
          {/* No heart on your own listing (isOwn, from isOwnListing): nobody
              saves their own item, and the backend refuses it. Old self-saves
              were removed and never come back in Saved, so there's nothing to
              unsave. The "Your listing" badge and Manage button stay.
              A claim in play with a thread: the envelope to it instead (the
              saved record, if any, stays: the item stays in Saved). */}
          {!isOwn && claimThread && (
            <MessageSellerButton conversationId={claimThread.conversationId} unread={claimThread.unread} onOpen={openClaimThreadById || undefined} look="card" className="h-11 w-11"/>
          )}
          {!isOwn && !claimThread && (
            <button
              onClick={e => { e.stopPropagation(); onToggleSave(item.id); }}
              aria-label={saved ? "Remove from saved" : "Save this listing"}
              aria-pressed={saved}
              title={saved ? "Saved" : "Save"}
              style={{ width: 42, height: 42, borderRadius: "50%", border: "none", background: CARD.iconBg, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
            >
              <Heart size={20} strokeWidth={2} style={{ color: CARD.red, fill: saved ? CARD.red : "none" }}/>
            </button>
          )}
        </div>
        {badgeLabel && (
          <span style={{ position: "absolute", top: 14, left: 14, fontFamily: CARD.font, fontSize: 11, fontWeight: 700, letterSpacing: "0.04em", padding: "5px 11px", borderRadius: 999, background: badgeBg, color: badgeColor, border: "1px solid " + badgeColor + "33" }}>
            {badgeLabel}
          </span>
        )}

        {item.priceDrop && (
          <span style={{ position: "absolute", bottom: 14, left: 14, fontFamily: F.head, fontSize: 10, fontWeight: 800, padding: "4px 10px", borderRadius: 999, background: C.green, color: "#fff", display: "flex", alignItems: "center", gap: 4 }}>
            <TrendingDown size={10}/> Price dropped
          </span>
        )}
        {/* This viewer's claim, which the seller hasn't answered yet.
            Deliberately a badge and not the full-card overlay below: a claim
            doesn't reserve anything, so the item is still listed and every
            other neighbour still sees an ordinary claimable card. Only this
            viewer sees the badge. */}
        {hasPendingOffer && !isOwn && (
          <span style={{ position: "absolute", bottom: 14, right: 14, fontFamily: CARD.font, fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: CLAIM_TONE.amber.bg, color: CLAIM_TONE.amber.color, border: "1px solid " + CLAIM_TONE.amber.border, display: "flex", alignItems: "center", gap: 4 }}>
            {isCountered ? <RefreshCw size={11}/> : <Clock size={11}/>} {isCountered ? claimUi.badge : "Claim pending"}
          </span>
        )}
        {/* Stage two of the same claim: the seller accepted it. Same pill,
            green instead of amber, until the pickup completes. */}
        {isClaimedByMe && !isOwn && (
          <span style={{ position: "absolute", bottom: 14, right: 14, fontFamily: CARD.font, fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: CLAIM_TONE.green.bg, color: CLAIM_TONE.green.color, border: "1px solid " + CLAIM_TONE.green.border, display: "flex", alignItems: "center", gap: 4 }}>
            <Check size={11} strokeWidth={2.8}/> Item claimed
          </span>
        )}
        {/* The seller answered a question this buyer asked, and they haven't
            read it. Sits top-left under the layer badge so it survives
            alongside the offer-pending / price-drop badges below. Clears the
            moment the item detail opens — that's where the answer is. */}
        {answerReady && (
          <span style={{ position: "absolute", top: badgeLabel ? 46 : 14, left: 14, fontFamily: F.head, fontSize: 10, fontWeight: 800, padding: "4px 10px", borderRadius: 999, background: C.ai, color: "#fff", display: "flex", alignItems: "center", gap: 4, boxShadow: "0 2px 8px rgba(31,29,25,0.18)" }}>
            <Mail size={10} strokeWidth={2.6}/> Seller replied
          </span>
        )}
        {/* Also a badge rather than the full-card overlay: the item is live
            and claimable by everyone else, so dimming the photo would
            misreport its state to the only person who can't act on it. */}
        {isOwn && (
          <span style={{ position: "absolute", bottom: 14, right: 14, fontFamily: CARD.font, fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: C.greenMist, color: C.greenDeep, border: "1px solid " + C.green + "55", display: "flex", alignItems: "center", gap: 4 }}>
            <Package size={11}/> Your listing
          </span>
        )}
        {isClaimed && !isClaimedByMe && (
          <div style={{ position: "absolute", inset: 0, background: "rgba(255,249,240,0.88)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: 12, backdropFilter: "blur(2px)" }}>
            <div style={{
              display: "flex", alignItems: "center", gap: 6, padding: "6px 14px",
              background: isPurchasedByMe ? C.sand : C.amberMist,
              color:      isPurchasedByMe ? C.ash  : C.amberDeep,
              fontFamily: F.head, fontSize: 11, fontWeight: 800, borderRadius: 999,
              border: "1.5px solid " + (isPurchasedByMe ? C.fawn : C.amber + "40"),
              letterSpacing: "0.04em"
            }}>
              {isPurchasedByMe
                ? <><Check size={11} strokeWidth={2.8}/> PICKED UP</>
                : <><Clock size={11}/> PICKUP PENDING</>}
            </div>
            {isPurchasedByMe ? (
              <p style={{ fontFamily: F.body, fontSize: 11, fontWeight: 600, color: C.mink, textAlign: "center", lineHeight: 1.4, maxWidth: 200 }}>You picked this up. Find it in your <b style={{ color: C.ink }}>History</b>.</p>
            ) : isOwn ? (
              // The seller's own item, claimed by a neighbour. "Notify me if
              // it frees up" is the wrong offer to make the person who owns
              // it — the pickup is theirs to run, from the Seller view.
              <p style={{ fontFamily: F.body, fontSize: 11, fontWeight: 600, color: C.mink, textAlign: "center", lineHeight: 1.4, maxWidth: 200 }}>A neighbour is picking this up. Arrange it from your <b style={{ color: C.ink }}>Seller view</b>.</p>
            ) : (
              <>
                <p style={{ fontFamily: F.body, fontSize: 11, fontWeight: 600, color: C.mink, textAlign: "center", lineHeight: 1.4, maxWidth: 200 }}>Another neighbour is picking this up. Item may become available if they don&rsquo;t collect.</p>
                <button onClick={e => { e.stopPropagation(); if (!saved) onToggleSave(item.id); }} style={{ padding: "6px 13px", borderRadius: 999, border: "1.5px solid " + (saved ? C.green + "40" : C.ink + "30"), background: saved ? C.greenMist : C.paper, color: saved ? C.greenDeep : C.ink, fontFamily: F.head, fontSize: 11, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}>
                  {saved ? (<><Check size={11} strokeWidth={2.8}/> You&rsquo;ll be notified</>) : (<><Bell size={11}/> Notify me if available</>)}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div style={{ padding: isMobile ? "12px 16px 16px" : "14px 18px 18px", display: "flex", flexDirection: "column", flex: 1 }}>
        {fromPeek && (
          <p style={{ display: "inline-flex", alignItems: "center", gap: 5, fontFamily: CARD.font, fontSize: 10, fontWeight: 800, color: C.amberDeep, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 6 }}>
            <Heart size={9} fill={C.amber} stroke={C.amber} strokeWidth={0}/> Saved from your Sneak Peek
          </p>
        )}
        <h3 style={{ fontFamily: CARD.font, fontSize: isMobile ? 16 : 18, fontWeight: 700, color: CARD.ink, letterSpacing: "-0.01em", lineHeight: 1.3, marginBottom: 6, overflowWrap: "anywhere" }}>{item.t}</h3>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 12 }}>
          {/* Price keeps priceColor() so a $0 listing still reads "Free" in
              claret — the handoff's green is the price colour, not a rule
              that every price is green. */}
          <span style={{ fontFamily: CARD.font, fontSize: isMobile ? 21 : 24, fontWeight: 750, color: priceColor(item.p, CARD.green), letterSpacing: "-0.02em", lineHeight: 1.1 }}>{priceText(item.p)}</span>
          {item.op && <span style={{ fontFamily: CARD.font, fontSize: 13, fontWeight: 500, color: CARD.muted, textDecoration: "line-through" }}>${item.op}</span>}
          {discount && <span style={{ fontFamily: CARD.font, fontSize: 11, fontWeight: 700, color: C.amberDeep, background: C.amberMist, padding: "3px 8px", borderRadius: 6 }}>Save {discount}%</span>}
          {/* Seller's average rating, opposite the price. Only drawn once a
              buyer has actually rated them — an unrated seller shows nothing
              rather than a default score that would read as a real one. */}
          {typeof item.sellerRating === "number" && (
            <span
              title={"Rated " + item.sellerRating.toFixed(1) + " of 5 across " + item.sellerRatingCount + " completed pickup" + (item.sellerRatingCount === 1 ? "" : "s")}
              style={{ marginLeft: "auto", alignSelf: "center", display: "flex", alignItems: "center", gap: 3, fontFamily: CARD.font, fontSize: 13, fontWeight: 650, color: CARD.ink }}
            >
              <Star size={13} fill={C.amber} strokeWidth={0} style={{ color: C.amber }}/> {item.sellerRating.toFixed(1)}
            </span>
          )}
        </div>

        {/* Seller row — avatar beside a stacked name + metadata line, the way
            the handoff lays it out. The distance used to sit far right on its
            own; it belongs with the seller, since it's their distance. */}
        <div style={{ paddingTop: 12, borderTop: "1px solid " + CARD.border, display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <UserAvatar avatar={item.sellerAvatar} name={item.seller} size={32} decorative initialsBg={avatarBg(item.seller)} fontFamily={CARD.font} fontWeight={700} fontSize={12}/>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: CARD.font, fontSize: 14, fontWeight: 650, color: CARD.ink, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.seller}</div>
            <div style={{ fontFamily: CARD.font, fontSize: 12, fontWeight: 450, color: CARD.muted, lineHeight: 1.4, display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
              <span>Neighbour</span>
              {sellerPlace && (
                <>
                  <span aria-hidden="true">·</span>
                  <MapPin size={11} style={{ flexShrink: 0 }}/>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sellerPlace}</span>
                </>
              )}
            </div>
          </div>
        </div>
        {/* No pickup hours on the listing card: buyers see the schedule on
            the item page (ItemDetail's Pickup availability), not here. */}

        <button
          onClick={e => {
            e.stopPropagation();
            // Own listing: the only action worth offering is the one that
            // actually does something — jump to the Seller view to manage it.
            // Falls back to opening the detail, which carries the same switch.
            if (isOwn) { if (onSwitchRole) onSwitchRole(); else if (onOpen) onOpen(); return; }
            if (isCountered) { if (onOpenClaimThread) onOpenClaimThread(myClaim); else if (onOpen) onOpen(); return; }
            if (ctaDisabled) { if (isPreview && onOpen) onOpen(); return; }
            if (onClaimNow) onClaimNow(); else if (onOpen) onOpen();
          }}
          disabled={!isOwn && (isClaimed || (hasPendingOffer && !isCountered))}
          onMouseEnter={() => setCtaHovered(true)}
          onMouseLeave={() => setCtaHovered(false)}
          className="cta-primary"
          style={{
            width: "100%",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            minHeight: 44, padding: "0 12px", borderRadius: 12,
            border: isOwn ? "1px solid " + CARD.border : "none",
            background: isOwn ? C.paper : isPreview ? C.sand : hasPendingOffer ? C.amberMist : isClaimedByMe ? C.greenMist : (ctaHovered && !ctaDisabled ? CARD.greenHover : ctaBg),
            color: isOwn ? CARD.ink : isPreview ? CARD.muted : hasPendingOffer ? C.amberDeep : isClaimedByMe ? C.greenDeep : "#fff",
            fontFamily: CARD.font, fontSize: 15, fontWeight: 700,
            cursor: (!isOwn && (isClaimed || (hasPendingOffer && !isCountered))) ? "not-allowed" : "pointer",
            opacity: (isClaimed && !isOwn && !isClaimedByMe) ? 0.4 : 1,
            marginTop: "auto",
            // The handoff asks for a flat button; the 2px underglow that gave
            // the old CTA its weight is gone now that the label carries it.
            boxShadow: "none",
          }}
        >
          {isOwn
            ? <><Package size={16}/> Manage in Seller view</>
            : isPreview
              ? <><Clock size={16}/> Opens {dropOpenDay()} {dropOpenHour()}</>
              : hasPendingOffer
                ? (isCountered ? <><RefreshCw size={16}/> {claimUi.cta}</> : <><Clock size={16}/> Waiting for seller</>)
                : isClaimedByMe
                  ? <><Clock size={16}/> Pickup pending</>
                  : <><ShoppingBag size={16} strokeWidth={2}/> {ctaLabel}</>}
        </button>
      </div>
    </article>
  );
}

/* ============================================================
   PREVIEW STRIP (Between Drops only)
   ============================================================ */
/* ============================================================
   PREVIEW ITEM DETAIL — read-only Sneak Peek view
   Shown when user taps a card under "Dropping this Saturday".
   No Claim, no Ask. Save button is the only action.
   ============================================================ */
function PreviewItemDetail({ item, onBack, savedPreview, togglePreview, currentUserId = null }) {
  const { isMobile } = useViewport();
  const isSaved = savedPreview.has(item.id);
  const isOwn = isOwnListing(item, currentUserId);

  // Multi-photo gallery, same mechanics as ItemDetail (BUG-066/068): hero +
  // arrows + thumbnail strip, wrapping at both ends, arrow keys bound while
  // this view is open. A Sneak Peek is the one look a buyer gets before
  // Saturday, so showing one photo out of five was the costliest place to
  // drop them.
  const galleryPhotos = Array.isArray(item.photos) ? item.photos.filter(Boolean) : [];
  const hasMultiplePhotos = galleryPhotos.length > 1;
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const safeIdx = Math.min(activePhotoIdx, Math.max(0, galleryPhotos.length - 1));
  const heroSrc = galleryPhotos[safeIdx] || item.img;
  const goPrev = useCallback(() => {
    if (galleryPhotos.length <= 1) return;
    setActivePhotoIdx((idx) => (idx - 1 + galleryPhotos.length) % galleryPhotos.length);
  }, [galleryPhotos.length]);
  const goNext = useCallback(() => {
    if (galleryPhotos.length <= 1) return;
    setActivePhotoIdx((idx) => (idx + 1) % galleryPhotos.length);
  }, [galleryPhotos.length]);
  useEffect(() => {
    if (!hasMultiplePhotos) return;
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft")  { e.preventDefault(); goPrev(); }
      if (e.key === "ArrowRight") { e.preventDefault(); goNext(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasMultiplePhotos, goPrev, goNext]);

  return (
    <div style={{ paddingBottom: 40 }}>
      <button onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 999, border: "1.5px solid " + C.fawn, background: C.paper, cursor: "pointer", fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.mink, marginBottom: 24 }}>
        <ArrowLeft size={14}/> Back
      </button>

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 380px", gap: isMobile ? 24 : 40, alignItems: "start" }}>
        {/* Image area with locked-preview styling */}
        <div>
          {/* Same fill + height cap as the live item detail hero: the photo
              covers the whole box (cropping what doesn't fit, never
              stretching), as on the Shelf. It used to be contained with
              padding, which left beige bands beside any photo whose shape
              didn't match the box. The muted filter stays: it's the
              "not live yet" cue the queued cards share. */}
          <div style={{ position: "relative", aspectRatio: "4/3", maxHeight: isMobile ? 340 : 480, borderRadius: 24, background: "linear-gradient(135deg, " + C.amberMist + " 0%, " + C.sand + " 100%)", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid " + C.fawn + "80", marginBottom: 24, overflow: "hidden" }}>
            <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, transparent 40%, " + C.amber + "12 100%)", pointerEvents: "none" }}/>
            <ItemImage
              src={heroSrc}
              emojiSize={160}
              imgStyle={{ filter: "saturate(0.85)", opacity: 0.92 }}
              spanStyle={{ filter: "saturate(0.85)", opacity: 0.92 }}
            />

            {hasMultiplePhotos && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous photo"
                  style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", width: isMobile ? 38 : 44, height: isMobile ? 38 : 44, borderRadius: "50%", border: "1px solid " + C.fawn, background: "rgba(255,255,255,0.92)", backdropFilter: "blur(6px)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: C.ink, boxShadow: "0 2px 8px rgba(31,29,25,0.12)", zIndex: 2 }}
                >
                  <ChevronLeft size={isMobile ? 18 : 22} strokeWidth={2.4}/>
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next photo"
                  style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", width: isMobile ? 38 : 44, height: isMobile ? 38 : 44, borderRadius: "50%", border: "1px solid " + C.fawn, background: "rgba(255,255,255,0.92)", backdropFilter: "blur(6px)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: C.ink, boxShadow: "0 2px 8px rgba(31,29,25,0.12)", zIndex: 2 }}
                >
                  <ChevronRight size={isMobile ? 18 : 22} strokeWidth={2.4}/>
                </button>
                <span style={{ position: "absolute", bottom: 14, right: 14, display: "flex", alignItems: "center", gap: 5, padding: "5px 11px", borderRadius: 999, background: "rgba(31,29,25,0.75)", backdropFilter: "blur(6px)", color: "#fff", fontFamily: F.head, fontSize: 11, fontWeight: 700 }}>
                  {safeIdx + 1} / {galleryPhotos.length}
                </span>
              </>
            )}

            {/* Drop-day banner — bigger version of the card badge */}
            <div style={{ position: "absolute", top: 18, left: 18, padding: "8px 14px", borderRadius: 999, background: C.amber, color: "#fff", fontFamily: F.head, fontSize: 12, fontWeight: 900, letterSpacing: "0.1em", display: "flex", alignItems: "center", gap: 6, boxShadow: "0 3px 10px " + C.amber + "55" }}>
              <Clock size={12} strokeWidth={2.6}/>
              DROPS {dropOpenDay().toUpperCase()} {dropOpenHourBadge()}
            </div>
          </div>

          {/* Thumbnail strip — amber ring on the active thumb to stay inside
              the Sneak Peek palette rather than ItemDetail's green. */}
          {hasMultiplePhotos && (
            <div className="preview-scroll" aria-label="Item photos" style={{ display: "flex", gap: isMobile ? 8 : 10, marginBottom: isMobile ? 16 : 24, marginTop: -8, overflowX: "auto", paddingBottom: 6, scrollbarWidth: "thin" }}>
              {galleryPhotos.map((src, i) => {
                const isActive = i === safeIdx;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActivePhotoIdx(i)}
                    aria-label={`Show photo ${i + 1} of ${galleryPhotos.length}`}
                    aria-pressed={isActive}
                    style={{ flex: "0 0 auto", width: isMobile ? 64 : 78, height: isMobile ? 64 : 78, borderRadius: 12, border: isActive ? `2.5px solid ${C.amber}` : `1.5px solid ${C.fawn}`, boxShadow: isActive ? `0 4px 12px ${C.amber}33` : "none", padding: 0, background: C.paper, overflow: "hidden", cursor: "pointer", transition: "border-color 150ms, box-shadow 150ms, transform 150ms", transform: isActive ? "scale(1.02)" : "scale(1)" }}
                  >
                    <ItemImage
                      src={src}
                      emojiSize={28}
                      imgStyle={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    />
                  </button>
                );
              })}
            </div>
          )}

          {/* Why this is a preview — context strip */}
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "14px 16px", borderRadius: 14, background: C.amberMist, border: "1px solid " + C.amber + "1F", marginBottom: 18 }}>
            <Info size={16} style={{ color: C.amberDeep, flexShrink: 0, marginTop: 2 }}/>
            <div>
              <p style={{ fontFamily: F.head, fontSize: 13, fontWeight: 800, color: C.ink, marginBottom: 3 }}>This is a Sneak Peek</p>
              <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.mink, lineHeight: 1.5 }}>
                The item isn't claimable yet. Save it now and we'll notify you the moment {dropOpenDay()}'s Drop opens at {dropOpenHour()}. Then claim it: the seller chooses from every claim, so there&apos;s no rush to be first.
              </p>
            </div>
          </div>

          {/* Item facts */}
          <div style={{ padding: 22, borderRadius: 18, background: C.paper, border: "1px solid " + C.fawn + "80" }}>
            <h3 style={{ fontFamily: F.head, fontSize: 13, fontWeight: 800, color: C.mink, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 12 }}>What we know so far</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
              <div>
                <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.ash, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 3 }}>Category</p>
                <p style={{ fontFamily: F.body, fontSize: 14, fontWeight: 700, color: C.ink }}>{item.cat}</p>
              </div>
              <div>
                <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.ash, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 3 }}>Approximate price</p>
                <p style={{ fontFamily: F.body, fontSize: 14, fontWeight: 700, color: C.ink }}>Around ${item.estPrice}</p>
              </div>
              <div>
                <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.ash, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 3 }}>Neighbourhood</p>
                <p style={{ fontFamily: F.body, fontSize: 14, fontWeight: 700, color: C.ink }}>{item.hood}</p>
              </div>
              <div>
                <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.ash, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 3 }}>Distance</p>
                <p style={{ fontFamily: F.body, fontSize: 14, fontWeight: 700, color: C.ink }}>{item.dist}</p>
              </div>
            </div>
            <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.ash, fontStyle: "italic", marginTop: 14, lineHeight: 1.5 }}>
              Final details, condition notes and exact price will be posted {dropOpenDay()} by {dropOpenHour()}.
            </p>
          </div>
        </div>

        {/* Right rail — Save action + seller card */}
        <aside>
          <div style={{ position: "sticky", top: 88, display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Title + price */}
            <div>
              <span style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.amberDeep, letterSpacing: "0.12em", textTransform: "uppercase", display: "inline-block", marginBottom: 8 }}>Sneak Peek</span>
              <h1 style={{ fontFamily: F.head, fontSize: 26, fontWeight: 900, color: C.ink, letterSpacing: "-0.022em", lineHeight: 1.15, marginBottom: 8 }}>{item.t}</h1>
              <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.mink, marginBottom: 14, display: "flex", alignItems: "center", gap: 7 }}>
                <UserAvatar avatar={item.sellerAvatar} name={item.seller} size={24} decorative initialsBg={avatarBg(item.seller)} fontFamily={F.head} fontSize={9}/>
                <span>Listed by <b style={{ color: C.ink, fontWeight: 800 }}>{item.seller}</b></span>
              </p>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
                <span style={{ fontFamily: F.head, fontSize: 12, fontWeight: 700, color: C.ash, letterSpacing: "0.08em", textTransform: "uppercase" }}>Around</span>
                <span style={{ fontFamily: F.head, fontSize: 36, fontWeight: 900, color: C.ink, letterSpacing: "-0.025em" }}>${item.estPrice}</span>
              </div>
            </div>

            {/* Your own queued listing: no Save, the note the item view shows. */}
            {isOwn && (
              <div style={{ padding: 14, borderRadius: 14, border: "1px solid " + C.amber + "55", background: C.amberMist }}>
                <p style={{ fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.amberDeep, marginBottom: 4 }}>This is your listing</p>
                <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink, lineHeight: 1.5 }}>It&apos;s queued for the Drop. Manage it in the Seller view.</p>
              </div>
            )}

            {/* Primary CTA — Save / Saved */}
            {!isOwn && <button onClick={() => togglePreview(item.id)} className="cta-primary" style={{
              width: "100%", padding: "16px 0", borderRadius: 14, border: "none",
              background: isSaved ? C.amberMist : C.amber,
              color: isSaved ? C.amberDeep : "#fff",
              fontFamily: F.head, fontSize: 15, fontWeight: 900, cursor: "pointer",
              boxShadow: isSaved ? "none" : "0 3px 0 " + C.amberDeep,
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              border: isSaved ? "1.5px solid " + C.amber + "60" : "none",
              transition: "all 150ms",
            }}>
              {isSaved
                ? <><Check size={18}/> Saved for Saturday</>
                : <><Heart size={18}/> Save for Saturday</>}
            </button>}

            {/* Saved state — what happens next */}
            {isSaved && !isOwn && (
              <div className="fade-in" style={{ padding: "14px 16px", borderRadius: 14, background: C.amberMist + "80", border: "1px solid " + C.amber + "30" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <div style={{ width: 28, height: 28, borderRadius: "50%", background: C.amber, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Bell size={13} style={{ color: "#fff" }}/>
                  </div>
                  <p style={{ fontFamily: F.head, fontSize: 13, fontWeight: 800, color: C.ink }}>You're on the list</p>
                </div>
                <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.mink, lineHeight: 1.55 }}>
                  We'll send you a notification {dropOpenDay()} at <b style={{ color: C.ink, fontWeight: 800 }}>{dropOpenHour()}</b> when this goes live. No need to rush: the seller chooses from every claim.
                </p>

              </div>
            )}

            {/* What you can't do yet — honest framing */}
            {!isSaved && (
              <div style={{ padding: "12px 14px", borderRadius: 12, background: C.sand, border: "1px solid " + C.fawn }}>
                <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.mink, lineHeight: 1.55 }}>
                  You can't claim or message about this item until the Drop opens. Save it to be reminded the moment it goes live.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ============================================================
   SNEAK PEEK CARD PARTS — shared by PreviewStrip and SneakPeekListPage
   ============================================================ */
// ItemCard's type scale, so a queued item reads the same as a live one. Only
// the amber "not yet live" framing (badge, haze, border) stays peek-specific.
function sneakCardType(isMobile) {
  return {
    category: { fontFamily: CARD.font, fontSize: 11, fontWeight: 700, color: C.mink, padding: "3px 8px", borderRadius: 999, background: C.sand, letterSpacing: "0.04em" },
    // Two lines at most, and always two reserved (lineHeight 1.3 → 2.6em), so
    // every card has the same natural height: cards in a row line up without
    // being stretched, and a one-line title doesn't leave a gap further down.
    title:    { fontFamily: CARD.font, fontSize: isMobile ? 16 : 18, fontWeight: 700, color: CARD.ink, letterSpacing: "-0.01em", lineHeight: 1.3, marginBottom: 6, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: "2.6em" },
    sellerRow: { display: "flex", alignItems: "baseline", gap: 5, minWidth: 0, marginBottom: 12 },
    seller:   { fontFamily: CARD.font, fontSize: 14, fontWeight: 650, color: CARD.ink, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    place:    { fontFamily: CARD.font, fontSize: 12, fontWeight: 450, color: CARD.muted, lineHeight: 1.4, whiteSpace: "nowrap" },
    around:   { fontFamily: CARD.font, fontSize: 11, fontWeight: 700, color: CARD.muted, letterSpacing: "0.06em", textTransform: "uppercase" },
    price: (p) => ({ fontFamily: CARD.font, fontSize: isMobile ? 21 : 24, fontWeight: 750, color: priceColor(p, CARD.green), letterSpacing: "-0.02em", lineHeight: 1.1 }),
  };
}

// Share + save, top right of the photo. Share is the shared ItemShareButton
// (as on ItemCard), with a 44px tap area around its 32px disc. Neither opens
// the preview.
function SneakPeekCardActions({ item, isSaved, onToggleSave, isOwn = false }) {
  const round = { width: 32, height: 32, borderRadius: "50%", border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: "0 2px 6px rgba(31,29,25,0.15)", transition: "all 150ms" };
  return (
    <div style={{ position: "absolute", top: 8, right: 8, display: "flex", gap: 8 }}>
      <ItemShareButton item={shareableOf(item)} look="chip" className="h-8 w-8"/>
      {/* Not on your own listing (isOwnListing). */}
      {!isOwn && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onToggleSave(item.id); }}
          aria-label={isSaved ? "Remove from Saturday saves" : "Save for Saturday"}
          aria-pressed={isSaved}
          title={isSaved ? "Saved for Saturday" : "Save for Saturday"}
          style={{ ...round, background: isSaved ? C.amber : "rgba(255,255,255,0.92)", color: isSaved ? "#fff" : C.ink }}
        >
          <Heart size={15} strokeWidth={2.4} fill={isSaved ? "#fff" : "none"}/>
        </button>
      )}
    </div>
  );
}

/* ============================================================
   SNEAK PEEK LIST PAGE — full grid of items dropping Saturday
   ============================================================ */
function SneakPeekListPage({ savedPreview, togglePreview, onPreviewItem, onBack, sneakPeekSource = null, currentUserId = null }) {
  const { isMobile } = useViewport();
  const type = sneakCardType(isMobile);
  const [filter, setFilter] = useState("all"); // "all" | "saved"
  // Use the live API-sourced sneak peek when provided (authed user); fall
  // back to the hardcoded demo array only when nothing was passed (i.e.
  // /preview/buyer-dashboard runs without auth).
  const source = Array.isArray(sneakPeekSource) ? sneakPeekSource : sneakPeekItems;
  const items = filter === "saved" ? source.filter(i => savedPreview.has(i.id)) : source;
  const savedCount = source.filter(i => savedPreview.has(i.id)).length;

  return (
    <div style={{ paddingBottom: 40 }}>
      <button onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 999, border: "1.5px solid " + C.fawn, background: C.paper, cursor: "pointer", fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.mink, marginBottom: 24 }}>
        <ArrowLeft size={14}/> Back
      </button>

      {/* Header — the same filled pill the Discover strip now uses, so
          "See all sneak peeks" doesn't land on a weaker version of the
          header it was clicked from. Stays an <h1> because this is a page,
          not a section of one, so SectionHeader's <h2> isn't right here. */}
      <div style={{ marginBottom: 28 }}>
        {/* Same amberDeep as the Remind me button (and the Discover header's pill). */}
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 10, padding: "6px 14px 6px 11px", background: C.amberDeep, borderRadius: 999, boxShadow: "0 2px 10px " + C.amberDeep + "55" }}>
          <span style={{ position: "relative", display: "inline-flex", width: 10, height: 10 }}>
            <span style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "#fff", opacity: 0.6, animation: "pulseLive 1.5s ease-in-out infinite" }}/>
            <span style={{ position: "relative", width: 10, height: 10, borderRadius: "50%", background: "#fff", boxShadow: "0 0 0 2px " + C.amberDeep }}/>
          </span>
          <span style={{ fontFamily: F.head, fontSize: 11, fontWeight: 900, color: "#fff", letterSpacing: "0.18em", textTransform: "uppercase" }}>Sneak peek</span>
        </div>
        <h1 style={{ fontFamily: F.head, fontSize: 32, fontWeight: 900, color: C.ink, letterSpacing: "-0.025em", lineHeight: 1.1, marginBottom: 6 }}>Dropping this Saturday</h1>
        <p style={{ fontFamily: F.body, fontSize: 15, fontWeight: 500, color: C.mink, maxWidth: 640 }}>
          A curated preview of what your neighbours are bringing. Save anything that catches your eye and we'll send a notification the moment the Drop opens.
        </p>
      </div>

      {/* Filter pills + counts */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 24, flexWrap: "wrap", rowGap: 12 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button onClick={() => setFilter("all")} style={{
            padding: "9px 16px", borderRadius: 999,
            border: "1.5px solid " + (filter === "all" ? C.ink : C.fawn),
            background: filter === "all" ? C.ink : C.paper,
            color: filter === "all" ? "#fff" : C.mink,
            fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: "pointer",
          }}>
            All items <span style={{ fontWeight: 600, opacity: 0.7 }}>· {source.length}</span>
          </button>
          <button onClick={() => setFilter("saved")} style={{
            padding: "9px 16px", borderRadius: 999,
            border: "1.5px solid " + (filter === "saved" ? C.amber : C.fawn),
            background: filter === "saved" ? C.amber : C.paper,
            color: filter === "saved" ? "#fff" : C.mink,
            fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: "pointer",
            display: "flex", alignItems: "center", gap: 6,
          }}>
            <Heart size={13} fill={filter === "saved" ? "#fff" : "none"} strokeWidth={2.4}/>
            Saved <span style={{ fontWeight: 600, opacity: 0.7 }}>· {savedCount}</span>
          </button>
        </div>
        <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.mink, margin: 0 }}>
          Drop opens <b style={{ color: C.ink, fontWeight: 800 }}>{dropOpenFull()}</b>
        </p>
      </div>

      {/* Grid */}
      {items.length === 0 ? (
        source.length === 0 ? (
          // No queued items at all — different copy from "filtered to Saved
          // but you haven't saved anything yet."
          <div style={{ padding: "60px 20px", textAlign: "center", borderRadius: 18, background: C.sand, border: "1px solid " + C.fawn }}>
            <Package size={32} style={{ color: C.smoke, margin: "0 auto 12px", display: "block" }} strokeWidth={1.8}/>
            <p style={{ fontFamily: F.head, fontSize: 16, fontWeight: 800, color: C.ink, marginBottom: 6 }}>No sneak peeks yet</p>
            <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.mink, marginBottom: 16 }}>Neighbours haven&apos;t queued items for this {"Saturday's"} Drop yet. Check back later.</p>
          </div>
        ) : (
          <div style={{ padding: "60px 20px", textAlign: "center", borderRadius: 18, background: C.sand, border: "1px solid " + C.fawn }}>
            <Heart size={32} style={{ color: C.smoke, margin: "0 auto 12px", display: "block" }} strokeWidth={1.8}/>
            <p style={{ fontFamily: F.head, fontSize: 16, fontWeight: 800, color: C.ink, marginBottom: 6 }}>No saved items yet</p>
            <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.mink, marginBottom: 16 }}>Save items from the preview to be reminded Saturday morning.</p>
            <button onClick={() => setFilter("all")} style={{ padding: "10px 18px", borderRadius: 999, border: "none", background: C.ink, color: "#fff", fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: "pointer" }}>
              Browse all sneak peeks
            </button>
          </div>
        )
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
          {items.map((item, i) => {
            const isSaved = savedPreview.has(item.id);
            return (
              <article key={item.id} onClick={() => onPreviewItem(item)} className="fade-in dy-card-lift" style={{
                borderRadius: 18, background: C.paper,
                border: "1px solid " + (isSaved ? C.amber : C.fawn + "80"),
                boxShadow: isSaved ? "0 2px 0 " + C.amberMist : "0 1px 0 " + C.fawn + "60",
                overflow: "hidden",
                animationDelay: (i * 30) + "ms",
                cursor: "pointer",
                display: "flex", flexDirection: "column",
                transition: "all 180ms",
                position: "relative",
              }}>
                <div style={{ position: "relative", aspectRatio: "4/3", background: "linear-gradient(135deg, " + C.amberMist + " 0%, " + C.sand + " 100%)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                  <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, transparent 40%, " + C.amber + "12 100%)" }}/>
                  <ItemImage
                    src={item.img}
                    emojiSize={60}
                    imgStyle={{ filter: "saturate(0.85)", opacity: 0.92 }}
                    spanStyle={{ filter: "saturate(0.85)", opacity: 0.92 }}
                  />
                  <div style={{ position: "absolute", top: 10, left: 10, padding: "4px 9px", borderRadius: 999, background: C.amber, color: "#fff", fontFamily: F.head, fontSize: 10, fontWeight: 900, letterSpacing: "0.08em", display: "flex", alignItems: "center", gap: 4, boxShadow: "0 2px 6px " + C.amber + "50" }}>
                    <Clock size={10} strokeWidth={2.6}/> {dropOpenDay(true).toUpperCase()} {dropOpenHourBadge()}
                  </div>
                  <SneakPeekCardActions item={item} isSaved={isSaved} onToggleSave={togglePreview} isOwn={isOwnListing(item, currentUserId)}/>
                </div>
                <div style={{ padding: "14px 16px 16px", display: "flex", flexDirection: "column", flex: 1 }}>
                  <span style={{ ...type.category, alignSelf: "flex-start", marginBottom: 8 }}>{item.cat}</span>
                  <h3 style={type.title}>{item.t}</h3>
                  <p style={{ ...type.sellerRow, display: "flex", alignItems: "center", gap: 6 }}>
                    <UserAvatar avatar={item.sellerAvatar} name={item.seller} size={22} decorative initialsBg={avatarBg(item.seller)} fontFamily={CARD.font} fontWeight={700} fontSize={9}/>
                    <span style={type.seller}>{memberFirstName(item.seller, "Seller")}</span>
                    <span style={type.place}>· {item.dist}</span>
                  </p>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                    {!isFreePrice(item.estPrice) && <span style={type.around}>Around</span>}
                    <span style={type.price(item.estPrice)}>{priceText(item.estPrice)}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PreviewStrip({ savedPreview, togglePreview, onPreviewItem, onSeeAllPreviews, sneakPeekSource = null, currentUserId = null }) {
  // "Sneak Peek from Saturday's Drop" — item-centric preview that turns
  // mid-week browsing into a real Saturday-morning hit list.
  //
  // Each card represents an item dropping Saturday. Buyers save items
  // (not sellers) to a watchlist so they wake up knowing exactly what to claim.
  //
  // Visual language: amber "SAT 8AM" badge + soft lock overlay on photos to
  // signal these are not-yet-live previews, distinct from live item cards.

  // Live data flows in via `sneakPeekSource`; fall back to the demo array
  // when no source is provided (i.e. /preview/buyer-dashboard).
  const source = Array.isArray(sneakPeekSource) ? sneakPeekSource : sneakPeekItems;
  const { isMobile } = useViewport();
  const type = sneakCardType(isMobile);

  // Hide the whole section when there's nothing to preview. Authed users
  // with zero queued items shouldn't see a header with no content beneath
  // — that reads as broken UI.
  if (source.length === 0) return null;

  return (
    <section className="fade-in">
      {/* Was a hand-rolled header — a thin amber rule plus small amber text —
          which read as a caption next to "Available now" and "Live Drop",
          both of which use SectionHeader's filled pill. Same component now,
          so the three sections carry equal weight and can't drift apart
          again. Amber keeps it the Sneak Peek colour, and the pulse reads as
          anticipation for something that hasn't opened yet. */}
      <SectionHeader
        eyebrow="Sneak peek"
        eyebrowBg={C.amberDeep}
        pulse={true}
        title="Dropping this Saturday"
        titleStyle={REFRESHED_HEADING}
        subtitle="A curated preview of what neighbours are bringing. Save anything that catches your eye and we'll highlight it the moment the Drop opens."
        action={{ label: "See all sneak peeks", onClick: onSeeAllPreviews }}
      />

      {/* Horizontal scroll of item preview cards */}
      <div className="preview-scroll" style={{ display: "flex", gap: 14, overflowX: "auto", paddingBottom: 12, paddingTop: 4, scrollbarWidth: "thin", scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch", scrollPadding: "0 16px" }}>
        {source.map((item, i) => {
          const isSaved = savedPreview.has(item.id);
          return (
            <article key={item.id} onClick={() => onPreviewItem && onPreviewItem(item)} className="fade-in dy-card-lift" style={{
              flexShrink: 0,
              width: "min(220px, calc(85vw - 24px))",
              scrollSnapAlign: "start",
              borderRadius: 18,
              background: C.paper,
              border: "1px solid " + (isSaved ? C.amber : C.fawn + "80"),
              boxShadow: isSaved ? "0 2px 0 " + C.amberMist : "0 1px 0 " + C.fawn + "60",
              overflow: "hidden",
              animationDelay: (i * 40) + "ms",
              transition: "all 180ms",
              display: "flex",
              flexDirection: "column",
              cursor: "pointer",
            }}>
              {/* Photo preview — locked/anticipation styling */}
              <div style={{
                position: "relative",
                aspectRatio: "4/3",
                background: "linear-gradient(135deg, " + C.amberMist + " 0%, " + C.sand + " 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
              }}>
                {/* Soft amber haze overlay to signal "not yet live" */}
                <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, transparent 40%, " + C.amber + "12 100%)", pointerEvents: "none" }}/>

                {/* The emoji/photo */}
                <ItemImage
                  src={item.img}
                  emojiSize={54}
                  imgStyle={{ filter: "saturate(0.85)", opacity: 0.92 }}
                  spanStyle={{ filter: "saturate(0.85)", opacity: 0.92 }}
                />

                {/* SAT 8AM badge — top left */}
                <div style={{
                  position: "absolute",
                  top: 10,
                  left: 10,
                  padding: "4px 9px",
                  borderRadius: 999,
                  background: C.amber,
                  color: "#fff",
                  fontFamily: F.head,
                  fontSize: 10,
                  fontWeight: 900,
                  letterSpacing: "0.08em",
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  boxShadow: "0 2px 6px " + C.amber + "50",
                }}>
                  <Clock size={10} strokeWidth={2.6}/>
                  {dropOpenDay(true).toUpperCase()} {dropOpenHourBadge()}
                </div>

                {/* Share + save — top right */}
                <SneakPeekCardActions item={item} isSaved={isSaved} onToggleSave={togglePreview} isOwn={isOwnListing(item, currentUserId)}/>
              </div>

              {/* Card body — ItemCard's type scale (see sneakCardType) */}
              <div style={{ padding: "14px 16px 16px", display: "flex", flexDirection: "column", flex: 1 }}>
                <div style={{ marginBottom: 8 }}>
                  <span style={type.category}>{item.cat}</span>
                </div>

                <h3 style={type.title}>{item.t}</h3>

                <p style={{ ...type.sellerRow, display: "flex", alignItems: "center", gap: 6 }}>
                  <UserAvatar avatar={item.sellerAvatar} name={item.seller} size={22} decorative initialsBg={avatarBg(item.seller)} fontFamily={CARD.font} fontWeight={700} fontSize={9}/>
                  <span style={type.seller}>{memberFirstName(item.seller, "Seller")}</span>
                  <span style={type.place}>· {item.dist}</span>
                </p>

                {/* Price estimate — framed as approximate */}
                <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                  {!isFreePrice(item.estPrice) && <span style={type.around}>Around</span>}
                  <span style={type.price(item.estPrice)}>{priceText(item.estPrice)}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>

    </section>
  );
}

/* ============================================================
   SECTION HEADER
   ============================================================ */
// Heading treatment from the Saturday Drop banner (Point 14): Instrument
// Sans at its real bold, charcoal. Passed to SectionHeader as titleStyle by
// the Discover sections that have moved over to it.
const REFRESHED_HEADING = { fontWeight: 700, color: CARD.ink, letterSpacing: "-0.02em" };

function SectionHeader({ eyebrow, title, subtitle, action, eyebrowBg, eyebrowColor, pulse, titleStyle = null }) {
  return (
    <div style={{ padding: "44px 0 20px" }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
        <div>
          {eyebrow && (pulse ? (
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 10, padding: "6px 14px 6px 11px", background: eyebrowBg || C.green, borderRadius: 999, boxShadow: "0 2px 10px " + (eyebrowBg || C.green) + "55" }}>
              <span style={{ position: "relative", display: "inline-flex", width: 10, height: 10 }}>
                <span style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "#fff", opacity: 0.6, animation: "pulseLive 1.5s ease-in-out infinite" }}/>
                <span style={{ position: "relative", width: 10, height: 10, borderRadius: "50%", background: "#fff", boxShadow: "0 0 0 2px " + (eyebrowBg || C.green) }}/>
              </span>
              <span style={{ fontFamily: F.head, fontSize: 11, fontWeight: 900, color: "#fff", letterSpacing: "0.18em", textTransform: "uppercase" }}>{eyebrow}</span>
            </div>
          ) : (
            <p style={{ display: "inline-block", fontFamily: F.head, fontSize: 11, fontWeight: 800, color: eyebrowColor || C.green, letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 10, padding: "4px 11px", background: eyebrowBg || C.greenMist, borderRadius: 999 }}>{eyebrow}</p>
          ))}
          <h2 style={{ fontFamily: F.head, fontSize: 28, fontWeight: 900, color: C.ink, letterSpacing: "-0.025em", lineHeight: 1.1, marginBottom: subtitle ? 6 : 0, ...titleStyle }}>{title}</h2>
          {subtitle && <p style={{ fontFamily: F.body, fontSize: 14, fontWeight: 500, color: C.mink, lineHeight: 1.5 }}>{subtitle}</p>}
        </div>
        {action && (
          <button onClick={action.onClick} style={{ display: "flex", alignItems: "center", gap: 6, padding: "10px 18px", borderRadius: 999, border: "1.5px solid " + C.fawn, background: C.paper, fontSize: 13, fontWeight: 700, color: C.ink, cursor: "pointer", fontFamily: F.head, whiteSpace: "nowrap" }}>
            {action.label} <ChevronRight size={14}/>
          </button>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   EMPTY STATE
   ============================================================ */
// Skeleton card — same footprint and rhythm as an ItemCard so the layout
// doesn't shift on load. Shimmer is the `.skel` class on each block.
function ItemCardSkeleton({ index = 0 }) {
  return (
    <article className="skel-card fade-in" style={{ display: "flex", flexDirection: "column", animationDelay: Math.min(index * 50, 400) + "ms" }}>
      <div style={{ position: "relative", aspectRatio: "4/3", background: "linear-gradient(180deg, #FAF6EE 0%, #F0E9DC 100%)", overflow: "hidden" }}>
        <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 1, background: C.fawn, opacity: 0.6 }}/>
        <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: "38%", height: 1, background: C.fawn, opacity: 0.5 }}/>
        <svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
          <path d="M 0 28 L 100 12 L 100 28 Z" fill={C.fawn} opacity="0.55"/>
          <path d="M 200 28 L 100 12 L 100 28 Z" fill={C.fawn} opacity="0.45"/>
        </svg>
        <div className="skel" style={{ position: "absolute", inset: 0, opacity: 0.5, mixBlendMode: "multiply", borderRadius: 0 }}/>
        <div style={{ position: "absolute", top: 14, right: 14, width: 36, height: 36, borderRadius: "50%", background: C.paper, opacity: 0.75 }}/>
        <div className="skel" style={{ position: "absolute", top: 14, left: 14, width: 56, height: 22, borderRadius: 999 }}/>
      </div>
      <div style={{ padding: "14px 16px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="skel" style={{ height: 14, width: "78%", borderRadius: 6 }}/>
        <div className="skel" style={{ height: 11, width: "52%", borderRadius: 6 }}/>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
          <div className="skel" style={{ height: 18, width: 56, borderRadius: 6 }}/>
          <div className="skel" style={{ height: 22, width: 22, borderRadius: 999 }}/>
        </div>
        <div className="skel" style={{ height: 36, width: "100%", borderRadius: 12, marginTop: 4 }}/>
      </div>
    </article>
  );
}

function SectionSkeleton({ count = 4 }) {
  return (
    <section style={{ marginBottom: 28 }}>
      <div style={{ marginBottom: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="skel" style={{ height: 18, width: 92, borderRadius: 6 }}/>
        <div className="skel" style={{ height: 24, width: 280, borderRadius: 6 }}/>
        <div className="skel" style={{ height: 13, width: 360, borderRadius: 6 }}/>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
        {Array.from({ length: count }).map((_, i) => <ItemCardSkeleton key={i} index={i}/>)}
      </div>
    </section>
  );
}

function DiscoverSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading items">
      <SectionSkeleton count={8}/>
    </div>
  );
}

// Empty-state SVG illustrations — quiet line drawings, brand-colored, composed
// for the warm "still life" feel. Each conveys *why* the state is empty without
// resorting to a sad icon.
function EmptySavedIllustration() {
  return (
    <svg viewBox="0 0 132 132" xmlns="http://www.w3.org/2000/svg" style={{ width: "100%", height: "100%" }} aria-hidden="true">
      <defs>
        <linearGradient id="es-tag-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFEDC9"/>
          <stop offset="1" stopColor="#FFE4B0"/>
        </linearGradient>
      </defs>
      <ellipse cx="68" cy="118" rx="32" ry="4" fill={C.smoke} opacity="0.28"/>
      <path d="M 60 8 Q 64 22 70 32" fill="none" stroke={C.mink} strokeWidth="1.5" strokeLinecap="round"/>
      <g transform="rotate(-8 70 68)">
        <path d="M 38 38 L 86 38 L 102 60 L 86 96 L 38 96 Z" fill="url(#es-tag-grad)" stroke={C.amberDeep} strokeWidth="1.5" strokeLinejoin="round"/>
        <circle cx="46" cy="48" r="3.5" fill={C.paper} stroke={C.amberDeep} strokeWidth="1.2"/>
        <path d="M 64 64 C 64 60, 58 58, 58 64 C 58 70, 64 76, 68 80 C 72 76, 78 70, 78 64 C 78 58, 72 60, 72 64 Z" fill={C.amber} stroke={C.amberDeep} strokeWidth="1.4" strokeLinejoin="round"/>
        <line x1="42" y1="86" x2="92" y2="86" stroke={C.amberDeep} strokeWidth="0.8" strokeDasharray="2 2" opacity="0.5"/>
      </g>
    </svg>
  );
}

function EmptyClaimsIllustration() {
  return (
    <svg viewBox="0 0 132 132" xmlns="http://www.w3.org/2000/svg" style={{ width: "100%", height: "100%" }} aria-hidden="true">
      <defs>
        <linearGradient id="es-bag-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F5E1C2"/>
          <stop offset="1" stopColor="#E5C896"/>
        </linearGradient>
      </defs>
      <ellipse cx="66" cy="120" rx="38" ry="4" fill={C.smoke} opacity="0.28"/>
      <path d="M 32 50 L 32 110 Q 32 116 38 116 L 94 116 Q 100 116 100 110 L 100 50 Z" fill="url(#es-bag-grad)" stroke={C.amberDeep} strokeWidth="1.6" strokeLinejoin="round"/>
      <path d="M 32 50 L 50 36 L 82 36 L 100 50 Z" fill="#F8E8CB" stroke={C.amberDeep} strokeWidth="1.6" strokeLinejoin="round"/>
      <line x1="44" y1="50" x2="44" y2="116" stroke={C.amberDeep} strokeWidth="0.8" opacity="0.45"/>
      <line x1="88" y1="50" x2="88" y2="116" stroke={C.amberDeep} strokeWidth="0.8" opacity="0.45"/>
      <line x1="32" y1="50" x2="100" y2="50" stroke={C.amberDeep} strokeWidth="1.2" opacity="0.7"/>
      <path d="M 50 36 Q 56 28 62 36" fill="none" stroke={C.amberDeep} strokeWidth="1.4" strokeLinecap="round"/>
      <path d="M 70 36 Q 76 28 82 36" fill="none" stroke={C.amberDeep} strokeWidth="1.4" strokeLinecap="round"/>
      <circle cx="66" cy="80" r="14" fill={C.greenMist} stroke={C.green} strokeWidth="1.6"/>
      <path d="M 60 80 L 65 85 L 73 76" fill="none" stroke={C.greenDeep} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function EmptySellerIllustration() {
  return (
    <svg viewBox="0 0 132 132" xmlns="http://www.w3.org/2000/svg" style={{ width: "100%", height: "100%" }} aria-hidden="true">
      <defs>
        <linearGradient id="es-table-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#EDE8E0"/>
          <stop offset="1" stopColor="#D6CFC4"/>
        </linearGradient>
      </defs>
      <ellipse cx="66" cy="118" rx="46" ry="4" fill={C.smoke} opacity="0.30"/>
      <rect x="14" y="58" width="104" height="10" rx="2" fill="url(#es-table-grad)" stroke={C.mink} strokeWidth="1.4"/>
      <line x1="28" y1="68" x2="36" y2="114" stroke={C.mink} strokeWidth="2.2" strokeLinecap="round"/>
      <line x1="36" y1="68" x2="28" y2="114" stroke={C.mink} strokeWidth="2.2" strokeLinecap="round"/>
      <line x1="96" y1="68" x2="104" y2="114" stroke={C.mink} strokeWidth="2.2" strokeLinecap="round"/>
      <line x1="104" y1="68" x2="96" y2="114" stroke={C.mink} strokeWidth="2.2" strokeLinecap="round"/>
      <line x1="28" y1="98" x2="104" y2="98" stroke={C.mink} strokeWidth="1.2" opacity="0.6"/>
      <g transform="rotate(-4 66 36)">
        <rect x="38" y="22" width="56" height="28" rx="3" fill={C.paper} stroke={C.amber} strokeWidth="1.6"/>
        <text x="66" y="40" fontFamily="var(--font-instrument-sans), sans-serif" fontSize="9" fontWeight="900" fill={C.amberDeep} textAnchor="middle" letterSpacing="0.5">BACK SOON</text>
        <rect x="36" y="20" width="10" height="4" fill={C.amberSoft} opacity="0.7" transform="rotate(-15 41 22)"/>
        <rect x="86" y="20" width="10" height="4" fill={C.amberSoft} opacity="0.7" transform="rotate(15 91 22)"/>
      </g>
    </svg>
  );
}

function EmptySearchIllustration() {
  return (
    <svg viewBox="0 0 132 132" xmlns="http://www.w3.org/2000/svg" style={{ width: "100%", height: "100%" }} aria-hidden="true">
      <defs>
        <linearGradient id="es-box-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F5E1C2"/>
          <stop offset="1" stopColor="#D9B881"/>
        </linearGradient>
      </defs>
      <ellipse cx="66" cy="122" rx="42" ry="3.5" fill={C.smoke} opacity="0.30"/>
      <path d="M 28 70 L 28 116 L 104 116 L 104 70 Z" fill="url(#es-box-grad)" stroke={C.amberDeep} strokeWidth="1.6" strokeLinejoin="round"/>
      <path d="M 28 70 L 50 64 L 50 70 Z" fill="#E8C99A" stroke={C.amberDeep} strokeWidth="1.4" strokeLinejoin="round"/>
      <path d="M 104 70 L 82 64 L 82 70 Z" fill="#E8C99A" stroke={C.amberDeep} strokeWidth="1.4" strokeLinejoin="round"/>
      <rect x="50" y="68" width="32" height="6" fill={C.mink} opacity="0.5"/>
      <line x1="66" y1="74" x2="66" y2="116" stroke={C.amberDeep} strokeWidth="0.8" opacity="0.4"/>
      <g transform="rotate(-18 86 50)">
        <circle cx="86" cy="50" r="22" fill={C.paper} fillOpacity="0.85" stroke={C.green} strokeWidth="2.4"/>
        <circle cx="86" cy="50" r="22" fill="none" stroke={C.greenDeep} strokeWidth="0.6" opacity="0.4"/>
        <ellipse cx="78" cy="42" rx="6" ry="3" fill={C.paper} opacity="0.7"/>
        <line x1="102" y1="66" x2="118" y2="84" stroke={C.green} strokeWidth="5" strokeLinecap="round"/>
        <line x1="102" y1="66" x2="118" y2="84" stroke={C.greenDeep} strokeWidth="2" strokeLinecap="round" opacity="0.5"/>
      </g>
    </svg>
  );
}

function EmptyState({ icon: Icon, illustration, title, message, cta, onCtaClick, accent }) {
  const accentColor = accent || C.amber;
  const accentDeep =
    accentColor === C.green ? C.greenDeep :
    accentColor === C.amber ? C.amberDeep :
    accentColor;
  return (
    // Padding and illustration trimmed (72/64 → 48/44, 132 → 104): the card
    // was tall enough on a desktop viewport to reach down over the hills
    // backdrop and hide the village behind it. Transparent background rather
    // than C.paper so the hills read through the lower edge, which is what
    // makes it sit on the landscape instead of masking it.
    <div style={{ textAlign: "center", padding: "48px 24px 44px", background: "transparent", borderRadius: 24, border: "1.5px dashed " + C.fawn, position: "relative", overflow: "hidden" }}>
      <div aria-hidden="true" style={{ position: "absolute", top: -40, left: "50%", transform: "translateX(-50%)", width: 280, height: 200, borderRadius: "50%", background: "radial-gradient(ellipse at center, " + accentColor + "12 0%, transparent 70%)", filter: "blur(12px)", pointerEvents: "none" }}/>
      <div style={{ position: "relative" }}>
        {illustration ? (
          <div style={{ width: 104, height: 104, margin: "0 auto 18px", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {illustration}
          </div>
        ) : Icon ? (
          <div style={{ width: 72, height: 72, borderRadius: "50%", background: C.sand, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 18px", border: "1.5px solid " + C.amberSoft }}>
            <Icon size={30} style={{ color: C.amber }}/>
          </div>
        ) : null}
        <h3 style={{ fontFamily: F.head, fontSize: 20, fontWeight: 900, color: C.ink, marginBottom: 8, letterSpacing: "-0.01em" }}>{title}</h3>
        <p style={{ fontFamily: F.body, fontSize: 14, fontWeight: 500, color: C.mink, marginBottom: cta ? 22 : 0, maxWidth: 380, margin: cta ? "0 auto 22px" : "0 auto", lineHeight: 1.55 }}>{message}</p>
        {cta && (
          <button onClick={onCtaClick} className="cta-primary" style={{ padding: "11px 24px", borderRadius: 999, border: "none", background: accentColor, color: "#fff", fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: "pointer", boxShadow: "0 2px 0 " + accentDeep, letterSpacing: "0.01em" }}>
            {cta}
          </button>
        )}
      </div>
    </div>
  );
}


/* ============================================================
   TOAST
   ============================================================ */
function Toast({ message, onClose }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => onClose(), 2600);
    return () => clearTimeout(t);
  }, [message, onClose]);
  if (!message) return null;
  return (
    <div style={{ position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)", zIndex: 100, padding: "12px 20px", borderRadius: 999, background: C.ink, color: "#fff", fontFamily: F.head, fontSize: 14, fontWeight: 700, boxShadow: "0 8px 24px rgba(31, 29, 25, 0.35)", display: "flex", alignItems: "center", gap: 8 }} className="fade-in">
      <Check size={16}/> {message}
    </div>
  );
}

/* ============================================================
   CLAIM MODAL — buyer selects a pickup slot
   ============================================================ */
function ClaimModal({ item, onClose, onConfirm, accessToken = null, onGoToMessages = null, onClaimCreated = null }) {
  const { isMobile } = useViewport();
  const [step, setStep] = useState("confirm"); // "confirm" | "offer-sent" | "done"
  const [mode, setMode] = useState("listed"); // "listed" | "offer"
  // The offer is the field's TEXT, so it can be empty (see lib/amountInput).
  // Prefilled at 90% of the asking price, as before; switching to "Claim at
  // listed price" and back keeps whatever is in it, empty included.
  const [offer, setOffer] = useState(() => wholeAmountText(String(Math.round(item.price * 0.9))));
  const offerAmount = amountValue(offer);
  // Why the offer can't be sent yet ("Enter an amount"), or null. Shown under
  // the field and tied to the field and the disabled Send button.
  const offerProblem = mode === "offer" ? offerAmountProblem(offer) : null;
  const offerHintId = useId();
  const offerGroupLabelId = useId();
  // A click on a card (not in its amount field) moves focus to that card's
  // radio, as clicking the old card buttons focused them, so the arrow keys
  // work straight after. Programmatic focus after a click shows no focus ring.
  const focusOption = (which) => { const r = document.getElementById(offerGroupLabelId + "-" + which); if (r && document.activeElement !== r) r.focus({ preventScroll: true }); };
  // Slots come from the seller's listing config, not a hardcoded list.
  // Empty = seller gave nothing concrete ("any day" / no days selected), which
  // renders a by-request notice instead of fabricated times. See BUG-082.
  const allSlots = useMemo(() => buildPickupSlots(item), [item]);
  const slots = useMemo(() => allSlots.slice(0, PICKUP_SLOT_LIMIT), [allSlots]);
  const hiddenSlotCount = allSlots.length - slots.length;
  const [slot, setSlot] = useState(() => allSlots[0] || "");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  // Holds the backend response after a successful claim POST so the parent's
  // onConfirm can hand the real claim id to the Claims-tab insert (instead of
  // a temporary "bc-..." id that would block cancel/refetch flows).
  const [realClaim, setRealClaim] = useState(null);
  // What was focused as the dialog opened (a card's claim button, or the
  // detail page's) and where it and its card sat on screen. Read once, in the
  // first render, before ModalA11y moves focus.
  const [opener] = useState(() => (typeof document !== "undefined" ? document.activeElement : null));
  const [openedAt] = useState(() => {
    if (!(opener instanceof HTMLElement) || opener === document.body) return null;
    const card = opener.closest("[data-card-id]");
    return { opener: opener.getBoundingClientRect().top, card: card ? card.getBoundingClientRect().top : null };
  });
  // Where focus goes on close. The opener, if it's still usable; after a
  // claim it's usually gone (details swaps the button for the claim status)
  // or disabled (a card's "Waiting for seller"), so then the claim status, or
  // the card itself (focusable for this, not in the tab order).
  const returnFocus = () => {
    if (opener instanceof HTMLElement && opener.isConnected && !opener.disabled && opener !== document.body) return opener;
    const status = document.getElementById("dy-claim-status");
    if (status && status.getClientRects().length) return status;
    const fromOpener = opener instanceof HTMLElement && opener.isConnected ? opener.closest("[data-card-id]") : null;
    if (fromOpener) return fromOpener;
    const cards = [...document.querySelectorAll("[data-card-id]")].filter((c) => c.getAttribute("data-card-id") === String(item.id) && c.getClientRects().length);
    return cards.find((c) => { const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight; }) || cards[0] || null;
  };
  // After a claim or offer has been sent, every way out (Done, ×, Esc, the
  // backdrop) records it and leaves the buyer where they were; only "View in
  // Claims" goes to the Claims tab. Before sending, closing just closes.
  const sent = step === "done" || step === "offer-sent";
  const dismiss = () => {
    if (sent) { onConfirm(slot, item.price, realClaim, { viewClaims: false }); settleAfterClose(); }
    onClose();
  };
  // After a sent claim the page under the dialog changes for a moment: the
  // detail page swaps its Claim button for the (taller) claim status, and
  // Discover refetches, which can move or re-render the card and drop focus.
  // So for the next few seconds: keep the status / card where the button /
  // card sat on screen, and put focus back on it if it has fallen to the
  // page. Both stop as soon as the buyer scrolls, taps, clicks or types, and
  // focus is never taken from something they moved to.
  const settleAfterClose = () => {
    let userMoved = false;
    const stop = () => { userMoved = true; };
    const EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"];
    // Attached on the next task, so the Esc / click that closed the dialog doesn't count.
    setTimeout(() => EVENTS.forEach((e) => window.addEventListener(e, stop, { passive: true, capture: true })), 0);
    const tick = () => {
      const target = returnFocus();
      if (!target || userMoved) return;
      if (openedAt) {
        const was = target.hasAttribute("data-card-id") ? openedAt.card : openedAt.opener;
        const shift = was == null ? 0 : target.getBoundingClientRect().top - was;
        if (Math.abs(shift) > 1 && Math.abs(shift) < window.innerHeight) window.scrollBy(0, shift);
      }
      const active = document.activeElement;
      if (!active || active === document.body || !active.isConnected) target.focus({ preventScroll: true });
    };
    const TIMES = [0, 150, 500, 1000, 1600, 2400, 3200];
    TIMES.forEach((ms) => setTimeout(tick, ms));
    setTimeout(() => EVENTS.forEach((e) => window.removeEventListener(e, stop, { capture: true })), TIMES[TIMES.length - 1] + 50);
  };
  // Real-item heuristic — backend cuids are non-numeric strings longer than 8
  // chars. Demo data uses numeric IDs ("c1", "c2"...) which we leave alone.
  const isRealItem = !!accessToken && typeof item.id === "string" && item.id.length > 8 && !item.id.startsWith("bc");

  const handlePrimary = async () => {
    setErrorMsg("");

    // BUG-055 unified lifecycle: one endpoint for both paths.
    //   Listed-price claim → POST /api/items/:id/claim (no amount = use listed)
    //   Custom offer       → POST /api/items/:id/claim with amount
    // Backend creates a PROPOSED Claim, flips item to RESERVED, creates-or-
    // reuses the conversation, posts a system NOTICE narrating the proposal.
    // Demo items skip the API so /preview/buyer-dashboard still flows.
    if (!isRealItem) { setStep(mode === "offer" ? "offer-sent" : "done"); return; }

    const body = { pickupSlot: slot || undefined };
    if (mode === "offer") {
      // No silent rounding up: an empty or $0 offer used to go out as $1.
      // The Send button is disabled until the amount is valid; this is the
      // backstop.
      if (offerProblem) { setErrorMsg(offerProblem + "."); return; }
      body.amount = offerAmount;
    }
    // Otherwise: no amount → backend uses item.price (listed).

    setSending(true);
    const claimTimeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Request timed out. Please try again.")), 20000)
    );
    try {
      const resp = await Promise.race([
        apiRequest("/api/items/" + encodeURIComponent(item.id) + "/claim", {
          method: "POST",
          token:  accessToken,
          body:   JSON.stringify(body),
        }),
        claimTimeout,
      ]);
      setRealClaim(resp && resp.claim ? resp.claim : null);
      // Tell the dashboard root a claim + conversation now exist, so the
      // inbox, the Messages badge and the Claims tab are current by the time
      // the buyer taps "View in Messages". The backend also pushes claim:new /
      // message:new over the socket, but this must not depend on the socket
      // being alive — that was the "I don't see the message unless I refresh"
      // bug.
      if (typeof onClaimCreated === "function") onClaimCreated(resp);
      // Both paths land on the same success step now — copy adjusts via mode.
      setStep(mode === "offer" ? "offer-sent" : "done");
    } catch (err) {
      // eslint-disable-next-line no-console
      if (typeof console !== "undefined") console.error("[ClaimModal] claim failed:", err);
      setErrorMsg((err && err.message) ? err.message : (mode === "offer" ? "Could not send your offer. Please try again." : "Could not claim the item. Please try again."));
    } finally {
      setSending(false);
    }
  };

  // Portalled to <body>. The dashboard content sits in a stacking context
  // (position: relative; zIndex: 1) below the sticky top bar (zIndex 40), so
  // rendered in place this overlay's zIndex only counted inside that
  // context and the top bar covered the modal's heading and close button.
  return createPortal(
    <div onClick={dismiss} style={{ position: "fixed", inset: 0, background: "rgba(31, 29, 25, 0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: Z.modal, padding: isMobile ? 12 : 24, backdropFilter: "blur(4px)" }}>
      <ModalA11y label="Claim this item" onClose={dismiss} returnFocus={returnFocus}/>
      <div onClick={e => e.stopPropagation()} className={"fade-in " + DIALOG_PANEL} style={{ background: C.paper, borderRadius: 24, width: "100%", maxWidth: 520, boxShadow: "0 24px 64px rgba(31, 29, 25, 0.2)" }}>
        {/* Header — stays at the top while the step below scrolls. */}
        <div style={{ ...dialogHead(0), padding: isMobile ? "20px 18px 18px 18px" : "24px 28px 18px 28px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ fontFamily: F.head, fontSize: isMobile ? 19 : 22, fontWeight: 900, color: C.ink, letterSpacing: "-0.02em" }}>
            {step === "confirm" ? "Claim this item" : step === "offer-sent" ? "Offer sent!" : "Claim sent!"}
          </h2>
          <button onClick={dismiss} aria-label="Close" style={{ border: "none", background: C.sand, width: 44, height: 44, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
            <X size={16} style={{ color: C.mink }}/>
          </button>
        </div>

        {/* Item summary card (always) */}
        <div style={{ margin: isMobile ? "0 18px 16px 18px" : "0 28px 20px 28px", display: "flex", gap: 14, padding: "14px 16px", borderRadius: 14, background: C.sand, border: "1px solid " + C.fawn }}>
          <div style={{ width: 58, height: 58, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, overflow: "hidden", borderRadius: 10 }}>
            <ItemImage src={item.img} emojiSize={40}/>
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ fontFamily: F.head, fontSize: 15, fontWeight: 800, color: C.ink }}>{item.title}</p>
            <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink }}>{item.seller.name} · {item.seller.dist}</p>
            <p style={{ fontFamily: F.head, fontSize: 18, fontWeight: 900, color: priceColor(item.price, C.green), marginTop: 4 }}>
              {priceText(item.price)}
              {item.origPrice && <span style={{ fontFamily: F.body, fontSize: 13, fontWeight: 600, color: C.ash, textDecoration: "line-through", marginLeft: 8 }}>${item.origPrice}</span>}
            </p>
          </div>
        </div>

        {/* STEP 1 — CONFIRM */}
        {step === "confirm" && (
          <div style={{ padding: isMobile ? "0 18px 22px 18px" : "0 28px 28px 28px" }}>

            {/* How claiming works explainer */}
            <div style={{ padding: 16, borderRadius: 14, background: C.greenMist, border: "1px solid " + C.green + "30", marginBottom: 20, display: "flex", alignItems: "flex-start", gap: 12 }}>
              <Info size={18} style={{ color: C.greenDeep, flexShrink: 0, marginTop: 1 }}/>
              <div>
                <p style={{ fontFamily: F.head, fontSize: 13, fontWeight: 800, color: C.greenDeep, marginBottom: 4 }}>How claiming works</p>
                <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.mink, lineHeight: 1.55 }}>
                  Your claim goes to the seller, who chooses from every claim, so there&apos;s no rush to be first. Once they accept, you&apos;ll pick a pickup time and they&apos;ll share pickup details with you in Messages. If you can&apos;t make it, cancel at least 2 hours before so someone else can claim it.
                </p>
              </div>
            </div>

            {/* Two-card price selection — a radio group. Each card holds a
                native radio (visually hidden, so the drawn circle stays the
                design): one Tab stop for the group, arrow keys move between
                the options, Space selects, and screen readers hear "radio, 1
                of 2, checked". The card itself isn't a button any more, so the
                offer's amount field inside it is a plain field, not nested in a
                control. Clicking anywhere on a card selects it; clicks inside
                the amount field select the offer card and do nothing else. */}
            <p id={offerGroupLabelId} style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12 }}>Your offer</p>
            <div role="radiogroup" aria-label="Your offer" style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>

              {/* Option A: Claim at listed price */}
              <div className="dy-radio-card" onClick={() => { setMode("listed"); focusOption("listed"); }} style={{
                position: "relative",
                textAlign: "left", padding: 16, borderRadius: 14,
                border: "2px solid " + (mode === "listed" ? C.green : C.fawn),
                background: mode === "listed" ? C.greenMist : C.paper,
                cursor: "pointer", display: "flex", alignItems: "center", gap: 12,
              }}>
                <input
                  type="radio"
                  className="dy-radio-input"
                  id={offerGroupLabelId + "-listed"}
                  name={offerGroupLabelId + "-mode"}
                  value="listed"
                  checked={mode === "listed"}
                  onChange={() => setMode("listed")}
                  aria-describedby={offerGroupLabelId + "-listed-desc"}
                  style={SR_ONLY_INPUT}
                />
                <div aria-hidden="true" style={{ width: 20, height: 20, borderRadius: "50%", border: "2px solid " + (mode === "listed" ? C.green : C.smoke), display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {mode === "listed" && <div style={{ width: 10, height: 10, borderRadius: "50%", background: C.green }}/>}
                </div>
                <div style={{ flex: 1 }}>
                  <label htmlFor={offerGroupLabelId + "-listed"} style={{ display: "block", cursor: "pointer", fontFamily: F.head, fontSize: 14, fontWeight: 800, color: C.ink }}>Claim at listed price</label>
                  <p id={offerGroupLabelId + "-listed-desc"} style={{ fontFamily: F.body, fontSize: 11, fontWeight: 600, color: C.mink, marginTop: 2 }}>
                    The seller confirms your claim · no negotiation
                    {/* The price is read with the option; on screen it's the big figure at the right. */}
                    <span style={SR_ONLY_INPUT}> · {priceText(item.price)}</span>
                  </p>
                </div>
                <p aria-hidden="true" style={{ fontFamily: F.head, fontSize: 20, fontWeight: 900, color: priceColor(item.price, C.green), flexShrink: 0 }}>{priceText(item.price)}</p>
              </div>

              {/* Option B: Make an offer */}
              <div className="dy-radio-card" onClick={e => { setMode("offer"); if (!e.target.closest("input[type=text]")) focusOption("offer"); }} style={{
                position: "relative",
                textAlign: "left", padding: 16, borderRadius: 14,
                border: "2px solid " + (mode === "offer" ? C.ai : C.fawn),
                background: mode === "offer" ? C.aiMist : C.paper,
                cursor: "pointer",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: mode === "offer" ? 12 : 0 }}>
                  <input
                    type="radio"
                    className="dy-radio-input"
                    id={offerGroupLabelId + "-offer"}
                    name={offerGroupLabelId + "-mode"}
                    value="offer"
                    checked={mode === "offer"}
                    onChange={() => setMode("offer")}
                    aria-describedby={offerGroupLabelId + "-offer-desc"}
                    style={SR_ONLY_INPUT}
                  />
                  <div aria-hidden="true" style={{ width: 20, height: 20, borderRadius: "50%", border: "2px solid " + (mode === "offer" ? C.ai : C.smoke), display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    {mode === "offer" && <div style={{ width: 10, height: 10, borderRadius: "50%", background: C.ai }}/>}
                  </div>
                  <div style={{ flex: 1 }}>
                    <label htmlFor={offerGroupLabelId + "-offer"} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontFamily: F.head, fontSize: 14, fontWeight: 800, color: C.ink }}>
                      Make a different offer
                    </label>
                    <p id={offerGroupLabelId + "-offer-desc"} style={{ fontFamily: F.body, fontSize: 11, fontWeight: 600, color: C.mink, marginTop: 2 }}>The seller will respond</p>
                  </div>
                </div>
                {mode === "offer" && (
                  // Clicks here bubble to the card, which keeps "Make a
                  // different offer" selected; nothing else listens.
                  <div style={{ cursor: "default" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 12, border: "1.5px solid " + C.fawn, background: C.paper, marginBottom: 10 }}>
                      <DollarSign size={16} style={{ color: C.mink }} aria-hidden="true"/>
                      {/* Text, not type="number": whole dollars only, leading
                          zeros dropped, and it can be emptied completely. */}
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={offer}
                        onChange={e => { setMode("offer"); setOffer(wholeAmountText(e.target.value)); if (errorMsg) setErrorMsg(""); }}
                        onFocus={() => setMode("offer")}
                        placeholder="Your offer"
                        aria-label="Your offer, in dollars"
                        aria-invalid={offerProblem ? true : undefined}
                        aria-describedby={offerGroupLabelId + "-asking" + (offerProblem ? " " + offerHintId : "")}
                        style={{ border: "none", outline: "none", flex: 1, minWidth: 0, fontFamily: F.head, fontSize: 18, fontWeight: 800, color: C.ink, background: "transparent", cursor: "text" }}
                      />
                      <span id={offerGroupLabelId + "-asking"} style={{ fontFamily: F.body, fontSize: 11, fontWeight: 600, color: C.mink, whiteSpace: "nowrap" }}>vs ${item.price} asking</span>
                    </div>
                    {/* Announced when it appears (polite), and read again as
                        the field's and the Send button's description. */}
                    <p id={offerHintId} role="status" aria-live="polite" style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink, margin: offerProblem ? "-4px 2px 10px" : 0 }}>
                      {offerProblem || ""}
                    </p>
                    {/* AI-agent response-time promise removed — the agent feature
                        isn't shipped yet. Restore alongside the offer-sent notice. */}
                  </div>
                )}
              </div>
            </div>

            {/* Pickup slots (only for listed-price claim) */}
            {mode === "listed" && (
              <div style={{ marginBottom: 22 }}>
                <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 10 }}>Pickup window</p>
                {slots.length === 0 ? (
                  // Seller chose "any day" or left the availability blank — say
                  // so rather than offering times they never agreed to.
                  <div style={{ padding: "12px 14px", borderRadius: 12, background: C.sand, border: "1px solid " + C.fawn, display: "flex", alignItems: "center", gap: 10 }}>
                    <Clock size={15} style={{ color: C.mink, flexShrink: 0 }}/>
                    <p style={{ fontFamily: F.body, fontSize: 12.5, fontWeight: 600, color: C.mink, lineHeight: 1.45 }}>
                      This seller didn&apos;t set fixed pickup times — you&apos;ll agree on one in chat after claiming.
                    </p>
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)", gap: 8 }}>
                    {slots.map(sl => (
                      <button key={sl} onClick={() => setSlot(sl)} style={{ padding: "10px 12px", borderRadius: 12, border: "1.5px solid " + (slot === sl ? C.green : C.fawn), background: slot === sl ? C.greenMist : C.paper, color: slot === sl ? C.greenDeep : C.mink, fontFamily: F.head, fontSize: 13, fontWeight: 700, cursor: "pointer", textAlign: "left" }}>
                        {slot === sl && <Check size={11} style={{ marginRight: 5, verticalAlign: "middle" }}/>}
                        {sl}
                      </button>
                    ))}
                  </div>
                )}
                {hiddenSlotCount > 0 && (
                  <p style={{ fontFamily: F.body, fontSize: 11.5, fontWeight: 600, color: C.ash, marginTop: 8 }}>
                    +{hiddenSlotCount} more time{hiddenSlotCount === 1 ? "" : "s"} available — ask the seller in chat.
                  </p>
                )}

                {/* Payment method reminder */}
                {item.paymentMethod && (
                  <div style={{ padding: "12px 14px", borderRadius: 12, background: C.sand, border: "1px solid " + C.fawn, marginTop: 14, marginBottom: 12, display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 10, background: C.paper, border: "1px solid " + C.fawn, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {item.paymentMethod === "cash"      && <DollarSign size={15} style={{ color: C.ink }}/>}
                      {item.paymentMethod === "etransfer" && <Banknote size={15} style={{ color: C.ink }}/>}
                      {item.paymentMethod === "either"    && <Wallet size={15} style={{ color: C.ink }}/>}
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontFamily: F.head, fontSize: 12, fontWeight: 800, color: C.ink }}>
                        {item.paymentMethod === "cash"      && "Bring cash"}
                        {item.paymentMethod === "etransfer" && "Pay by e-Transfer"}
                        {item.paymentMethod === "either"    && "Cash or e-Transfer accepted"}
                      </p>
                      <p style={{ fontFamily: F.body, fontSize: 11, fontWeight: 600, color: C.mink, marginTop: 1 }}>
                        {item.paymentMethod === "cash"      && "This seller accepts cash only at pickup."}
                        {item.paymentMethod === "etransfer" && "Send before or at pickup — have your bank app ready."}
                        {item.paymentMethod === "either"    && "Either works — confirm with the seller at pickup."}
                      </p>
                    </div>
                  </div>
                )}

              </div>
            )}

            {/* Inline error from the API (only shown when sending an offer fails). */}
            {errorMsg && (
              <div role="alert" style={{ marginBottom: 12, padding: "10px 14px", borderRadius: 10, background: C.claretMist, border: "1px solid " + C.claret + "33", display: "flex", alignItems: "center", gap: 8 }}>
                <AlertCircle size={14} style={{ color: C.claret, flexShrink: 0 }}/>
                <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.claret, flex: 1 }}>{errorMsg}</p>
              </div>
            )}

            {/* Action buttons — kept in view at the bottom of the panel. */}
            <div style={{ display: "flex", gap: 10, paddingTop: 2, ...dialogFoot(isMobile ? 22 : 28) }}>
              <button onClick={onClose} disabled={sending} style={{ flex: 1, padding: "12px 0", borderRadius: 12, border: "1.5px solid " + C.fawn, background: C.paper, fontFamily: F.head, fontSize: 14, fontWeight: 700, color: C.mink, cursor: sending ? "not-allowed" : "pointer", opacity: sending ? 0.6 : 1 }}>Cancel</button>
              <button onClick={handlePrimary} disabled={sending || !!offerProblem} aria-describedby={offerProblem ? offerHintId : undefined} className="cta-primary" style={{ flex: 2, padding: "12px 0", borderRadius: 12, border: "none", background: mode === "offer" ? C.ai : C.green, color: "#fff", fontFamily: F.head, fontSize: 14, fontWeight: 800, cursor: sending || offerProblem ? "not-allowed" : "pointer", opacity: sending ? 0.7 : offerProblem ? 0.5 : 1, boxShadow: "0 2px 0 " + (mode === "offer" ? "#6D28D9" : C.greenDeep), display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                {sending
                  ? "Sending…"
                  : mode === "offer"
                    // Never "Send offer of $0": no amount until there's a valid one.
                    ? (<><DollarSign size={16} aria-hidden="true"/> {offerProblem ? "Send offer" : "Send offer of $" + offerAmount}</>)
                    : (<><Check size={16}/> {isFreePrice(item.price) ? "Claim for free" : "Claim at $" + item.price}</>)}
              </button>
            </div>
          </div>
        )}

        {/* STEP 2a — OFFER SENT */}
        {step === "offer-sent" && (
          <div style={{ padding: isMobile ? "0 18px 22px 18px" : "0 28px 28px 28px", textAlign: "center" }}>
            {/* Success mark — green check (matches STEP 2b). Was a purple AI
                Sparkles badge; removed with the AI-agent copy below since the
                agent feature isn't shipped yet. */}
            <div style={{ width: 64, height: 64, borderRadius: "50%", background: C.greenMist, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
              <CheckCircle size={32} style={{ color: C.green }}/>
            </div>
            <h3 style={{ fontFamily: F.head, fontSize: 22, fontWeight: 900, color: C.ink, marginBottom: 8 }}>Offer sent!</h3>
            <p style={{ fontFamily: F.body, fontSize: 14, fontWeight: 500, color: C.mink, lineHeight: 1.55, marginBottom: 20 }}>
              You offered <b style={{ color: C.ink }}>${offerAmount}</b> for <b style={{ color: C.ink }}>{item.title}</b>. The seller will respond shortly.
            </p>
            <div style={{ padding: 14, borderRadius: 12, background: C.sand, border: "1px solid " + C.fawn, textAlign: "left", marginBottom: 20, display: "flex", alignItems: "center", gap: 10 }}>
              <MessageSquare size={14} style={{ color: C.mink, flexShrink: 0 }}/>
              <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink, lineHeight: 1.5 }}>The seller&apos;s reply will appear in Messages, and your Claims tab updates when they accept, counter or decline.</p>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              {onGoToMessages && (
                <button
                  onClick={() => { onGoToMessages(item); onClose(); }}
                  style={{ flex: 1, padding: "13px 0", borderRadius: 12, border: "1.5px solid " + C.ai + "60", background: C.paper, fontFamily: F.head, fontSize: 14, fontWeight: 800, color: C.ai, cursor: "pointer" }}
                >
                  View in Messages
                </button>
              )}
              <button onClick={dismiss} className="cta-primary" style={{ flex: onGoToMessages ? 1 : 2, padding: "13px 0", borderRadius: 12, border: "none", background: C.green, color: "#fff", fontFamily: F.head, fontSize: 14, fontWeight: 800, cursor: "pointer", boxShadow: "0 2px 0 " + C.greenDeep }}>Got it</button>
            </div>
          </div>
        )}

        {/* STEP 2b — CLAIM DONE */}
        {step === "done" && (
          <div style={{ padding: isMobile ? "0 18px 22px 18px" : "0 28px 28px 28px", textAlign: "center" }}>
            <div style={{ width: 64, height: 64, borderRadius: "50%", background: C.greenMist, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
              <CheckCircle size={32} style={{ color: C.green }}/>
            </div>
            {/* A claim is a request, not a reservation — the seller decides
                between everyone who claims. Saying "reserved for you" here
                promised something the item's state never backed up. */}
            <h3 style={{ fontFamily: F.head, fontSize: 22, fontWeight: 900, color: C.ink, marginBottom: 8 }}>Claim sent!</h3>
            <p style={{ fontFamily: F.body, fontSize: 14, fontWeight: 500, color: C.mink, lineHeight: 1.55, marginBottom: 20 }}>
              Your claim on <b style={{ color: C.ink }}>{item.title}</b> at <b style={{ color: C.ink }}>{priceText(item.price)}</b> is with the seller.<br/>
              {/* No time chosen (the seller takes pickups by arrangement): no
                  empty "Pickup:" label; the note below says they'll arrange
                  it in Messages. */}
              {slot && <>Pickup: <b style={{ color: C.ink }}>{slot}</b><br/></>}
              <span style={{ fontSize: 12.5, color: C.ash }}>The item stays listed until they confirm — other neighbours may claim it too.</span>
            </p>
            <div style={{ padding: 14, borderRadius: 12, background: C.sand, border: "1px solid " + C.fawn, textAlign: "left", marginBottom: 12, display: "flex", alignItems: "center", gap: 10 }}>
              <MessageSquare size={14} style={{ color: C.mink, flexShrink: 0 }}/>
              <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink, lineHeight: 1.5 }}>You&apos;ll see the seller&apos;s answer in your Claims tab and in Messages, where you&apos;ll arrange the pickup together.</p>
            </div>
            {/* AI-agent confirmation + "reminder 1 hour before pickup" notice
                removed — the agent feature isn't shipped and nothing sends that
                reminder. Restore when the agent lands. */}
            <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
              <button onClick={() => { onConfirm(slot, item.price, realClaim, { viewClaims: true }); }} className="cta-primary" style={{ flex: 2, padding: "13px 0", borderRadius: 12, border: "none", background: C.green, color: "#fff", fontFamily: F.head, fontSize: 14, fontWeight: 800, cursor: "pointer", boxShadow: "0 2px 0 " + C.greenDeep }}>View in Claims</button>
              {/* "Done" records the claim in the parent's state (so the card
                  or the item page shows "Claim pending" at once) and leaves
                  the buyer where they were. Only "View in Claims" navigates. */}
              <button onClick={dismiss} style={{ flex: 1, padding: "13px 0", borderRadius: 12, border: "1.5px solid " + C.fawn, background: C.paper, fontFamily: F.head, fontSize: 14, fontWeight: 700, color: C.mink, cursor: "pointer" }}>Done</button>
            </div>
          </div>
        )}

      </div>
    </div>,
    document.body,
  );
}



/* ============================================================
   ASK MODAL — message the seller a question
   ============================================================ */
// The Q&A house rules, shown with the "Ask a question" button on the item
// page and in the Ask window. The client's wording.
const QA_GUIDANCE = "Ask item-related questions only. All questions and answers are visible. Personal questions, including requests for the seller\u2019s address or contact details, will not be answered.";
// Text on the pale green prompt card: #F1F7F0 behind C.mink is 4.6:1, C.ink 12:1.
const QA_PROMPT_BG = "#F1F7F0";

function AskModal({ item, onClose, onSend }) {
  const { isMobile } = useViewport();
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState(false);

  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  // Only flip to the success screen once the POST actually lands. Previously
  // this set sent=true synchronously and fired onSend into the void, so a
  // failed request still showed "Question sent!".
  const handleSubmit = async () => {
    if (!msg.trim()) return;
    if (sending) return;
    setError(null);
    setSending(true);
    try {
      if (onSend) await onSend(msg);
      setSent(true);
    } catch (err) {
      setError(err?.message || "Couldn't post your question. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <ModalPortal>
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(31, 29, 25, 0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: Z.modal, padding: isMobile ? 12 : 24, backdropFilter: "blur(4px)" }}>
      <ModalA11y label="Ask a question" onClose={onClose}/>
      <div onClick={e => e.stopPropagation()} className={"fade-in " + DIALOG_PANEL} style={{ background: C.paper, borderRadius: 24, width: "100%", maxWidth: 480, padding: isMobile ? 18 : 26, boxShadow: "0 24px 64px rgba(31, 29, 25, 0.2)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 16, ...dialogHead(isMobile ? 18 : 26) }}>
          <h2 style={{ fontFamily: F.head, fontSize: 20, fontWeight: 900, color: C.ink, letterSpacing: "-0.02em" }}>
            {sent ? "Question submitted" : "Ask about this item"}
          </h2>
          <button onClick={onClose} aria-label="Close" style={{ border: "none", background: C.sand, width: 44, height: 44, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}><X size={16} style={{ color: C.mink }}/></button>
        </div>

        {/* Item summary */}
        <div style={{ display: "flex", gap: 12, padding: "12px 14px", borderRadius: 12, border: "1px solid " + C.fawn, background: C.sand, marginBottom: 16 }}>
          <div style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, overflow: "hidden", borderRadius: 8 }}>
            <ItemImage src={item.img} emojiSize={30}/>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontFamily: F.head, fontSize: 13, fontWeight: 800, color: C.ink }}>{item.title}</p>
            <p style={{ fontFamily: F.head, fontSize: 15, fontWeight: 900, color: priceColor(item.price, C.green) }}>{priceText(item.price)}</p>
          </div>
        </div>

        {!sent ? (
          <>
            <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.mink, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 8 }}>Your question</p>
            <textarea value={msg} onChange={e => setMsg(e.target.value)} aria-label="Your question" aria-describedby="qa-ask-window-guidance" placeholder="E.g., What's the condition? Any scratches? Does it come with accessories?" rows={5} style={{ width: "100%", padding: 14, borderRadius: 14, border: "1.5px solid " + C.fawn, fontFamily: F.body, fontSize: 14, fontWeight: 500, color: C.ink, outline: "none", resize: "vertical", background: C.paper }}/>

            {/* The Q&A rules, word for word as on the item page: questions are
                public, and personal ones (address, contact details) go
                unanswered. */}
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginTop: 10, padding: "10px 12px", borderRadius: 10, background: QA_PROMPT_BG, border: "1px solid " + C.green + "33" }}>
              <ShieldCheck size={14} aria-hidden="true" style={{ color: C.greenDeep, flexShrink: 0, marginTop: 1 }}/>
              <p id="qa-ask-window-guidance" style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink, lineHeight: 1.5 }}>{QA_GUIDANCE}</p>
            </div>

            {error && (
              <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 10, background: C.claretMist, border: "1px solid " + C.claret + "40", display: "flex", alignItems: "flex-start", gap: 8 }}>
                <AlertCircle size={14} style={{ color: C.claret, flexShrink: 0, marginTop: 1 }}/>
                <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.claret, lineHeight: 1.45 }}>{error}</p>
              </div>
            )}

            <div style={{ display: "flex", gap: 10, paddingTop: 18, ...dialogFoot(isMobile ? 18 : 26) }}>
              <button onClick={onClose} disabled={sending} style={{ flex: 1, padding: "11px 0", borderRadius: 12, border: "1.5px solid " + C.fawn, background: C.paper, fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.mink, cursor: sending ? "not-allowed" : "pointer", opacity: sending ? 0.6 : 1 }}>Cancel</button>
              {(() => {
                const canSend = !!msg.trim() && !sending;
                return (
                  <button onClick={handleSubmit} disabled={!canSend} style={{ flex: 2, padding: "11px 0", borderRadius: 12, border: "none", background: canSend ? C.green : C.fawn, color: canSend ? "#fff" : C.ash, fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: canSend ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, boxShadow: canSend ? "0 2px 0 " + C.greenDeep : "none" }}>
                    {sending ? "Posting…" : (<><Send size={13}/> Submit question</>)}
                  </button>
                );
              })()}
            </div>
          </>
        ) : (
          <div style={{ textAlign: "center", padding: "8px 0" }}>
            {/* Was an "AI agent is responding…" state with a purple Sparkles
                badge. Reworded to a plain question-sent confirmation — the
                seller answers manually until the agent ships. */}
            <div style={{ width: 58, height: 58, borderRadius: "50%", background: C.greenMist, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
              <CheckCircle size={28} style={{ color: C.green }}/>
            </div>
            <p style={{ fontFamily: F.head, fontSize: 16, fontWeight: 900, color: C.ink, marginBottom: 6 }}>Question sent!</p>
            {/* What really happens: the answer is posted publicly on the
                listing, and the item's card shows "Seller replied" until the
                buyer opens it again. Nothing is emailed or sent by WhatsApp. */}
            <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.mink, lineHeight: 1.55 }}>When the seller replies, their answer appears in the Q&amp;A section of this listing, and the item shows a &ldquo;Seller replied&rdquo; badge until you open it.</p>

            <button onClick={onClose} className="cta-primary" style={{ width: "100%", marginTop: 18, padding: "12px 0", borderRadius: 12, border: "none", background: C.green, color: "#fff", fontFamily: F.head, fontSize: 14, fontWeight: 800, cursor: "pointer", boxShadow: "0 2px 0 " + C.greenDeep }}>Got it</button>
          </div>
        )}
      </div>
    </div>
    </ModalPortal>
  );
}



/* ============================================================
   ITEM DETAIL
   ============================================================ */
function toDetailItem(item) {
  // Prefer real fields surfaced by adaptBuyerItem (description, sellerHood,
  // photos, sellerId). Fall back to the demo-data heuristics only when those
  // fields are missing — keeps /preview/buyer-dashboard rendering identically
  // without leaking fake "Located in Barrhaven" copy to signed-in buyers.
  const realDescription = typeof item.description === "string" && item.description.trim().length > 0;
  return {
    id: item.id, title: item.t, price: item.p, origPrice: item.op, condition: item.cond, category: item.cat,
    description: realDescription
      ? item.description
      : "This " + item.t + " is in " + (item.cond || "good") + " condition. Message the seller for more details and photos.",
    seller: {
      name:         item.seller,
      avatar:       item.sellerAvatar || null,
      neighbourhood: item.sellerHood || null,
      dist:         item.dist,
      items:        null,
      joined:       null,
      // Real average from the backend (null when nobody has rated them yet),
      // so the detail view's star matches the one on the card.
      rating:       typeof item.sellerRating === "number" ? item.sellerRating.toFixed(1) : null,
      ratingCount:  item.sellerRatingCount ?? 0,
      id:           item.sellerId || null,
    },
    img: item.img, photos: item.photos, saves: item.saves, watchers: Math.max(1, Math.round((item.saves || 0) * 0.75)), layer: item.layer, status: item.status, days: item.days, priceDrop: item.priceDrop, paymentMethod: item.paymentMethod || "either",
    createdAt: item.createdAt || item.raw?.createdAt || null,
    queuedAt: item.queuedAt || item.raw?.queuedAt || null,
    dropPlacement: item.dropPlacement || item.raw?.dropPlacement || null,
    closedReason: item.closedReason ?? null,
    dropOpensAt: item.dropOpensAt || item.raw?.dropOpensAt || null,
    dropClosesAt: item.dropClosesAt || item.raw?.dropClosesAt || null,
    daysListed: typeof item.days === "number" ? item.days : null,
    // Pickup availability fields - thread through to the detail view so the
    // "Pickup availability" panel can render them. Real items from the API
    // will populate these; mock items default to undefined and the panel falls
    // back to "by request" copy.
    pickupMode:        item.pickupMode || item.raw?.pickupMode,
    pickupDays:        item.pickupDays || item.raw?.pickupDays,
    pickupCustomDates: item.pickupCustomDates || item.raw?.pickupCustomDates,
    pickupWindows:     item.pickupWindows || item.raw?.pickupWindows,
    // No more synthetic Q&A — questions populate only when the backend supplies
    // them. The buyer can always tap "Ask seller" to start a real thread.
    questions: Array.isArray(item.questions) ? item.questions : [],
  };
}

// BUG-082 — concrete pickup slots derived from what the SELLER actually
// offered when listing. The claim modal used to show four invented times
// ("Saturday 10:00 AM" etc.) regardless of the item, and that string is what
// gets POSTed as the claim's pickupSlot — so sellers received commitments for
// windows they never offered.
//
// The slot wording ("9 am - 12 pm") comes from lib/pickupWindows' slotTime,
// unchanged, because these strings are what the claim sends to the seller.
const PICKUP_WINDOW_LABELS = Object.fromEntries(PICKUP_WINDOWS.map((w) => [w.id, w.slotTime]));
const PICKUP_WINDOW_ORDER = PICKUP_WINDOW_IDS;
const WEEKDAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_FULL = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };

/**
 * Build the selectable pickup slots for an item.
 * Returns [] when the seller gave nothing concrete (mode "anytime", or no days
 * / no dates) — the caller then renders a "coordinate in chat" state instead
 * of inventing times.
 */
function buildPickupSlots(item) {
  const mode    = item?.pickupMode || "flexible";
  const days    = Array.isArray(item?.pickupDays) ? item.pickupDays : [];
  const custom  = Array.isArray(item?.pickupCustomDates) ? item.pickupCustomDates : [];
  // No windows selected = seller is open to any of them.
  const rawWins = Array.isArray(item?.pickupWindows) && item.pickupWindows.length
    ? item.pickupWindows
    : PICKUP_WINDOW_ORDER;
  const wins = PICKUP_WINDOW_ORDER.filter((w) => rawWins.includes(w));
  if (!wins.length) return [];

  // "anytime" is explicitly by-request — there's no day to anchor a slot to.
  if (mode === "anytime") return [];

  let dayLabels = [];
  if (mode === "custom") {
    // Same local-calendar parse as the summary above — these strings become
    // the claim's `pickupSlot`, so a day's drift here is a pickup the seller
    // never offered.
    dayLabels = custom
      .slice()
      .sort()
      .map((d) => {
        const label = formatPickupWeekday(d);
        return label === d ? null : label; // unparseable → drop the slot
      })
      .filter(Boolean);
  } else {
    dayLabels = WEEKDAY_ORDER.filter((d) => days.includes(d)).map((d) => WEEKDAY_FULL[d] || d);
  }
  if (!dayLabels.length) return [];

  const slots = [];
  for (const day of dayLabels) {
    for (const w of wins) {
      slots.push(`${day} · ${PICKUP_WINDOW_LABELS[w]}`);
    }
  }
  // Full list — the caller caps what it renders and surfaces the remainder
  // explicitly. A seller can list up to 60 custom dates, so 60 x 3 windows
  // would otherwise be an unusable wall of buttons.
  return slots;
}

/** How many slot buttons the claim modal renders before summarising the rest. */
const PICKUP_SLOT_LIMIT = 9;

// Compact pickup-availability formatter. Returns {days, windows} strings ready
// to render. Mirrors the seller dashboard's formatter so labels stay consistent
// across the buyer view and the seller's listing flow.
function formatPickupSummary(item) {
  const mode    = item.pickupMode    || "flexible";
  const days    = item.pickupDays    || [];
  const custom  = item.pickupCustomDates || [];
  const windows = item.pickupWindows || [];

  let daySummary;
  if (mode === "anytime") {
    daySummary = "Any day by request";
  } else if (mode === "custom") {
    // formatPickupDateList parses the stored calendar date locally. Doing
    // this with `new Date(d)` printed the day BEFORE the one the seller
    // picked for every viewer west of UTC.
    daySummary = formatPickupDateList(custom);
  } else {
    // flexible (recurring weekdays)
    const weekdays = ["Mon","Tue","Wed","Thu","Fri"];
    const weekend  = ["Sat","Sun"];
    const allDays  = [...weekdays, ...weekend];
    if (days.length === 7)                                                                              daySummary = "Any day";
    else if (weekend.every(d => days.includes(d))   && weekdays.every(d => !days.includes(d)))          daySummary = "Weekends";
    else if (weekdays.every(d => days.includes(d))  && weekend.every(d => !days.includes(d)))           daySummary = "Weekdays";
    else if (days.length === 0)                                                                         daySummary = "By request";
    else                                                                                                daySummary = allDays.filter(d => days.includes(d)).join(" · ");
  }

  // Each selected window with its hours (lib/pickupWindows). None selected
  // keeps the old "Anytime" wording, with no hours made up for it.
  const windowList = selectedPickupWindows(windows);
  const winSummary = windowList.length ? windowList.map((w) => w.label).join(" · ") : "Anytime";

  return { days: daySummary, windows: winSummary, windowList };
}

/* ============================================================
   PHOTO LIGHTBOX — the item page's photo, bigger.
   Opened by double-clicking (double-tapping) the hero photo. Shows
   the whole photo, uncropped, fitted to the screen. Double-click /
   double-tap inside it magnifies around that point; moving the
   pointer (or a finger) pans; doing it again fits it back. Closes
   with ×, Escape (ModalA11y), or a click outside the photo.
   ============================================================ */
const isPhotoUrl = (src) => typeof src === "string" && /^(https?:\/\/|data:image\/)/i.test(src);
const ZOOM_SCALE = 2.5;

function PhotoLightbox({ src, title, index, count, onPrev, onNext, onClose }) {
  const { isMobile } = useViewport();
  // null = fitted; {x, y} = magnified around that point (percent of the photo).
  const [zoom, setZoom] = useState(null);
  const lastTap = useRef(0);
  // (A new photo starts fitted: the parent keys this component by src.)

  const pointIn = (e, el) => {
    const r = el.getBoundingClientRect();
    const p = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
    const clamp = (v) => Math.min(100, Math.max(0, v));
    return { x: clamp(((p.clientX - r.left) / r.width) * 100), y: clamp(((p.clientY - r.top) / r.height) * 100) };
  };
  const toggleZoom = (e) => { const el = e.currentTarget; const at = pointIn(e, el); setZoom((z) => (z ? null : at)); };
  const pan = (e) => { if (zoom) setZoom(pointIn(e, e.currentTarget)); };
  // Double-tap on touch screens (the browser's own double-tap zoom is off
  // here via touch-action, so this is the only thing a double-tap does).
  const onTouchEnd = (e) => {
    const now = Date.now();
    if (now - lastTap.current < 300) { e.preventDefault(); lastTap.current = 0; toggleZoom(e); }
    else lastTap.current = now;
  };

  const ctl = (extra) => ({ position: "absolute", width: 44, height: 44, borderRadius: "50%", border: "none", background: "rgba(255,255,255,0.92)", color: C.ink, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: "0 2px 8px rgba(0,0,0,0.25)", zIndex: 2, ...extra });

  // Portalled to <body>: the page content sits in a z-index stacking context
  // below the sticky top bar, which would otherwise cover the viewer's top
  // edge — × included.
  return createPortal(
    <div onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, zIndex: Z.modal, background: "rgba(20, 18, 15, 0.88)", display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? "64px 12px" : "64px 88px" }}>
      <ModalA11y label={"Photo " + (index + 1) + " of " + count + (title ? " — " + title : "")} onClose={onClose}/>
      <button type="button" onClick={onClose} aria-label="Close photo viewer" style={ctl({ top: 12, right: 12 })}><X size={20}/></button>
      {count > 1 && (
        <>
          <button type="button" onClick={onPrev} aria-label="Previous photo" style={ctl({ left: isMobile ? 8 : 24, top: "50%", transform: "translateY(-50%)" })}><ChevronLeft size={22} strokeWidth={2.4}/></button>
          <button type="button" onClick={onNext} aria-label="Next photo" style={ctl({ right: isMobile ? 8 : 24, top: "50%", transform: "translateY(-50%)" })}><ChevronRight size={22} strokeWidth={2.4}/></button>
          <span style={{ position: "absolute", bottom: 18, left: "50%", transform: "translateX(-50%)", padding: "5px 12px", borderRadius: 999, background: "rgba(255,255,255,0.14)", color: "#fff", fontFamily: F.head, fontSize: 12, fontWeight: 700 }}>{index + 1} / {count}</span>
        </>
      )}
      <div
        onDoubleClick={toggleZoom}
        onMouseMove={pan}
        onTouchMove={pan}
        onTouchEnd={onTouchEnd}
        style={{ position: "relative", overflow: "hidden", borderRadius: 10, lineHeight: 0, maxWidth: "100%", maxHeight: "100%", cursor: zoom ? "zoom-out" : "zoom-in", touchAction: zoom ? "none" : "manipulation", userSelect: "none", WebkitUserSelect: "none" }}
      >
        {/* The uploaded photo itself, at full resolution — the point of the
            viewer. next/image would resize it through the optimiser. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={title ? "Photo of " + title : "Item photo"}
          draggable={false}
          style={{
            display: "block", maxWidth: "100%", maxHeight: "calc(100vh - 128px)", width: "auto", height: "auto", objectFit: "contain",
            transform: zoom ? "scale(" + ZOOM_SCALE + ")" : "none",
            transformOrigin: zoom ? zoom.x + "% " + zoom.y + "%" : "50% 50%",
          }}
        />
      </div>
    </div>,
    document.body,
  );
}

function ItemDetail({ item, onBack, onClaimComplete, onGoToClaims, onGoToSeller, onViewSeller, savedIds, onToggleSave, accessToken = null, onGoToMessages = null, onClaimCreated = null, currentUserId = null, onSwitchRole = null, myClaim = null, onOpenClaimThread = null, onBlocked = null }) {
  // Own listings are in the buyer feed by design, so a seller opening their
  // own item detail is now the ordinary path, not just the deep-link /
  // watchlist edge case it was when the feed filtered them out. Either way:
  // swap the Claim / Ask buttons for a "switch to Seller view" affordance.
  const isMyOwnItem = isOwnListing(item, currentUserId);
  const { isMobile } = useViewport();
  const [showClaim, setShowClaim] = useState(false);
  const [showAsk, setShowAsk] = useState(false);
  const [toast, setToast] = useState(null);
  const saved = savedIds && savedIds.has(item.id);
  const toggleSave = () => onToggleSave && onToggleSave(item.id);
  // A claim in play with a thread: Save and Ask give way to Messages (the
  // panel's "View in Messages"); the Q&A stays, read-only for this buyer.
  const claimThread = useClaimThread(item.id);
  const openClaimThreadById = useOpenClaimThread();

  // Public Q&A. Fetched per-item rather than ridden along on the feed payload,
  // so the Discover grid doesn't pay for a questions join on every card.
  // `qaTick` bumps after the buyer asks, to pull the new question back in.
  // Mock/preview items (short synthetic ids) have no backend row — they render
  // the empty state rather than inventing sample Q&A.
  const isRealItem = typeof item.id === "string" && item.id.length > 8;
  const [questions, setQuestions] = useState([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [qaTick, setQaTick] = useState(0);
  // The seller answers my question while I'm on this listing: show it now.
  // The dashboard counts the answer as read because the listing is open, so
  // without this refresh the buyer would get neither the answer nor the
  // "Seller replied" badge.
  useSocketEvent("question:answered", (payload) => {
    if (payload?.itemId && payload.itemId === item.id) setQaTick((t) => t + 1);
  });
  useEffect(() => {
    if (!isRealItem) { setQuestions([]); return; }
    let cancelled = false;
    setQuestionsLoading(true);
    apiRequest(`/api/questions/item/${item.id}`, accessToken ? { token: accessToken } : {})
      .then((r) => { if (!cancelled) setQuestions(Array.isArray(r?.questions) ? r.questions : []); })
      .catch(() => { if (!cancelled) setQuestions([]); })
      .finally(() => { if (!cancelled) setQuestionsLoading(false); });
    return () => { cancelled = true; };
  }, [item.id, accessToken, isRealItem, qaTick]);

  // BUG-066 — multi-photo gallery. Backend stores `photos: string[]` but the
  // detail view was only rendering `item.img` (= photos[0]). Now we track an
  // active index and let buyers swap the hero via the thumbnail strip. Falls
  // back gracefully when there's only one (or zero) photo: no strip rendered,
  // hero behaves exactly as before.
  const galleryPhotos = Array.isArray(item.photos) ? item.photos.filter(Boolean) : [];
  const hasMultiplePhotos = galleryPhotos.length > 1;
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  // Clamp the index if the photo set shrinks (e.g. socket refresh removes one)
  const safeIdx = Math.min(activePhotoIdx, Math.max(0, galleryPhotos.length - 1));
  const heroSrc = galleryPhotos[safeIdx] || item.img;

  // Double-click (double-tap) the hero photo to see it bigger in a lightbox.
  // Only real photos (not the emoji placeholder), and never from the arrows
  // or any other control sitting on the photo.
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomBtnFocused, setZoomBtnFocused] = useState(false);
  const canZoom = isPhotoUrl(heroSrc);
  const heroTap = useRef(0);
  const fromControl = (e) => !!(e.target && e.target.closest && e.target.closest("button, a"));
  const onHeroDoubleClick = (e) => { if (canZoom && !fromControl(e)) setZoomOpen(true); };
  const onHeroTouchEnd = (e) => {
    if (!canZoom || fromControl(e)) return;
    const now = Date.now();
    if (now - heroTap.current < 300) { e.preventDefault(); heroTap.current = 0; setZoomOpen(true); }
    else heroTap.current = now;
  };

  // BUG-068 — prev/next arrow handlers + keyboard support. Wraps around so
  // pressing right on the last photo loops back to the first, mirroring how
  // most carousel components behave. Keyboard arrows only fire when the
  // claim modal isn't open so they don't fight modal focus.
  const goPrev = useCallback(() => {
    if (galleryPhotos.length <= 1) return;
    setActivePhotoIdx((idx) => (idx - 1 + galleryPhotos.length) % galleryPhotos.length);
  }, [galleryPhotos.length]);
  const goNext = useCallback(() => {
    if (galleryPhotos.length <= 1) return;
    setActivePhotoIdx((idx) => (idx + 1) % galleryPhotos.length);
  }, [galleryPhotos.length]);
  useEffect(() => {
    if (!hasMultiplePhotos) return;
    const onKey = (e) => {
      // Don't hijack typing in inputs / when a modal is open.
      if (showClaim || showAsk) return;
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft")  { e.preventDefault(); goPrev(); }
      if (e.key === "ArrowRight") { e.preventDefault(); goNext(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasMultiplePhotos, goPrev, goNext, showClaim, showAsk]);

  const seller = item.seller;
  // ⋮ Report this listing, Block the seller (lib/blocks.ts): signed in and
  // not your own listing. Blocked: the listing is hidden now, so back.
  const canReport = !!accessToken && !isMyOwnItem && !!seller?.id;
  const sellerPublic = publicName(seller?.name);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockTarget, setBlockTarget] = useState(null);
  async function submitListingReport({ reason, details }) {
    await apiRequest("/api/submissions", {
      method: "POST", token: accessToken,
      body: JSON.stringify({
        type: "LISTING_REPORT",
        source: "item-buyer",
        payload: {
          message: details ? reason + ": " + details : reason,
          reason, details: details || undefined,
          itemId: item.id, itemTitle: item.title,
          reportedUserId: seller?.id, reportedUserName: seller?.name,
        },
      }),
    });
  }
  // The seller row's place line: the neighbourhood once, plus the distance
  // only when it adds something ("Barrhaven", "Stonebridge · ~3.0 km away").
  // It used to join neighbourhood + distanceLabel, and the label's fallback
  // is "In <neighbourhood>", so it read "Barrhaven · In Barrhaven".
  const sellerLocation = sellerLocationText(seller.neighbourhood, seller.dist);
  const isShelf = item.layer === "shelf";
  // While the Drop is running the two pools are one. A Shelf item is
  // claimable right now, alongside everything in the Drop, so it wears the
  // LIVE DROP badge and sheds its Shelf markers entirely — telling the buyer
  // "on the shelf" mid-Drop sorts it into a category that isn't live at that
  // moment. The feed already merges the pools this way (see the unified live
  // pool in DiscoverPage) and so does ItemCard via `liveMode`; this is the
  // detail page catching up with both.
  //
  // It reverts on its own when the Drop closes (the root's Drop clock), and
  // every unsold item is a Shelf item again — which is also where the
  // backend now parks them (see rolloverUnsoldItemsToShelf).
  //
  // Where the item sits right now, by the shared rule (lib/dropPlacement.ts:
  // the API's dropPlacement, moved on by the page's clock). The photo's pill
  // used to read the pool alone (`layer === "drop"`), and a queued item is
  // already in the Drop pool days before its Drop opens, so a Sneak Peek item
  // wore "LIVE DROP" while the panel beside it said "Claims open Saturday".
  // Now: queued → Sneak Peek, live → Live Drop, Shelf → On the Shelf, and it
  // switches at the second the Drop opens or closes, without a reload.
  const placement = useItemPlacement(item);
  const nowMs = useDropClockNow();
  const isQueued = placement === "queued";
  const showLiveTag = placement === "live";
  const showShelfTag = placement === "shelf";
  const opensText = isQueued ? opensLabel(item.dropOpensAt, nowMs) : null;
  // Claimed, or a Drop item still queued (its Drop hasn't opened): the
  // backend refuses a claim in both cases, so the CTA is parked and the offer
  // hint under it would be describing a flow the buyer can't open. Computed
  // here rather than inside the CTA's IIFE so the hint can share it.
  const notClaimable = item.status === "claimed" || item.status === "closed" || isQueued;
  // Sold, taken down or removed: a notice instead of the claim button (and no
  // Ask). Reserved keeps its "Already claimed" button.
  const closedNotice = item.closedReason === "Sold" ? "This item has sold. Nobody can claim it now."
    : item.closedReason === "Taken down" || item.closedReason === "Removed" || item.status === "closed" ? "This listing is closed. Nobody can claim it now."
    : null;
  // My own open claim on this item, if any — see myClaimState.
  const myClaimKind = isMyOwnItem ? null : myClaimState(myClaim);
  const myClaimUi = myClaimKind ? myClaimLabels(myClaimKind, myClaim, item.seller?.name, item.price) : null;
  const accent = C.green;
  const accentBg = C.greenMist;
  const discount = item.origPrice ? Math.round((1 - item.price / item.origPrice) * 100) : null;

  // The dialog has already said "Claim sent!": "View in Claims" goes there
  // now; Done (×, Esc, backdrop) stays on this page, which shows the claim.
  const handleClaimConfirm = (slot, price, realClaim, opts) => {
    setShowClaim(false);
    onClaimComplete({ ...item, price }, slot, realClaim);
    if (opts && opts.viewClaims) onGoToClaims();
  };

  return (
    <div style={{ paddingBottom: 40 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
      <button onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 999, border: "1px solid " + C.fawn, background: C.paper, cursor: "pointer", fontFamily: D.font, fontSize: 13, fontWeight: 700, color: C.mink, marginBottom: 24 }}>
        <ArrowLeft size={14}/> Back
      </button>
        {canReport && (
          <ThreadMenu
            label="More options for this listing"
            items={[
              { id: "report", label: "Report listing", icon: <Flag size={16}/>, onSelect: () => setReportOpen(true), danger: true },
              { id: "block", label: "Block " + sellerPublic, icon: <Ban size={16}/>, onSelect: () => setBlockTarget({ userId: seller.id, name: sellerPublic }), danger: true },
            ]}
          />
        )}
      </div>
      {reportOpen && (
        <ReportDialog
          kind="listing"
          subject={item.title}
          onSubmit={submitListingReport}
          onClose={() => setReportOpen(false)}
          blockName={sellerPublic}
          onReportedAndBlock={() => { setReportOpen(false); setBlockTarget({ userId: seller.id, name: sellerPublic, preconfirmed: true }); }}
        />
      )}
      {blockTarget && (
        <BlockDialog
          userId={blockTarget.userId}
          name={blockTarget.name}
          token={accessToken}
          preconfirmed={!!blockTarget.preconfirmed}
          onBlocked={() => { setBlockTarget(null); (onBlocked || onBack)(); }}
          onClose={() => setBlockTarget(null)}
        />
      )}

      {/* Two columns: the image + everything that describes the item on the
          left, the purchase panel in a narrower rail on the right. The page
          shell is already a centred 1280px column, inside the 1200–1320
          band the brief asks for. */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "minmax(0, 1fr) 380px", gap: isMobile ? 24 : 48, alignItems: "start" }}>
        <div>
          {/* Image area with badge overlays.
              BUG-066 — heroSrc swaps with the active thumbnail. Photo
              count pill in the bottom-right tells the buyer there's more
              to see when sources > 1. */}
          {/* The hero fills the whole gallery box, edge to edge (ItemImage's
              default objectFit: "cover", centred). It used to contain the photo
              with padding instead, so nothing was ever cropped, but that left
              wide and tall photos floating in empty bands. The trade-off is
              back: a photo far from the box's shape loses its edges here.

              maxHeight caps the box as well. At 4/3 the left column runs to
              roughly 640px tall on a desktop, which pushed the item past the
              fold; the cap keeps the photo on screen next to the purchase
              panel. */}
          <div onDoubleClick={onHeroDoubleClick} onTouchEnd={onHeroTouchEnd} style={{ position: "relative", aspectRatio: "4/3", maxHeight: isMobile ? 340 : 480, borderRadius: 16, background: C.sand, display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid " + C.fawn, marginBottom: isMobile ? 12 : 16, overflow: "hidden", cursor: canZoom ? "zoom-in" : undefined, touchAction: canZoom ? "manipulation" : undefined }}>
            <ItemImage src={heroSrc} emojiSize={160}/>
            {/* Keyboard route to the same viewer: invisible until it has focus. */}
            {canZoom && (
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                onFocus={() => setZoomBtnFocused(true)}
                onBlur={() => setZoomBtnFocused(false)}
                style={{ position: "absolute", left: 14, bottom: 14, zIndex: 2, padding: "7px 12px", borderRadius: 999, border: "none", background: "rgba(31,29,25,0.75)", color: "#fff", fontFamily: D.font, fontSize: 12, fontWeight: 700, cursor: "pointer", opacity: zoomBtnFocused ? 1 : 0, pointerEvents: zoomBtnFocused ? "auto" : "none" }}
              >
                Enlarge photo
              </button>
            )}
            {/* BUG-068 — prev/next arrow buttons on the hero. Always visible
                when there are 2+ photos so buyers can flip without scrolling
                down to thumbnails. Arrow keys on keyboard also work (see
                effect above). */}
            {hasMultiplePhotos && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous photo"
                  style={{
                    position:     "absolute",
                    left:         12,
                    top:          "50%",
                    transform:    "translateY(-50%)",
                    width:        isMobile ? 38 : 44,
                    height:       isMobile ? 38 : 44,
                    borderRadius: "50%",
                    border:       "1px solid " + C.fawn,
                    background:   "rgba(255,255,255,0.92)",
                    backdropFilter: "blur(6px)",
                    cursor:       "pointer",
                    display:      "flex",
                    alignItems:   "center",
                    justifyContent: "center",
                    color:        C.ink,
                    boxShadow:    "0 2px 8px rgba(31,29,25,0.12)",
                    transition:   "background 150ms, transform 150ms",
                    zIndex:       2,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.transform = "translateY(-50%) scale(1.05)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.92)"; e.currentTarget.style.transform = "translateY(-50%) scale(1)"; }}
                >
                  <ChevronLeft size={isMobile ? 18 : 22} strokeWidth={2.4}/>
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next photo"
                  style={{
                    position:     "absolute",
                    right:        12,
                    top:          "50%",
                    transform:    "translateY(-50%)",
                    width:        isMobile ? 38 : 44,
                    height:       isMobile ? 38 : 44,
                    borderRadius: "50%",
                    border:       "1px solid " + C.fawn,
                    background:   "rgba(255,255,255,0.92)",
                    backdropFilter: "blur(6px)",
                    cursor:       "pointer",
                    display:      "flex",
                    alignItems:   "center",
                    justifyContent: "center",
                    color:        C.ink,
                    boxShadow:    "0 2px 8px rgba(31,29,25,0.12)",
                    transition:   "background 150ms, transform 150ms",
                    zIndex:       2,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.transform = "translateY(-50%) scale(1.05)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.92)"; e.currentTarget.style.transform = "translateY(-50%) scale(1)"; }}
                >
                  <ChevronRight size={isMobile ? 18 : 22} strokeWidth={2.4}/>
                </button>
              </>
            )}
            {hasMultiplePhotos && (
              <span style={{ position: "absolute", bottom: 14, right: 14, display: "flex", alignItems: "center", gap: 5, padding: "5px 11px", borderRadius: 999, background: "rgba(31,29,25,0.75)", backdropFilter: "blur(6px)", color: "#fff", fontFamily: D.font, fontSize: 11, fontWeight: 700, letterSpacing: "0.02em" }}>
                {safeIdx + 1} / {galleryPhotos.length}
              </span>
            )}
            {/* Top-left: stacked badges */}
            <div style={{ position: "absolute", top: 18, left: 18, display: "flex", flexDirection: "column", gap: 8 }}>
              {/* Queued for a Drop that hasn't opened: the Sneak Peek pill the
                  Saved card wears, with the opening beside it where the photo
                  has room for it. */}
              {isQueued && (
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: D.font, fontSize: 11, fontWeight: 700, letterSpacing: "0.04em", padding: "5px 11px", borderRadius: 999, background: C.amberSoft, color: C.amberDeep, border: "1px solid " + C.amberDeep + "33", whiteSpace: "nowrap" }}>
                  <Clock size={11} aria-hidden="true"/> Sneak Peek
                  {opensText && !isMobile && (<>
                    <span aria-hidden="true">·</span>
                    <span style={{ fontWeight: 600, letterSpacing: 0 }}>{opensText}</span>
                  </>)}
                </span>
              )}
              {showLiveTag && (
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: D.font, fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", padding: "6px 12px", borderRadius: 999, background: C.ink, color: "#fff" }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: C.green, boxShadow: "0 0 0 3px " + C.green + "40", animation: "pulseGreen 2s infinite" }}/>
                  LIVE DROP
                </span>
              )}
              {showShelfTag && (
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: D.font, fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", padding: "6px 12px", borderRadius: 999, background: C.amber, color: "#fff" }}>
                  <Package size={11}/> ON THE SHELF
                </span>
              )}
              {item.priceDrop && (
                <span style={{ display: "flex", alignItems: "center", gap: 5, fontFamily: D.font, fontSize: 10, fontWeight: 600, letterSpacing: "0.06em", padding: "5px 11px", borderRadius: 999, background: C.claret, color: "#fff" }}>
                  <TrendingDown size={11}/> PRICE DROP
                </span>
              )}
            </div>
            {/* Top-right: watchers */}
            {item.watchers && (
              <div style={{ position: "absolute", top: 18, right: 18, display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 999, background: "rgba(255,255,255,0.95)", backdropFilter: "blur(6px)", border: "1px solid " + C.fawn }}>
                <Eye size={12} style={{ color: C.mink }}/>
                <span style={{ fontFamily: D.font, fontSize: 12, fontWeight: 700, color: C.ink }}>{item.watchers} watching</span>
              </div>
            )}
          </div>

          {/* BUG-066 — thumbnail strip. Shown only when there are 2+ photos.
              Click a thumbnail to swap the hero. Active thumb gets the brand
              accent ring; others a subtle hover lift. Horizontal scrolls on
              mobile for 4+ photos. */}
          {hasMultiplePhotos && (
            <div
              style={{
                display:        "flex",
                gap:            isMobile ? 8 : 10,
                marginBottom:   isMobile ? 16 : 24,
                overflowX:      "auto",
                paddingBottom:  6, // space for scrollbar on overflow
                scrollbarWidth: "thin",
              }}
              className="preview-scroll"
              aria-label="Item photos"
            >
              {galleryPhotos.map((src, i) => {
                const isActive = i === safeIdx;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActivePhotoIdx(i)}
                    aria-label={`Show photo ${i + 1} of ${galleryPhotos.length}`}
                    aria-pressed={isActive}
                    style={{
                      flex:         "0 0 auto",
                      width:        isMobile ? 64 : 78,
                      height:       isMobile ? 64 : 78,
                      borderRadius: 10,
                      // The active thumb is marked by its border alone — the
                      // coloured glow it used to carry was the loudest thing
                      // on the page.
                      border:       isActive ? `2px solid ${accent}` : `1px solid ${C.fawn}`,
                      boxShadow:    "none",
                      padding:      0,
                      background:   C.paper,
                      overflow:     "hidden",
                      cursor:       "pointer",
                      transition:   "border-color 150ms",
                    }}
                  >
                    <ItemImage
                      src={src}
                      emojiSize={28}
                      imgStyle={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    />
                  </button>
                );
              })}
            </div>
          )}

          {/* 4-column details grid */}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, minmax(0, 1fr))" : "repeat(4, minmax(0, 1fr))", gap: 10, marginBottom: 24 }}>
            <div style={{ padding: "16px 12px", borderRadius: 12, background: C.paper, border: "1px solid " + C.fawn, textAlign: "center" }}>
              <Shield size={16} style={{ color: accent, margin: "0 auto 6px", display: "block" }}/>
              <p style={{ fontFamily: D.font, fontSize: 10.5, fontWeight: 500, color: C.ash, letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 5 }}>Condition</p>
              <p style={{ fontFamily: D.font, fontSize: 14, fontWeight: 600, color: C.ink, lineHeight: 1.3 }}>{item.condition}</p>
            </div>
            <div style={{ padding: "16px 12px", borderRadius: 12, background: C.paper, border: "1px solid " + C.fawn, textAlign: "center" }}>
              <MapPin size={16} style={{ color: accent, margin: "0 auto 6px", display: "block" }}/>
              <p style={{ fontFamily: D.font, fontSize: 10.5, fontWeight: 500, color: C.ash, letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 5 }}>Distance</p>
              <p style={{ fontFamily: D.font, fontSize: 14, fontWeight: 600, color: C.ink, lineHeight: 1.3 }}>{seller.dist || seller.neighbourhood || "Nearby"}</p>
            </div>
            {/* Listed, for Shelf and Drop items alike. */}
            <div style={{ padding: "16px 12px", borderRadius: 12, background: C.paper, border: "1px solid " + C.fawn, textAlign: "center" }}>
              <Package size={16} style={{ color: accent, margin: "0 auto 6px", display: "block" }}/>
              <p style={{ fontFamily: D.font, fontSize: 10.5, fontWeight: 500, color: C.ash, letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 5 }}>Listed</p>
              <p style={{ fontFamily: D.font, fontSize: 14, fontWeight: 600, color: C.ink, lineHeight: 1.3 }}>{listedAgoLabel(item)}</p>
            </div>
            <div style={{ padding: "16px 12px", borderRadius: 12, background: C.paper, border: "1px solid " + C.fawn, textAlign: "center" }}>
              {/* Money icons throughout — a bare checkmark read as "payment
                  confirmed" rather than "this is how you pay". */}
              {(item.paymentMethod === "cash") ? <DollarSign size={16} style={{ color: accent, margin: "0 auto 6px", display: "block" }}/> : (item.paymentMethod === "etransfer") ? <Banknote size={16} style={{ color: accent, margin: "0 auto 6px", display: "block" }}/> : <Wallet size={16} style={{ color: accent, margin: "0 auto 6px", display: "block" }}/>}
              <p style={{ fontFamily: D.font, fontSize: 10.5, fontWeight: 500, color: C.ash, letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 5 }}>Payment</p>
              <p style={{ fontFamily: D.font, fontSize: 14, fontWeight: 600, color: C.ink, lineHeight: 1.3 }}>
                {(item.paymentMethod === "cash") ? "Cash only" : (item.paymentMethod === "etransfer") ? "e-Transfer" : "Cash or e-Transfer"}
              </p>
            </div>
          </div>

          {/* Pickup availability — read directly off the item.
              When the buyer dashboard moves from mock data to /api/items, the
              backend already populates these fields per the Phase 2 schema. */}
          {(() => {
            const pickup = formatPickupSummary(item);
            return (
              <div style={{ padding: "20px 28px", borderRadius: 16, background: C.paper, border: "1px solid " + C.fawn, marginBottom: 16 }}>
                <h3 style={{ fontFamily: D.font, fontSize: 15, fontWeight: 600, color: C.mink, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 14 }}>Pickup availability</h3>
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", gap: 14 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 11, background: C.greenMist, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Calendar size={16} style={{ color: C.greenDeep }}/>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontFamily: D.font, fontSize: 10, fontWeight: 600, color: C.ash, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 2 }}>Days</p>
                      <p style={{ fontFamily: D.font, fontSize: 14, fontWeight: 600, color: C.ink }}>{pickup.days}</p>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: pickup.windowList.length > 1 ? "flex-start" : "center", gap: 11 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 11, background: C.amberMist, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Clock size={16} style={{ color: C.amberDeep }}/>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontFamily: D.font, fontSize: 10, fontWeight: 600, color: C.ash, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 2 }}>Time windows</p>
                      {pickup.windowList.length === 0 ? (
                        <p style={{ fontFamily: D.font, fontSize: 14, fontWeight: 600, color: C.ink }}>{pickup.windows}</p>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {pickup.windowList.map((w) => (
                            <p key={w.id} style={{ fontFamily: D.font, lineHeight: 1.3 }}>
                              <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: C.ink }}>{w.label}</span>
                              <span style={{ display: "block", fontSize: 13, fontWeight: 500, color: C.mink, whiteSpace: "nowrap" }}>{w.time}</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <p style={{ fontFamily: D.font, fontSize: 11, fontWeight: 500, color: C.ash, marginTop: 12, lineHeight: 1.5, fontStyle: "italic" }}>
                  The seller shares pickup details in Messages once your claim is accepted.
                </p>
              </div>
            );
          })()}

          {/* About this item */}
          <div style={{ padding: "24px 28px", borderRadius: 16, background: C.paper, border: "1px solid " + C.fawn, marginBottom: 24 }}>
            <h3 style={{ fontFamily: D.font, fontSize: 15, fontWeight: 600, color: C.mink, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 12 }}>About this item</h3>
            <p style={{ fontFamily: D.font, fontSize: 15, fontWeight: 500, color: C.ink, lineHeight: 1.7 }}>{item.description}</p>
            <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              <span style={{ fontFamily: D.font, fontSize: 12, fontWeight: 700, padding: "5px 12px", borderRadius: 999, background: C.greenMist, color: C.greenDeep }}>{item.category}</span>
              <span style={{ fontFamily: D.font, fontSize: 12, fontWeight: 700, padding: "5px 12px", borderRadius: 999, background: C.sand, color: C.mink, border: "1px solid " + C.fawn }}>{item.condition}</span>
              {item.saves > 10 && <span style={{ fontFamily: D.font, fontSize: 12, fontWeight: 700, padding: "5px 12px", borderRadius: 999, background: C.claretMist, color: C.claret, display: "flex", alignItems: "center", gap: 4 }}><Heart size={11} fill={C.claret}/> {item.saves} saves</span>}
            </div>
          </div>

          {/* Questions & Answers */}
          <div style={{ padding: "24px 28px", borderRadius: 16, background: C.paper, border: "1px solid " + C.fawn }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <h3 style={{ fontFamily: D.font, fontSize: 15, fontWeight: 600, color: C.mink, letterSpacing: "0.1em", textTransform: "uppercase" }}>Questions & Answers</h3>
              <span style={{ fontFamily: D.font, fontSize: 11, fontWeight: 700, color: C.ash, padding: "3px 10px", borderRadius: 999, background: C.sand, border: "1px solid " + C.fawn }}>
                {questions.length} {questions.length === 1 ? "question" : "questions"}
              </span>
            </div>

            {questionsLoading ? (
              <div style={{ textAlign: "center", padding: "20px 10px" }}>
                <p style={{ fontFamily: D.font, fontSize: 13, fontWeight: 600, color: C.ash }}>Loading questions…</p>
              </div>
            ) : questions.length === 0 ? (
              <div style={{ textAlign: "center", padding: "20px 10px", color: C.ash }}>
                <MessageCircle size={24} style={{ color: C.smoke, marginBottom: 8 }}/>
                <p style={{ fontFamily: D.font, fontSize: 13, fontWeight: 600, color: C.mink }}>No questions yet.</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 14 }}>
                {questions.map((qa) => {
                  const askerName = memberName(qa.askerName, "Buyer");
                  const answered  = !!qa.answer;
                  // The seller who answered (feedback point 7): their own photo,
                  // chosen avatar or initials, "First L.", and a Seller badge
                  // ("You" when it's the signed-in seller's own item). An older
                  // API without answeredBy falls back to "Seller" and initials.
                  const answerer = qa.answeredBy || null;
                  const answererName = answerer?.name || "Seller";
                  const answerIsMine = !!(answerer && currentUserId && answerer.id === currentUserId);
                  return (
                    <div key={qa.id} style={{ padding: 16, borderRadius: 14, background: C.sand, border: "1px solid " + C.fawn }}>
                      {/* Question */}
                      <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
                        <UserAvatar avatar={qa.askerAvatar} name={askerName} size={28} decorative initialsBg={avatarBg(askerName)} fontFamily={D.font} fontWeight={600} fontSize={10}/>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3, flexWrap: "wrap" }}>
                            <span style={{ fontFamily: D.font, fontSize: 12, fontWeight: 700, color: C.ink }}>{askerName}</span>
                            {qa.isMine && (
                              <span style={{ fontFamily: D.font, fontSize: 9, fontWeight: 600, padding: "1px 6px", borderRadius: 4, background: C.greenMist, color: C.greenDeep, letterSpacing: "0.05em" }}>YOU</span>
                            )}
                            <span style={{ fontFamily: D.font, fontSize: 10, fontWeight: 600, color: C.ash }}>· {relativeTimeShort(qa.createdAt)}</span>
                          </div>
                          <p style={{ fontFamily: D.font, fontSize: 13, fontWeight: 600, color: C.ink, lineHeight: 1.5 }}>{qa.body}</p>
                        </div>
                      </div>
                      {/* Answer — or an explicit awaiting state, so an unanswered
                          question doesn't render as a blank reply block. */}
                      {answered ? (
                        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, paddingLeft: 10, borderLeft: "2px solid " + accent + "40" }}>
                          <UserAvatar avatar={answerer?.avatar || null} name={answererName} size={28} decorative initialsBg={avatarBg(answererName)} fontFamily={D.font} fontWeight={600} fontSize={10}/>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3, flexWrap: "wrap" }}>
                              <span style={{ fontFamily: D.font, fontSize: 12, fontWeight: 700, color: C.ink }}>{answerer ? answererName : "Seller"}</span>
                              {answerer && (
                                <span style={{ fontFamily: D.font, fontSize: 9, fontWeight: 600, padding: "1px 6px", borderRadius: 4, background: C.greenMist, color: C.greenDeep, letterSpacing: "0.05em" }}>{answerIsMine ? "YOU" : "SELLER"}</span>
                              )}
                              <span style={{ fontFamily: D.font, fontSize: 10, fontWeight: 600, color: C.ash }}>· {relativeTimeShort(qa.answeredAt)}</span>
                            </div>
                            <p style={{ fontFamily: D.font, fontSize: 13, fontWeight: 500, color: C.mink, lineHeight: 1.6 }}>{qa.answer}</p>
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: "flex", alignItems: "center", gap: 8, paddingLeft: 10, borderLeft: "2px solid " + C.fawn }}>
                          <Clock size={13} style={{ color: C.ash, flexShrink: 0 }}/>
                          <p style={{ fontFamily: D.font, fontSize: 12, fontWeight: 600, color: C.ash, lineHeight: 1.5 }}>Awaiting the seller&apos;s answer.</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Ask a question: an invitation, not a second "buy" button. A
                pale green card (the page's claim button is solid green, so this
                stays clearly secondary to it) holding a prompt, the Q&A rules
                and a solid green button. Not shown on your own listing, nor
                while this buyer has a claim in play: they ask the seller in
                Messages then (the backend refuses a new question too). */}
            {!isMyOwnItem && claimThread && (
              <p data-qa-claim-note="" style={{ marginTop: 6, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, fontFamily: D.font, fontSize: 13, fontWeight: 500, color: C.mink, lineHeight: 1.5 }}>
                <MessageCircle size={15} aria-hidden="true" style={{ color: C.greenDeep, flexShrink: 0 }}/>
                <span>You have a claim on this item. Ask the seller anything in{" "}
                <a
                  href={"/buyer?mode=buyer&tab=messages&conversation=" + encodeURIComponent(claimThread.conversationId)}
                  onClick={e => { if (!openClaimThreadById || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); openClaimThreadById(claimThread.conversationId); }}
                  style={{ display: "inline-block", padding: "12px 0", margin: "-12px 0", color: C.greenDeep, fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 3 }}
                >Messages</a>.</span>
              </p>
            )}
            {/* Not on a closed listing: nobody can claim it, so there's nothing to ask. */}
            {!isMyOwnItem && !claimThread && !closedNotice && (
              <div style={{ marginTop: 6, padding: isMobile ? "16px 16px 18px" : "18px 20px", borderRadius: 14, background: QA_PROMPT_BG, border: "1px solid " + C.green + "33", display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "stretch" : "center", gap: isMobile ? 14 : 20 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontFamily: D.font, fontSize: 15, fontWeight: 700, color: C.ink, letterSpacing: "-0.01em" }}>Have a question about this item?</p>
                  <p id="qa-guidance" style={{ display: "flex", alignItems: "flex-start", gap: 7, marginTop: 6, fontFamily: D.font, fontSize: 12.5, fontWeight: 500, color: C.mink, lineHeight: 1.55 }}>
                    <ShieldCheck size={15} aria-hidden="true" style={{ color: C.greenDeep, flexShrink: 0, marginTop: 1 }}/>
                    <span>{QA_GUIDANCE}</span>
                  </p>
                </div>
                <button onClick={() => setShowAsk(true)} aria-describedby="qa-guidance" className="cta-primary dy-ask-cta" style={{ flexShrink: 0, minHeight: 46, padding: "12px 22px", borderRadius: 999, border: "none", background: C.green, color: "#fff", fontFamily: D.font, fontSize: 14, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: "0 2px 0 " + C.greenDeep, whiteSpace: "nowrap" }}>
                  <MessageCircle size={16} aria-hidden="true"/> Ask a question
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Purchase panel — one surface holding the title, price, seller and
            the actions, rather than four free-floating blocks. It's the only
            element on the page carrying a shadow, and a light one. */}
        <div style={{ position: "sticky", top: 120, background: C.paper, border: D.border, borderRadius: 16, boxShadow: D.shadow, padding: isMobile ? 20 : 24 }}>
          {showShelfTag && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: D.font, fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: C.amberDeep, padding: "5px 11px", background: C.amberMist, borderRadius: 999, marginBottom: 14 }}>
              <Package size={12}/> On the Shelf
            </span>
          )}

          {/* Geist carries a lot of weight at 800; 900 turns the title into a
              slab. Tighter tracking does the "confident" work instead. */}
          <h1 style={{ fontFamily: D.font, fontSize: isMobile ? 26 : 30, fontWeight: 700, color: C.ink, letterSpacing: "-0.02em", lineHeight: 1.18, marginBottom: 12 }}>{item.title}</h1>

          <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 22 }}>
            <span style={{ fontFamily: D.font, fontSize: isMobile ? 34 : 40, fontWeight: 700, color: priceColor(item.price, accent), letterSpacing: "-0.03em" }}>{priceText(item.price)}</span>
            {item.origPrice && <span style={{ fontFamily: D.font, fontSize: 17, fontWeight: 500, color: C.ash, textDecoration: "line-through" }}>${item.origPrice}</span>}
            {discount && <span style={{ fontFamily: D.font, fontSize: 12, fontWeight: 600, color: C.amberDeep, background: C.amberMist, padding: "3px 10px", borderRadius: 8 }}>Save {discount}%</span>}
          </div>

          {/* Seller row — inside the panel now, so it's a divider-separated
              row rather than a card nested in a card. */}
          <button onClick={() => onViewSeller && seller?.id && !isDeletedMember(seller.name) && onViewSeller({ id: seller.id, name: seller.name })} disabled={!seller?.id || isDeletedMember(seller.name)} style={{ width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 12, padding: "16px 0", borderRadius: 0, border: "none", borderTop: D.border, borderBottom: D.border, background: "transparent", cursor: "pointer", marginBottom: 20 }}
            onMouseEnter={e => { e.currentTarget.style.background = C.sand; }}
            onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}>
            <UserAvatar avatar={seller.avatar} name={seller.name} size={44} decorative initialsBg={avatarBg(seller.name)} fontFamily={D.font} fontWeight={600} fontSize={15}/>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontFamily: D.font, fontSize: 14, fontWeight: 600, color: C.ink }}>{seller.name}</p>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2, flexWrap: "wrap" }}>
                {sellerLocation && (
                  // One line: a long neighbourhood truncates with an ellipsis
                  // (full text in the tooltip) instead of wrapping.
                  <span title={sellerLocation} style={{ fontFamily: D.font, fontSize: 11, fontWeight: 700, color: C.mink, display: "flex", alignItems: "center", gap: 3, minWidth: 0, maxWidth: "100%" }}>
                    <MapPin size={10} style={{ flexShrink: 0 }}/>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sellerLocation}</span>
                  </span>
                )}
                {seller.rating && <span style={{ fontFamily: D.font, fontSize: 11, fontWeight: 700, color: C.amberDeep, display: "flex", alignItems: "center", gap: 3 }}><Star size={10} fill={C.amber} strokeWidth={0}/> {seller.rating}</span>}
              </div>
            </div>
            {true && (
              <span style={{ display:"flex", alignItems:"center", gap:4, padding:"6px 12px", borderRadius:999, background:C.greenMist, color:C.greenDeep, fontFamily:D.font, fontSize:11, fontWeight:600, whiteSpace:"nowrap" }}>View profile <ChevronRight size={12}/></span>
            )}
          </button>


          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
            {isMyOwnItem ? (
              // Self-ownership safety net — see BUG-050. Surface the right
              // affordance instead of giving the seller buttons they can't
              // actually use.
              <>
                <div style={{ padding: 14, borderRadius: 14, border: "1px solid " + C.amber + "55", background: C.amberMist }}>
                  <p style={{ fontFamily: D.font, fontSize: 13, fontWeight: 600, color: C.amberDeep, marginBottom: 4 }}>This is your listing</p>
                  <p style={{ fontFamily: D.font, fontSize: 12, fontWeight: 600, color: C.mink, lineHeight: 1.5 }}>
                    You can&apos;t claim or message yourself. Manage edits, photos, and price in the Seller view.
                  </p>
                </div>
                {onSwitchRole && (
                  <button onClick={onSwitchRole} className="cta-primary" style={{ padding: "13px 0", borderRadius: 12, border: "none", background: accent, color: "#fff", fontFamily: D.font, fontSize: 14, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
                    Open in Seller view <ChevronRight size={15}/>
                  </button>
                )}
              </>
            ) : (
              <>
                {/* My own open claim on this item (myClaimState — the same reading
                    the card uses). It replaces the claim button: claiming again
                    only fails ("You already have an offer on this item"). A
                    status, not a disabled button, and announced when it changes
                    (the seller accepts, counters or declines while it's open). */}
                {myClaimUi ? (
                  <>
                    {/* Focus lands here after the claim dialog closes (the Claim
                        button it came from is gone): see ClaimModal's returnFocus. */}
                    <div id="dy-claim-status" tabIndex={-1} className="dy-focus" role="status" aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 8, borderRadius: 12 }}>
                      <div style={{ padding: "14px 16px", borderRadius: 12, background: myClaimUi.tone.bg, border: "1px solid " + myClaimUi.tone.border, color: myClaimUi.tone.color, fontFamily: D.font, fontSize: 15, fontWeight: 650, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, textAlign: "center" }}>
                        <myClaimUi.Icon size={17} strokeWidth={2.2} aria-hidden="true" style={{ flexShrink: 0 }}/> {myClaimUi.status}
                      </div>
                      <p style={{ fontFamily: D.font, fontSize: 12.5, fontWeight: 500, color: C.mink, textAlign: "center", lineHeight: 1.45 }}>{myClaimUi.note}</p>
                    </div>
                    {/* A real link (the ?conversation= deep link), handled in-app. */}
                    <a
                      href={"/buyer?mode=buyer&tab=messages" + (myClaim.raw?.conversationId ? "&conversation=" + encodeURIComponent(myClaim.raw.conversationId) : "")}
                      onClick={e => {
                        if (!onOpenClaimThread || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        onOpenClaimThread(myClaim);
                      }}
                      className="dy-claim-thread-link"
                      style={{ alignSelf: "center", display: "inline-flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 12px", fontFamily: D.font, fontSize: 13.5, fontWeight: 650, color: C.greenDeep, textDecoration: "underline", textUnderlineOffset: 3 }}
                    >
                      <MessageCircle size={15} aria-hidden="true"/> {myClaimUi.link}
                    </a>
                  </>
                ) : closedNotice ? (
                  <div role="status" className="dy-closed-notice" style={{ padding: "14px 16px", borderRadius: 12, background: C.sand, border: "1px solid " + C.fawn, color: C.mink, fontFamily: D.font, fontSize: 14, fontWeight: 650, lineHeight: 1.45, display: "flex", alignItems: "center", gap: 10 }}>
                    <Lock size={17} strokeWidth={2.2} aria-hidden="true" style={{ flexShrink: 0 }}/> {closedNotice}
                  </div>
                ) : (<>
                {/* Primary claim CTA — works for all item types including Shelf.
                    Disabled for claimed items, and for Drop-pool items still in
                    PREVIEW ("preview"): the backend rejects those until the Drop
                    opens, so offering the modal only wastes the buyer's time. */}
                {(() => {
                  const label = item.status === "claimed"
                    ? "Already claimed"
                    : isQueued
                      ? "Claims open " + dropOpenDay() + " " + dropOpenHour()
                      : (isShelf ? "Claim at $" + item.price : "Claim this item");
                  return (
                    <button onClick={() => setShowClaim(true)} disabled={notClaimable} className="cta-primary" style={{ padding: "15px 0", borderRadius: 12, border: "none", background: notClaimable ? C.fawn : accent, color: notClaimable ? C.ash : "#fff", fontFamily: D.font, fontSize: 15, fontWeight: 650, cursor: notClaimable ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
                      {isQueued ? <><Clock size={17}/> {label}</> : label}
                    </button>
                  );
                })()}

                {/* The offer hint belongs directly under the claim CTA — it
                    describes what happens inside that flow, so it reads with
                    the button instead of trailing the whole stack.

                    It used to be gated on `isShelf`, which hid it on every
                    Drop item. ClaimModal's "Make a different offer" option has
                    no layer gate, and neither does the backend —
                    POST /api/items/:id/claim takes an optional `amount` for any
                    item — so the hint was true on a Drop listing too and just
                    wasn't being shown. Only the "sellers often flex on Shelf
                    prices" half was Shelf-specific, so that clause now swaps
                    for a neutral one off the Shelf. */}
                {!notClaimable && (
                  <p style={{ fontFamily: D.font, fontSize: 11, fontWeight: 600, color: C.ash, textAlign: "center" }}>
                    {showShelfTag
                      ? "Or make an offer during claim — sellers often flex on Shelf prices."
                      : "Or make an offer during claim — you can propose your own price."}
                  </p>
                )}
                </>)}

                {/* Secondary row: Save + Ask. Not while a claim is in play:
                    buyer and seller talk in Messages then. */}
                {!claimThread && (
                <div style={{ display: "grid", gridTemplateColumns: closedNotice ? "1fr" : "1fr 1fr", gap: 8 }}>
                  <button onClick={toggleSave} style={{ padding: "11px 0", borderRadius: 12, border: "1px solid " + (saved ? C.claret : C.fawn), background: saved ? C.claretMist : C.paper, color: saved ? C.claret : C.mink, fontFamily: D.font, fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                    <Heart size={14} fill={saved ? C.claret : "none"}/> {saved ? "Saved" : "Save"}
                  </button>
                  {!closedNotice && (
                    <button onClick={() => setShowAsk(true)} style={{ padding: "11px 0", borderRadius: 12, border: "1px solid " + C.fawn, background: C.paper, color: C.mink, fontFamily: D.font, fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                      <MessageCircle size={14}/> Ask
                    </button>
                  )}
                </div>
                )}
              </>
            )}
          </div>

        </div>
      </div>

      {zoomOpen && canZoom && <PhotoLightbox key={heroSrc} src={heroSrc} title={item.title} index={safeIdx} count={Math.max(1, galleryPhotos.length)} onPrev={goPrev} onNext={goNext} onClose={() => setZoomOpen(false)}/>}
      {showClaim && <ClaimModal item={item} onClose={() => setShowClaim(false)} onConfirm={handleClaimConfirm} accessToken={accessToken} onGoToMessages={onGoToMessages} onClaimCreated={onClaimCreated}/>}
      {showAsk && <AskModal item={item} onClose={() => setShowAsk(false)} onSend={async (msg) => {
        // Posts a PUBLIC question onto the item's Q&A — visible to every buyer
        // browsing this listing. This used to open a private conversation
        // thread instead, which is why the Q&A panel could never populate.
        // Private 1-to-1 chat still exists; it's reached via offers/claims.
        // Demo path (no token / mock id): show the existing toast.
        const isReal = accessToken && typeof item.id === "string" && item.id.length > 8;
        if (!isReal) {
          setToast("Question submitted to " + item.seller.name);
          return;
        }
        // Errors propagate to AskModal, which surfaces them inline and keeps
        // the composer open instead of showing a false success screen.
        await apiRequest(`/api/questions/item/${item.id}`, {
          method: "POST",
          token:  accessToken,
          body:   JSON.stringify({ body: msg }),
        });
        setQaTick((t) => t + 1);
      }}/>}
      <Toast message={toast} onClose={() => setToast(null)}/>
    </div>
  );
}

/* ============================================================
   REGULAR SELLER PROFILE (non-Dedicated)
   ============================================================ */
function RegularSellerProfile({ sellerId, sellerName = "", onBack, onSelect, onClaimNow, savedIds, onToggleSave, state = "between", currentUserId = null, onSwitchRole = null, accessToken = null, onBlocked = null }) {
  // BUG-069 — RegularSellerProfile uses `__isMobile` inline (line further
  // down) but the destructure was missing here, causing a ReferenceError
  // the moment a buyer tapped "View profile" on any seller. Sister
  // components in this file follow the same alias pattern (line 3437,
  // 4872, 5553). Added it here to match.
  const { isMobile: __isMobile } = useViewport();
  // Keyed by the seller's user id, never by display name: two neighbours can
  // share a name. GET /api/users/:id/public (the app's profile screen uses the
  // same route) gives the person, their rating and completed exchanges, and
  // only their own available listings. A 404 (no such member, a suspended one,
  // or a block either way) shows "not available".
  // The answer for the id it was asked about: a different id on screen means still loading.
  const [loaded, setLoaded] = useState(null); // { id, data } or { id, data: null } when not available
  useEffect(() => {
    if (!sellerId) return;
    let cancelled = false;
    apiRequest("/api/users/" + encodeURIComponent(sellerId) + "/public", { token: accessToken || undefined })
      .then((data) => { if (!cancelled) setLoaded({ id: sellerId, data }); })
      .catch(() => { if (!cancelled) setLoaded({ id: sellerId, data: null }); });
    return () => { cancelled = true; };
  }, [sellerId, accessToken]);
  const loadState = !sellerId ? "missing" : loaded?.id !== sellerId ? "loading" : loaded.data ? "ready" : "missing";
  const profile = loadState === "ready" ? loaded.data : null;

  const person = profile?.user || null;
  const items = useMemo(() => (Array.isArray(profile?.listings) ? profile.listings.map(adaptBuyerItem).filter(Boolean) : []), [profile]);
  const displayName = person?.name || sellerName || "Neighbour";
  const itemsCount = typeof profile?.listingCount === "number" ? profile.listingCount : items.length;
  const completedSales = person ? person.exchangesCompleted : null;
  const avgRating = person && typeof person.rating === "number" ? person.rating : null;
  const joinedYear = person?.memberSince ? new Date(person.memberSince).getFullYear() : null;
  const sellerHood = person?.neighbourhood || null;
  const firstName = (person?.firstName || displayName).split(" ")[0];
  // ⋮ Report and Block (lib/blocks.ts): signed in and not yourself, always
  // the id this profile was opened with. Blocked: back to the feed.
  const profileSellerId = sellerId || null;
  const canReport = !!accessToken && !!profileSellerId && profileSellerId !== currentUserId && loadState === "ready";
  const profilePublic = publicName(displayName);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockTarget, setBlockTarget] = useState(null);
  async function submitUserReport({ reason, details }) {
    await apiRequest("/api/submissions", {
      method: "POST", token: accessToken,
      body: JSON.stringify({
        type: "USER_REPORT",
        source: "profile-buyer",
        payload: { message: details ? reason + ": " + details : reason, reason, details: details || undefined, reportedUserId: profileSellerId, reportedUserName: displayName },
      }),
    });
  }

  return (
    <div style={{ paddingBottom: 40 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
      <button onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 999, border: "1.5px solid " + C.fawn, background: C.paper, cursor: "pointer", fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.mink, marginBottom: 24 }}>
        <ArrowLeft size={14}/> Back
      </button>
        {canReport && (
          <ThreadMenu
            label={"More options for " + profilePublic}
            items={[
              { id: "report", label: "Report " + profilePublic, icon: <Flag size={16}/>, onSelect: () => setReportOpen(true), danger: true },
              { id: "block", label: "Block " + profilePublic, icon: <Ban size={16}/>, onSelect: () => setBlockTarget({ userId: profileSellerId, name: profilePublic }), danger: true },
            ]}
          />
        )}
      </div>
      {reportOpen && (
        <ReportDialog
          kind="user"
          subject={profilePublic}
          onSubmit={submitUserReport}
          onClose={() => setReportOpen(false)}
          blockName={profilePublic}
          onReportedAndBlock={() => { setReportOpen(false); setBlockTarget({ userId: profileSellerId, name: profilePublic, preconfirmed: true }); }}
        />
      )}
      {blockTarget && (
        <BlockDialog
          userId={blockTarget.userId}
          name={blockTarget.name}
          token={accessToken}
          preconfirmed={!!blockTarget.preconfirmed}
          onBlocked={() => { setBlockTarget(null); (onBlocked || onBack)(); }}
          onClose={() => setBlockTarget(null)}
        />
      )}

      <div style={{ padding: "32px 34px", borderRadius: 24, background: "linear-gradient(135deg, " + C.greenMist + " 0%, " + C.sand + " 100%)", border: "1.5px solid " + C.fawn, marginBottom: 28 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, marginBottom: 24 }}>
          {/* 84px picture, then a 3px white band and a 1.5px outline of its
              own: 90px across as before; the margin keeps the layout. */}
          <UserAvatar avatar={person?.avatar || null} name={displayName} size={84} decorative initialsBg={avatarBg(displayName)} fontFamily={F.head} fontWeight={900} fontSize={32}
            ring={{ gap: 3, gapColor: C.paper, width: 1.5, color: C.fawn }}
            style={{ margin: 3 }}/>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontFamily: F.head, fontSize: 32, fontWeight: 900, color: C.ink, letterSpacing: "-0.025em", lineHeight: 1.1, marginBottom: 4 }}>{displayName}</h1>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              {avgRating != null && (
                <span style={{ fontFamily: F.head, fontSize: 13, fontWeight: 800, color: C.amberDeep, display: "flex", alignItems: "center", gap: 4 }}><Star size={13} fill={C.amber} strokeWidth={0}/> {avgRating.toFixed(1)}{person?.ratingCount ? " (" + person.ratingCount + ")" : ""}</span>
              )}
              <span style={{ fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.mink, display: "flex", alignItems: "center", gap: 4 }}><MapPin size={12}/> {sellerHood || "Nearby"}</span>
              {joinedYear != null && (
                <span style={{ fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.mink }}>Member since {joinedYear}</span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: __isMobile ? "1fr 1fr 1fr" : "repeat(3, 1fr)", gap: __isMobile ? 8 : 14, padding: __isMobile ? "14px 14px" : "18px 20px", borderRadius: 16, background: C.paper, border: "1px solid " + C.fawn }}>
          <div style={{ textAlign: "center" }}>
            <p style={{ fontFamily: F.head, fontSize: 28, fontWeight: 900, color: C.ink, letterSpacing: "-0.02em" }}>{itemsCount}</p>
            <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 700, color: C.mink, letterSpacing: "0.1em", textTransform: "uppercase", marginTop: 2 }}>Items listed</p>
          </div>
          <div style={{ textAlign: "center", borderLeft: "1px solid " + C.fawn, borderRight: "1px solid " + C.fawn }}>
            <p style={{ fontFamily: F.head, fontSize: 28, fontWeight: 900, color: C.ink, letterSpacing: "-0.02em" }}>{completedSales == null ? "—" : completedSales}</p>
            <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 700, color: C.mink, letterSpacing: "0.1em", textTransform: "uppercase", marginTop: 2 }}>Completed sales</p>
          </div>
          <div style={{ textAlign: "center" }}>
            <p style={{ fontFamily: F.head, fontSize: 28, fontWeight: 900, color: C.ink, letterSpacing: "-0.02em" }}>{avgRating == null ? "—" : avgRating.toFixed(1)}</p>
            <p style={{ fontFamily: F.head, fontSize: 11, fontWeight: 700, color: C.mink, letterSpacing: "0.1em", textTransform: "uppercase", marginTop: 2 }}>Average rating</p>
          </div>
        </div>
      </div>

      <SectionHeader eyebrow="Current listings" title={"From " + firstName} subtitle={loadState === "ready" ? itemsCount + " item" + (itemsCount !== 1 ? "s" : "") + " available" : ""}/>

      {loadState === "loading" ? (
        <SectionSkeleton count={4}/>
      ) : loadState === "missing" ? (
        <EmptyState illustration={<EmptySellerIllustration/>} title="This profile isn't available" message="It may have been taken down. There's plenty more nearby." accent={C.amber}/>
      ) : items.length === 0 ? (
        <EmptyState illustration={<EmptySellerIllustration/>} title={"No active listings from " + firstName} message="Their stand is empty right now. Check back soon — neighbours list new items every week." accent={C.amber}/>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
          {items.map((i, idx) => <ItemCard key={i.id} item={i} saved={savedIds.has(i.id)} onToggleSave={onToggleSave} onOpen={() => onSelect(toDetailItem(i))} onClaimNow={() => onClaimNow && onClaimNow(toDetailItem(i))} index={idx} liveMode={state === "live"} isOwn={isOwnListing(i, currentUserId)} onSwitchRole={onSwitchRole}/>)}
        </div>
      )}

      <div style={{ marginTop: 32, padding: "18px 22px", borderRadius: 16, background: C.greenMist, border: "1px solid " + C.green + "30", display: "flex", alignItems: "center", gap: 14 }}>
        <Shield size={20} style={{ color: C.green, flexShrink: 0 }}/>
        <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 600, color: C.ink, lineHeight: 1.5 }}>
          DropYard sellers are verified locals. Pickups are arranged in DropYard Messages. Ratings come from real buyers after completed pickups.
        </p>
      </div>
    </div>
  );
}

/* ============================================================
   SAVED PAGE
   ============================================================ */
function SavedPage({ savedIds, savedItems = null, onSelect, onClaimNow, onToggleSave, onBrowse, onBack, claimedIds = new Set(), purchasedIds = new Set(), offeredIds = new Set(), itemsSource = null, state = "between", currentUserId = null, onSwitchRole = null, answeredIds = new Set(), claimsByItem = new Map(), onOpenClaimThread = null }) {
  // Authed users render directly from the watchlist API result (full Item
  // objects, including SOLD ones + ones the user owns themselves). Preview
  // mode falls back to filtering the demo pool by savedIds — the original
  // behaviour preserved for /preview/buyer-dashboard.
  const items = Array.isArray(savedItems)
    ? savedItems
    : (Array.isArray(itemsSource) ? itemsSource : allItems).filter(i => savedIds.has(i.id));
  // "1 available · 6 saved": the header badge's rule (lib/savedCount.ts), so
  // the two agree; sold, taken down, removed and reserved items are listed
  // but not available. Demo items (no server item) count as available.
  // The phone app's Saved tab: "Your pickups" first (reserved for this buyer:
  // their claim was accepted; active for them, so not greyed, but not
  // claimable, so not in the chip's or the badge's count), then the
  // available items as ordinary cards, then "No longer available" (sold,
  // taken down, removed, reserved for someone else), greyed.
  const isAvailable = (i) => !i.raw || isSavedAvailable(i.raw);
  const isMyPickup = (i) => !isAvailable(i) && i.closedReason === "Reserved" && claimedIds.has(i.id);
  const pickups = items.filter(isMyPickup);
  const available = items.filter(isAvailable);
  const gone = items.filter(i => !isAvailable(i) && !isMyPickup(i));
  const availableCount = available.length;
  return (
    <>
      <PageBar onBack={onBack} title="Saved items" chipIcon={Heart} chip={savedSummary(availableCount, items.length)}/>
      {items.length === 0 ? (
        <EmptyState illustration={<EmptySavedIllustration/>} title="Nothing saved yet" message="Tap the heart on items you’re interested in — they’ll gather here so you can claim them when the Drop opens." cta="Browse Discover" onCtaClick={onBrowse} accent={C.amber}/>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
          {pickups.length > 0 && (
            <section aria-labelledby="dy-saved-pickups" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <h2 id="dy-saved-pickups" style={{ fontFamily: F.head, fontSize: 18, fontWeight: 800, color: C.ink }}>Your pickups</h2>
                <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.mink }}>Reserved for you</p>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
                {pickups.map((i) => (
                  <PickupSavedCard key={i.id} item={i} claim={claimsByItem.get(i.id) || null}
                    onOpenClaimThread={onOpenClaimThread}
                    onOpenItem={() => onSelect(toDetailItem(i))}/>
                ))}
              </div>
            </section>
          )}
          {available.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
              {available.map((i, idx) => <ItemCard key={i.id} item={i} saved={true} onToggleSave={onToggleSave} onOpen={() => onSelect(toDetailItem(i))} onClaimNow={() => onClaimNow && onClaimNow(toDetailItem(i))} index={idx} liveMode={state === "live"} claimedByMe={claimedIds.has(i.id)} purchasedByMe={purchasedIds.has(i.id)} offerPending={offeredIds.has(i.id)} myClaim={claimsByItem.get(i.id) || null} onOpenClaimThread={onOpenClaimThread} answerReady={answeredIds.has(i.id)} isOwn={isOwnListing(i, currentUserId)} onSwitchRole={onSwitchRole}/>)}
            </div>
          )}
          {gone.length > 0 && (
            <section aria-labelledby="dy-saved-gone" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <h2 id="dy-saved-gone" style={{ fontFamily: F.head, fontSize: 18, fontWeight: 800, color: C.ink }}>No longer available</h2>
                <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.mink }}>Remove them from Saved any time</p>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
                {gone.map((i) => (
                  <UnavailableSavedCard key={i.id} item={i}
                    reason={i.closedReason || (i.unavailable ? "Removed" : "Unavailable")}
                    mine={claimedIds.has(i.id) || purchasedIds.has(i.id)}
                    onOpen={i.closedReason === "Removed" || i.unavailable ? null : () => onSelect(toDetailItem(i))}
                    onRemove={() => onToggleSave && onToggleSave(i.id)}/>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}

// A saved item reserved for this buyer (their claim was accepted): the top
// of the Saved page, under "Your pickups", in colour with a green "Reserved
// for you" pill. The card opens the claim's conversation in Messages (a real
// ?conversation= link, handled in-app), or the item page if it has none.
function PickupSavedCard({ item, claim, onOpenClaimThread, onOpenItem }) {
  const photo = item.photos && item.photos.length > 0 ? item.photos[0] : (typeof item.img === "string" && /^https?:/.test(item.img) ? item.img : null);
  const conversationId = claim?.raw?.conversationId || null;
  const href = conversationId ? "/buyer?mode=buyer&tab=messages&conversation=" + encodeURIComponent(conversationId) : undefined;
  const open = (e) => {
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey || (typeof e.button === "number" && e.button !== 0))) return;
    if (e) e.preventDefault();
    if (conversationId && onOpenClaimThread) onOpenClaimThread(claim);
    else onOpenItem();
  };
  const label = conversationId ? "Open in Messages" : "View item";
  return (
    <article className="dy-pickup-card" aria-label={item.t + ": reserved for you"} style={{ borderRadius: 22, overflow: "hidden", border: "1px solid " + C.green + "55", background: C.paper, display: "flex", flexDirection: "column" }}>
      <div aria-hidden="true" onClick={open} style={{ position: "relative", aspectRatio: "4 / 3", background: C.sand, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
        {photo
          ? <img src={photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }}/>
          : <Package size={40} style={{ color: C.smoke }}/>}
      </div>
      <div style={{ padding: "14px 16px 16px", display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
        <span className="dy-pickup-pill" style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 5, fontFamily: F.head, fontSize: 11, fontWeight: 800, padding: "3px 10px", borderRadius: 999, background: C.greenMist, color: C.greenDeep, border: "1px solid " + C.green + "55" }}>
          <Check size={12} strokeWidth={2.6} aria-hidden="true"/> Reserved for you
        </span>
        <p style={{ fontFamily: F.head, fontSize: 15, fontWeight: 700, color: C.ink, lineHeight: 1.3 }}>{item.t}</p>
        <p style={{ fontFamily: F.body, fontSize: 12.5, fontWeight: 500, color: C.mink, lineHeight: 1.45 }}>Your claim was accepted. Pickup details are in Messages.</p>
        {(() => {
          const style = { marginTop: "auto", minHeight: 44, borderRadius: 12, border: "none", background: C.green, color: "#fff", fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, textDecoration: "none" };
          // A link to the conversation; with none, a button to the item page.
          return href
            ? <a href={href} onClick={open} className="dy-pickup-open" style={style}><MessageCircle size={15} aria-hidden="true"/> {label}</a>
            : <button type="button" onClick={open} className="dy-pickup-open" style={style}>{label}</button>;
        })()}
      </div>
    </article>
  );
}

// A saved listing nobody can claim any more (lib/savedCount.ts): sold, taken
// down by DropYard, removed by the seller, or reserved for another buyer.
// Greyed, with the reason, no Claim or Offer, and Remove from Saved. Opens
// the item page (which shows it closed), except a removed one, whose page is
// gone.
const UNAVAILABLE_NOTE = {
  Sold:         "Someone else bought this one.",
  "Taken down": "DropYard took this listing down.",
  Removed:      "The seller removed this listing. Any conversation with them is still in Messages.",
  Reserved:     "Another neighbour is picking this up. It may come back if they don't collect.",
  Unavailable:  "Nobody can claim this listing now.",
};
const UNAVAILABLE_NOTE_MINE = {
  Sold:     "You bought this one. It's in your History.",
  Reserved: "Your claim was accepted. Pickup details are in Claims.",
};
function UnavailableSavedCard({ item, reason = "Unavailable", mine = false, onOpen = null, onRemove }) {
  const photo = item.photos && item.photos.length > 0 ? item.photos[0] : (typeof item.img === "string" && /^https?:/.test(item.img) ? item.img : null);
  const pill = reason === "Reserved" && mine ? "Reserved for you" : reason;
  const note = (mine && UNAVAILABLE_NOTE_MINE[reason]) || UNAVAILABLE_NOTE[reason] || UNAVAILABLE_NOTE.Unavailable;
  const open = onOpen ? (e) => { e.preventDefault(); onOpen(); } : undefined;
  return (
    <article className="dy-unavailable-card" aria-label={item.t + ": no longer available, " + pill.toLowerCase()} style={{ borderRadius: 22, overflow: "hidden", border: "1px solid " + C.fawn, background: C.paper, display: "flex", flexDirection: "column" }}>
      <div aria-hidden="true" onClick={open} style={{ position: "relative", aspectRatio: "4 / 3", background: C.sand, display: "flex", alignItems: "center", justifyContent: "center", cursor: onOpen ? "pointer" : "default" }}>
        {photo
          ? <img src={photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", filter: "grayscale(1)", opacity: 0.45 }}/>
          : <Package size={40} style={{ color: C.smoke }}/>}
      </div>
      <div style={{ padding: "14px 16px 16px", display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
        <span className="dy-unavailable-pill" style={{ alignSelf: "flex-start", fontFamily: F.head, fontSize: 11, fontWeight: 800, padding: "3px 10px", borderRadius: 999, background: C.sand, color: C.mink, border: "1px solid " + C.fawn }}>{pill}</span>
        {onOpen
          ? <button type="button" onClick={open} className="dy-unavailable-title" style={{ all: "unset", cursor: "pointer", fontFamily: F.head, fontSize: 15, fontWeight: 700, color: C.mink, lineHeight: 1.3, textDecoration: "underline", textDecorationColor: C.fawn, textUnderlineOffset: 3 }}>{item.t}</button>
          : <p style={{ fontFamily: F.head, fontSize: 15, fontWeight: 700, color: C.mink, lineHeight: 1.3 }}>{item.t}</p>}
        <p style={{ fontFamily: F.body, fontSize: 12.5, fontWeight: 500, color: C.mink, lineHeight: 1.45 }}>{note}</p>
        <button type="button" onClick={onRemove} aria-label={"Remove " + item.t + " from Saved"}
          style={{ marginTop: "auto", minHeight: 44, borderRadius: 12, border: "1.5px solid " + C.fawn, background: C.paper, color: C.ink, fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
          <X size={14} aria-hidden="true"/> Remove from Saved
        </button>
      </div>
    </article>
  );
}

/* ============================================================
   CLAIMS PAGE
   ============================================================ */
// POST /api/claims/:id/review for the buyer: the stars and the optional
// message (trimmed; the server keeps up to 500 characters). Rejects with the
// server's reason, which the review form shows.
function postBuyerReview(claimId, accessToken, rating, text) {
  return apiRequest("/api/claims/" + encodeURIComponent(claimId) + "/review", {
    method: "POST",
    token:  accessToken,
    body:   JSON.stringify(text ? { rating, text } : { rating }),
  });
}

// "Confirm pickup?" — the buyer's side of the seller's "Confirm item pickup?"
// (same layout: header with icon and close, the item, the text, Not yet /
// Confirm pickup). Confirming completes the sale (POST /confirm-receipt).
function PickupConfirmDialog({ title, image, price, seller, isMobile, onCancel, onConfirm }) {
  return (
    <ModalPortal>
    <div
      onClick={onCancel}
      style={{
        position: "fixed", inset: 0,
        background: "rgba(31, 29, 25, 0.5)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: Z.modal, padding: isMobile ? 16 : 24,
        backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)",
      }}
    >
      <ModalA11y label="Confirm pickup" onClose={onCancel}/>
      <div onClick={e => e.stopPropagation()} className={"fade-in " + DIALOG_PANEL} style={{ width: 460, maxWidth: "100%", borderRadius: 24, background: C.paper, boxShadow: "0 24px 60px rgba(31, 29, 25, 0.25)" }}>
        <div style={{ padding: "18px 24px", borderBottom: "1px solid " + C.fawn, display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12, minWidth: 0 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: C.greenMist, border: "1px solid " + C.green + "30", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <CheckCircle size={18} style={{ color: C.greenDeep }} strokeWidth={2.3} aria-hidden="true"/>
            </div>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ fontFamily: F.head, fontSize: 17, fontWeight: 900, color: C.ink, letterSpacing: "-0.015em" }}>Confirm pickup?</h3>
              <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink, marginTop: 2 }}>{seller ? "From " + seller + (/\.$/.test(seller) ? "" : ".") : "Your accepted claim."}</p>
            </div>
          </div>
          <button onClick={onCancel} aria-label="Close" style={{ background: C.sand, border: "none", width: 36, height: 36, borderRadius: "50%", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <X size={15} style={{ color: C.mink }} aria-hidden="true"/>
          </button>
        </div>
        <div style={{ padding: "20px 24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 12, background: C.sand, border: "1px solid " + C.fawn }}>
            <div style={{ width: 44, height: 44, borderRadius: 11, background: "linear-gradient(135deg, " + C.sand + " 0%, " + C.fawn + "80 100%)", border: "1px solid " + C.fawn, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", flexShrink: 0 }}>
              <ItemImage src={image} emojiSize={22}/>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontFamily: F.head, fontSize: 14, fontWeight: 800, color: C.ink, marginBottom: 2, overflowWrap: "anywhere" }}>{title}</p>
              <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink }}>
                {["Pickup pending", typeof price === "number" ? priceText(price) : null].filter(Boolean).join(" \u00B7 ")}
              </p>
            </div>
          </div>
          <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.mink, lineHeight: 1.55, marginTop: 14 }}>
            Please confirm you&rsquo;ve collected the item. This completes the sale and moves it to your history.
          </p>
        </div>
        <div style={{ padding: "14px 24px", borderTop: "1px solid " + C.fawn, background: C.sand + "80", display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", ...dialogFoot(24) }}>
          <button onClick={onCancel} style={{ minHeight: 44, padding: "10px 20px", borderRadius: 999, border: "1.5px solid " + C.fawn, cursor: "pointer", fontFamily: F.head, fontSize: 13, fontWeight: 800, background: C.paper, color: C.ink }}>
            Not yet
          </button>
          <button onClick={onConfirm} style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 22px", borderRadius: 999, border: "none", cursor: "pointer", fontFamily: F.head, fontSize: 13, fontWeight: 800, letterSpacing: "-0.005em", background: C.green, color: "#fff", boxShadow: "0 2px 0 " + C.greenDeep }}>
            <Check size={14} strokeWidth={2.6} aria-hidden="true"/> Confirm pickup
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}

function ClaimsPage({ claims, setClaims, onBrowse, onBack, onGoToMessages, onOpenThread = null, highlightId = null, onClearHighlight = null, accessToken = null, completedTotal = null, onClaimsChanged = null }) {
  const { isMobile } = useViewport();
  // Clear the highlight after a brief flash so the row settles.
  useEffect(() => {
    if (!highlightId || !onClearHighlight) return;
    const t = setTimeout(() => onClearHighlight(), 2200);
    return () => clearTimeout(t);
  }, [highlightId, onClearHighlight]);
  const [toast, setToast] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  // Withdrawing a pending claim (the client's wording, matching the Messages
  // banner): "offer", or "claim" when it's at the full asking price.
  const withdrawWord = (c) => (typeof c.listedPrice === "number" && c.price >= c.listedPrice ? "claim" : "offer");
  const [ratingId, setRatingId] = useState(null);
  const [ratingStars, setRatingStars] = useState(0);
  const [ratingNote, setRatingNote] = useState("");

  const stageInfo = {
    "pickup-today":     { label: "Pickup today",      color: C.claret,    bg: C.claretMist, icon: Clock       },
    "pickup-overdue":   { label: "Pickup overdue",    color: C.amberDeep, bg: C.amberMist,  icon: AlertCircle },
    // Accepted, not today: the same words and icon as the Messages pill.
    "pickup-scheduled": { label: "Pickup pending",    color: C.greenDeep, bg: C.greenMist,  icon: Clock       },
    "offer-pending":    { label: "Offer pending",     color: C.amberDeep, bg: C.amberMist,  icon: RefreshCw   },
    "waitlisted":       { label: "Waitlisted",        color: C.amberDeep, bg: C.amberMist,  icon: Clock       },
    "completed":        { label: "Completed",         color: C.ash,       bg: C.sand,       icon: Check       },
  };

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(null), 4000); };

  // "Confirm pickup" (POST /confirm-receipt) completes the transaction, after
  // the "Confirm pickup?" dialog: the server moves the claim
  // to PICKED_UP and the item to SOLD, the same end state as the seller's
  // "Mark picked up". It used to only ping the seller and leave the claim
  // ACCEPTED, so the card kept its Cancel button after the buyer had the
  // item. The claim leaves this list and lands in History as Completed.
  //
  // Rating is decoupled from the transaction: it happens on the History tab.
  const [confirmingId, setConfirmingId] = useState(null);
  // The claim whose "Confirm pickup?" dialog is open.
  const [pickupTarget, setPickupTarget] = useState(null);
  // The claim just completed: its "Pickup Confirmed!" screen. { id, seller }
  const [pickupDone, setPickupDone] = useState(null);
  const confirmReceipt = async (claim) => {
    const isReal = accessToken && typeof claim.id === "string" && !claim.id.startsWith("bc");
    if (!isReal) {
      // Demo path — no API; complete it locally.
      setClaims(prev => prev.filter(c => c.id !== claim.id));
      flash("Pickup confirmed — " + claim.t + " is complete. You'll find it in History.");
      return;
    }
    if (confirmingId) return;
    setConfirmingId(claim.id);
    try {
      const res = await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/confirm-receipt", {
        method: "POST",
        token:  accessToken,
      });
      if (res?.claim?.status === "PICKED_UP") {
        setClaims(prev => prev.filter(c => c.id !== claim.id));
        // The "Pickup Confirmed!" screen says it, and offers the review.
        setPickupDone({ id: claim.id, seller: claim.seller });
      } else {
        setClaims(prev => prev.map(c => c.id === claim.id ? { ...c, status: "completed", buyerConfirmedReceipt: true } : c));
        flash("Pickup confirmed.");
      }
    } catch (err) {
      flash("Couldn't confirm pickup — " + (err?.message || "try again"));
    } finally {
      setConfirmingId(null);
      if (onClaimsChanged) onClaimsChanged();
    }
  };

  // Rate-seller flow — opens the rating modal for a PICKED_UP claim on the
  // History tab. submitRating posts only the review; no status change.
  const openRatingForClaim = (claim) => {
    setRatingId(claim.id);
    setRatingStars(0);
    setRatingNote("");
  };

  const submitRating = async () => {
    const claim = claims.find(c => c.id === ratingId);
    if (!claim) { setRatingId(null); return; }
    const isReal = accessToken && typeof claim.id === "string" && !claim.id.startsWith("bc");
    if (isReal && ratingStars > 0) {
      try {
        await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/review", {
          method: "POST",
          token:  accessToken,
          body:   JSON.stringify({
            rating: ratingStars,
            text:   ratingNote && ratingNote.trim() ? ratingNote.trim() : undefined,
          }),
        });
        flash("Thanks for rating " + claim.seller + "!");
      } catch (err) {
        flash("Couldn't save the review: " + (err?.message || "try again"));
      }
    }
    setRatingId(null);
    setRatingStars(0);
    setRatingNote("");
  };

  const skipRating = () => {
    setRatingId(null);
    setRatingStars(0);
    setRatingNote("");
  };

  const cancelClaim = async (claim) => {
    // Optimistic drop from the list — the row vanishes immediately. We rollback
    // by restoring the prior list if the server rejects.
    const snapshot = claims;
    setClaims(prev => prev.filter(c => c.id !== claim.id));
    setCancelTarget(null);
    flash(claim.status === "waitlisted"
      ? "You left the waitlist for " + claim.t + "."
      : claim.status === "offer-pending"
      ? "Your " + withdrawWord(claim) + " on " + claim.t + " was withdrawn."
      : "Claim on " + claim.t + " cancelled. Item released.");
    // Skip the backend call for demo claims (no real id on the server) and for
    // unauth'd preview mode. Real wiring fires PATCH /api/claims/:id/cancel.
    if (!accessToken) return;
    if (typeof claim.id === "string" && claim.id.startsWith("bc")) return;
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/cancel", {
        method: "PATCH",
        token:  accessToken,
      });
    } catch (err) {
      setClaims(snapshot); // rollback
      flash("Could not cancel claim: " + (err?.message || "try again"));
      // Refused (completed since this list loaded, say): refetch so the card
      // shows where the claim really is.
      if (onClaimsChanged) onClaimsChanged();
    }
  };

  const requestReschedule = (claim) => {
    onGoToMessages && onGoToMessages();
    flash("Opening chat with " + claim.seller + " to request a new pickup time.");
  };

  const releaseClaim = async (claim) => {
    // Buyer-side "release" on an overdue confirmed claim is functionally a
    // buyer cancellation — claim closes, item returns to LIVE. Reuses the
    // existing PATCH /api/claims/:id/cancel route. Optimistic remove +
    // rollback on error mirrors the cancelClaim flow above.
    const snapshot = claims;
    setClaims(prev => prev.filter(c => c.id !== claim.id));
    flash("Claim on " + claim.t + " released. The item is available again for others.");
    if (!accessToken) return;
    if (typeof claim.id === "string" && claim.id.startsWith("bc")) return; // demo claim
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/cancel", {
        method: "PATCH",
        token:  accessToken,
      });
    } catch (err) {
      setClaims(snapshot);
      flash("Could not release the claim: " + (err?.message || "try again"));
      if (onClaimsChanged) onClaimsChanged();
    }
  };

  // BUG-055 — buyer-side accept/counter/decline a PROPOSED claim. The accept
  // and decline paths are symmetric (either party can call them server-side).
  // counterClaim PATCHes /amount with a new value; status stays PROPOSED.
  const acceptCounter = async (claim) => {
    const isReal = accessToken && typeof claim.id === "string" && !claim.id.startsWith("bc");
    setClaims(prev => prev.map(c => c.id === claim.id ? { ...c, status: "pickup-scheduled", counterAmount: null } : c));
    flash("Accepted. Coordinating pickup with " + claim.seller + ".");
    if (!isReal) return;
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/accept", {
        method: "PATCH",
        token:  accessToken,
      });
    } catch (err) {
      flash("Couldn't accept: " + (err?.message || "try again"));
    }
  };

  const declineCounter = async (claim) => {
    const isReal = accessToken && typeof claim.id === "string" && !claim.id.startsWith("bc");
    setClaims(prev => prev.filter(c => c.id !== claim.id));
    flash("Offer on " + claim.t + " declined. Item released.");
    if (!isReal) return;
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/decline", {
        method: "PATCH",
        token:  accessToken,
      });
    } catch (err) {
      flash("Couldn't decline: " + (err?.message || "try again"));
    }
  };

  // Inline counter UI state — counterClaimId tracks which claim row is
  // showing the input, counterDraftAmt is the typed amount.
  const [counterClaimId, setCounterClaimId] = useState(null);
  const [counterDraftAmt, setCounterDraftAmt] = useState("");
  const submitCounterFromClaim = async (claim) => {
    const amt = Math.round(Number(counterDraftAmt));
    if (!Number.isFinite(amt) || amt <= 0) { flash("Enter a valid counter amount."); return; }
    const isReal = accessToken && typeof claim.id === "string" && !claim.id.startsWith("bc");
    setClaims(prev => prev.map(c => c.id === claim.id ? { ...c, price: amt } : c));
    setCounterClaimId(null); setCounterDraftAmt("");
    if (!isReal) { flash("Countered at $" + amt + "."); return; }
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/amount", {
        method: "PATCH",
        token:  accessToken,
        body:   JSON.stringify({ amount: amt }),
      });
      flash("Countered at $" + amt + ". Waiting for the seller.");
    } catch (err) {
      flash("Couldn't counter: " + (err?.message || "try again"));
    }
  };

  const todayCount     = claims.filter(c => c.status === "pickup-today" || c.status === "pickup-overdue").length;
  // Accepted claims not due today (those are under Pickup today), so each
  // accepted claim is counted once, under the label its card shows.
  const pickupPendingCount = claims.filter(c => c.status === "pickup-scheduled").length;
  const pendingCount   = claims.filter(c => c.status === "offer-pending").length;
  // Completed = the buyer's PICKED_UP claims (completedTotal, counted by the
  // root from /api/claims/mine — they live in History, not in this list) plus
  // any older receipt-confirmed claim still shown here as "completed".
  // Preview mode has no total and counts the list alone.
  const completedCount = (completedTotal || 0) + claims.filter(c => c.status === "completed").length;
  const activeCount = claims.filter(c => c.status !== "completed").length;

  const stats = [
    { label: "Pickup today",   value: todayCount,     icon: Clock,       color: C.claret,    bg: C.claretMist, urgent: todayCount > 0 },
    { label: "Pickup pending", value: pickupPendingCount, icon: Clock,   color: C.greenDeep, bg: C.greenMist,  urgent: false },
    { label: "Offer pending",  value: pendingCount,   icon: RefreshCw,   color: C.amberDeep, bg: C.amberMist,  urgent: false },
    { label: "Completed",      value: completedCount, icon: Star,        color: C.greenDeep, bg: C.greenMist,  urgent: false },
  ];

  return (
    <>
      <PageBar onBack={onBack} title="Pickups & offers" chip={activeCount + " active claim" + (activeCount !== 1 ? "s" : "")}/>

      {/* Success toast */}
      {toast && (
        <div role="status" className="fade-in" style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderRadius: 14, background: C.greenMist, border: "1px solid " + C.green + "30", marginBottom: 18 }}>
          <CheckCircle size={17} style={{ color: C.greenDeep, flexShrink: 0 }}/>
          <p style={{ fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.greenDeep, flex: 1 }}>{toast}</p>
          <button onClick={() => setToast(null)} style={{ background: "none", border: "none", cursor: "pointer", padding: 0, color: C.mink, display: "flex" }}><X size={14}/></button>
        </div>
      )}

      {/* Stats grid — four across, 2×2 on mobile. Same template as History's
          row so the two pages' stat strips line up instead of drifting. */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, minmax(0, 1fr))" : "repeat(4, 1fr)", gap: isMobile ? 10 : 14, marginBottom: isMobile ? 16 : 22 }}>
        {stats.map((s, i) => <StatTile key={i} stat={s} index={i}/>)}
      </div>

      {/* Empty state */}
      {claims.length === 0 ? (
        <EmptyState illustration={<EmptyClaimsIllustration/>} title="No active claims" message="When you claim an item, it’ll appear here with pickup details and status." cta="Browse Discover" onCtaClick={onBrowse} accent={C.green}/>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {claims.map((c, idx) => {
            const stage = stageInfo[c.status] || stageInfo["pickup-scheduled"];
            const urgent = c.status === "pickup-today" || c.status === "pickup-overdue";
            const isRating = ratingId === c.id;

            return (
              <article key={c.id} className="fade-in" style={{ padding: isMobile ? 16 : "20px 24px", borderRadius: 20, background: c.status === "pickup-overdue" ? C.amberMist : (urgent ? "#FFF5F5" : C.paper), border: "1px solid " + (highlightId === c.id ? C.green : c.status === "pickup-overdue" ? C.amber + "40" : urgent ? C.claret + "40" : C.fawn), boxShadow: highlightId === c.id ? "0 0 0 4px " + C.greenMist + ", 0 8px 24px rgba(48,132,36,0.18)" : "none", transition: "box-shadow 200ms, border-color 200ms", animationDelay: (idx * 50) + "ms" }}>
                {c.status === "pickup-overdue" && c.autoCancelsIn && (
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 9, padding: "10px 14px", borderRadius: 12, background: C.paper, border: "1px solid " + C.amber + "35", marginBottom: 14 }}>
                    <AlertCircle size={14} style={{ color: C.amberDeep, flexShrink: 0, marginTop: 1 }}/>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontFamily: F.head, fontSize: 12, fontWeight: 800, color: C.amberDeep, marginBottom: 2 }}>Pickup time passed — please confirm or reschedule</p>
                      <p style={{ fontFamily: F.body, fontSize: 11, fontWeight: 500, color: C.mink, lineHeight: 1.5 }}>This claim auto-cancels in <b style={{ color: C.ink }}>{c.autoCancelsIn}</b> and the item will be released to other neighbours.</p>
                    </div>
                  </div>
                )}
                {/* The card (client redesign, feedback point 3): photo · title,
                    price · seller · one pill that says where the claim stands ·
                    the actions. "Pickup today" is the pill now, not a strip. */}
                {(() => {
                  const sellerShort = shortName(c.seller);
                  const sellerFirst = memberFirstName(sellerShort, "Seller");
                  const fullPrice = typeof c.listedPrice === "number" && c.price >= c.listedPrice;
                  const AMBER = { bg: "#FFE4C4", color: "#8A4B00" };            // 5.6:1
                  const GREEN = { bg: C.greenMist, color: C.greenDeep };          // 6.2:1
                  const RED   = { bg: C.claretMist, color: "#B83324" };           // 5.2:1
                  const pill =
                      c.status === "offer-pending" && c.iMadeTheOffer ? { tone: AMBER, Icon: Clock, text: (fullPrice ? "Claim" : "Offer") + " pending \u00B7 Waiting for " + sellerFirst + " to respond" }
                    : c.status === "offer-pending" ? { tone: AMBER, Icon: RefreshCw, text: sellerFirst + " countered \u00B7 Your turn to respond" }
                    : c.status === "waitlisted" ? { tone: AMBER, Icon: Hourglass, text: "Waitlisted \u00B7 If the sale falls through, your offer is active again" }
                    : c.status === "pickup-today" ? { tone: RED, Icon: Clock, text: "Pickup today" + (c.time ? " \u00B7 " + c.time : "") }
                    : c.status === "pickup-scheduled" ? { tone: GREEN, Icon: Clock, text: "Pickup pending" }
                    : c.status === "completed" ? { tone: GREEN, Icon: CheckCircle, text: "Picked up \u00B7 You confirmed pickup" }
                    : c.status === "pickup-overdue" ? { tone: AMBER, Icon: AlertCircle, text: "Pickup overdue" }
                    : { tone: GREEN, Icon: CheckCircle, text: stage.label };
                  // The pickup line (point 4) on an accepted claim not due today:
                  // the saved time, or the buyer's own suggestion. Demo claims (no
                  // pickupSaved) keep their date.
                  const pickupLine = c.status === "pickup-scheduled"
                    ? (c.pickupSaved === false ? (c.suggestion ? "You suggested: " + c.suggestion : null) : (c.date || c.time ? [c.date, c.time].filter(Boolean).join(" \u00B7 ") : null))
                    : null;
                  // The way to the conversation, on every card (the old
                  // "Waiting for seller response" chip was never a link).
                  const openThread = () => { if (onOpenThread) onOpenThread(c.t); else if (onGoToMessages) onGoToMessages(); };
                  const base = { minHeight: 44, padding: "10px 18px", borderRadius: 999, fontFamily: F.head, fontSize: 14, fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, whiteSpace: "nowrap", flex: isMobile ? "1 1 0" : "0 0 auto" };
                  const danger  = { ...base, border: "1.5px solid " + C.claret + "55", background: C.paper, color: C.claret };
                  const primary = { ...base, border: "none", background: C.green, color: "#fff", boxShadow: "0 2px 0 " + C.greenDeep };
                  const outline = { ...base, border: "1.5px solid " + C.green + "66", background: C.paper, color: C.greenDeep };
                  const messageBtn = (
                    <button type="button" onClick={openThread} aria-label={"Message " + sellerShort} title={"Message " + sellerShort}
                      style={{ width: 44, height: 44, flex: "0 0 44px", borderRadius: 999, border: "1.5px solid " + C.fawn, background: C.paper, color: C.mink, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                      <MessageCircle size={18} aria-hidden="true"/>
                    </button>
                  );
                  let actions = null;
                  if (isRating) actions = null;
                  else if (c.status === "offer-pending" && c.iMadeTheOffer) {
                    // Withdraw offer / Withdraw claim: PATCH /cancel, the same
                    // action and words as the Messages banner. Asks first.
                    actions = <>{messageBtn}<button type="button" onClick={() => setCancelTarget(c)} title={"Withdraw your " + withdrawWord(c) + " so other neighbours can take the item"} style={danger}><X size={16} aria-hidden="true"/> Withdraw {withdrawWord(c)}</button></>;
                  } else if (c.status === "offer-pending") {
                    actions = counterClaimId === c.id ? (
                      <>
                        <span style={{ fontFamily: F.head, fontSize: 15, fontWeight: 800, color: C.ink }} aria-hidden="true">$</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          aria-label="Your counter, in dollars"
                          value={counterDraftAmt}
                          onChange={e => setCounterDraftAmt(wholeAmountText(e.target.value))}
                          onKeyDown={e => { if (e.key === "Enter" && !offerAmountProblem(counterDraftAmt)) submitCounterFromClaim(c); }}
                          aria-invalid={offerAmountProblem(counterDraftAmt) ? true : undefined}
                          aria-describedby={offerAmountProblem(counterDraftAmt) ? "claim-counter-hint-" + c.id : undefined}
                          placeholder={String(c.price || 1)}
                          autoFocus
                          style={{ width: 90, minHeight: 44, padding: "8px 12px", borderRadius: 12, border: "1.5px solid " + C.fawn, fontFamily: F.head, fontSize: 15, fontWeight: 700, color: C.ink, outline: "none", background: C.paper }}
                        />
                        <button type="button" onClick={() => submitCounterFromClaim(c)} disabled={!!offerAmountProblem(counterDraftAmt)} aria-describedby={offerAmountProblem(counterDraftAmt) ? "claim-counter-hint-" + c.id : undefined} style={{ ...primary, cursor: offerAmountProblem(counterDraftAmt) ? "not-allowed" : "pointer", opacity: offerAmountProblem(counterDraftAmt) ? 0.5 : 1 }}>Send</button>
                        <button type="button" onClick={() => { setCounterClaimId(null); setCounterDraftAmt(""); }} style={{ ...base, border: "1.5px solid " + C.fawn, background: C.paper, color: C.mink }}>Cancel</button>
                        <AmountHint id={"claim-counter-hint-" + c.id} problem={offerAmountProblem(counterDraftAmt)}/>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => acceptCounter(c)} style={{ ...primary, ...(isMobile ? { flex: "1 1 100%" } : {}) }}><CheckCircle size={16} aria-hidden="true"/> Accept ${c.price}</button>
                        {messageBtn}
                        <button type="button" onClick={() => { setCounterClaimId(c.id); setCounterDraftAmt(String(c.price || 1)); }} style={outline}><RefreshCw size={15} aria-hidden="true"/> Counter</button>
                        <button type="button" onClick={() => declineCounter(c)} style={danger}>Decline</button>
                      </>
                    );
                  } else if (c.status === "waitlisted") {
                    actions = <>{messageBtn}<button type="button" onClick={() => setCancelTarget(c)} title="Take your offer off the waitlist" style={danger}><X size={16} aria-hidden="true"/> Leave waitlist</button></>;
                  } else if (c.status === "pickup-today" || c.status === "pickup-scheduled") {
                    // Confirm pickup asks first (PickupConfirmDialog); Cancel only
                    // before the day, as before.
                    actions = (
                      <>
                        {messageBtn}
                        {c.status === "pickup-scheduled" && <button type="button" onClick={() => setCancelTarget(c)} style={danger}>Cancel</button>}
                        {c.buyerConfirmedReceipt ? (
                          <span style={{ ...base, cursor: "default", background: C.greenMist, color: C.greenDeep, fontWeight: 700 }}><CheckCircle size={15} aria-hidden="true"/> Pickup confirmed</span>
                        ) : (
                          <button type="button" onClick={() => setPickupTarget(c)} disabled={confirmingId === c.id} style={primary}><CheckCircle size={16} aria-hidden="true"/> Confirm pickup</button>
                        )}
                      </>
                    );
                  } else if (c.status === "completed") {
                    actions = messageBtn;
                  } else if (c.status === "pickup-overdue") {
                    actions = (
                      <>
                        {messageBtn}
                        <button type="button" onClick={() => requestReschedule(c)} style={{ ...base, border: "1.5px solid " + C.fawn, background: C.paper, color: C.mink }}><RefreshCw size={15} aria-hidden="true"/> Request reschedule</button>
                        <button type="button" onClick={() => releaseClaim(c)} style={danger}>Release</button>
                        {c.buyerConfirmedReceipt ? null : <button type="button" onClick={() => setPickupTarget(c)} disabled={confirmingId === c.id} style={primary}><CheckCircle size={16} aria-hidden="true"/> Confirm pickup</button>}
                      </>
                    );
                  }
                  return (
                    <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 14 : 20, flexWrap: isMobile ? "wrap" : "nowrap" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 12 : 18, flex: "1 1 auto", minWidth: 0 }}>
                        <div style={{ width: isMobile ? 72 : 88, height: isMobile ? 72 : 88, flexShrink: 0, borderRadius: 16, background: "linear-gradient(135deg, " + C.sand + ", " + C.fawn + ")", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                          <ItemImage src={c.img || c.e} emojiSize={44}/>
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <h3 style={{ fontFamily: F.head, fontSize: isMobile ? 17 : 19, fontWeight: 800, color: C.ink, letterSpacing: "-0.015em", overflowWrap: "anywhere", lineHeight: 1.25 }}>{c.t}</h3>
                          <p style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                            <span style={{ fontFamily: F.head, fontSize: isMobile ? 22 : 24, fontWeight: 900, color: priceColor(c.price, C.green), letterSpacing: "-0.02em" }}>{priceText(c.price)}</span>
                            <span aria-hidden="true" style={{ width: 4, height: 4, borderRadius: "50%", background: C.smoke }}/>
                            <span style={{ fontFamily: F.head, fontSize: 14, fontWeight: 600, color: C.mink, display: "inline-flex", alignItems: "center", gap: 6 }}>
                              <UserAvatar avatar={c.sellerAvatar} name={c.seller} size={22} decorative initialsBg={avatarBg(c.seller)} fontFamily={F.head} fontSize={9}/> {sellerShort}
                            </span>
                          </p>
                          {pickupLine && (
                            <p style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontFamily: F.body, fontSize: 13, fontWeight: 600, color: C.mink }}>
                              <Calendar size={13} aria-hidden="true"/> {pickupLine}
                            </p>
                          )}
                          <p style={{ marginTop: 8 }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, maxWidth: "100%", padding: "5px 12px", borderRadius: 999, background: pill.tone.bg, color: pill.tone.color, fontFamily: F.head, fontSize: 12.5, fontWeight: 800, lineHeight: 1.35 }}>
                              <pill.Icon size={14} aria-hidden="true" style={{ flexShrink: 0 }}/> <span>{pill.text}</span>
                            </span>
                          </p>
                        </div>
                      </div>
                      {actions && (
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: isMobile ? "stretch" : "flex-end", width: isMobile ? "100%" : undefined, flexShrink: 0 }}>
                          {actions}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Inline rating form */}
                {isRating && (
                  <div style={{ marginTop: 14, padding: "16px 18px", borderRadius: 14, background: C.greenMist, border: "1px solid " + C.green + "30" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
                      <CheckCircle size={18} style={{ color: C.greenDeep, flexShrink: 0, marginTop: 1 }}/>
                      <div style={{ flex: 1 }}>
                        <p style={{ fontFamily: F.head, fontSize: 14, fontWeight: 800, color: C.greenDeep, marginBottom: 2 }}>Marking as picked up</p>
                        <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink }}>How was your experience with <b style={{ color: C.ink }}>{c.seller}</b>?</p>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 4, marginBottom: 10, marginLeft: 28 }}>
                      {[1,2,3,4,5].map(n => (
                        <button key={n} onClick={() => setRatingStars(n)} style={{ border: "none", background: "none", cursor: "pointer", padding: 2 }}>
                          <Star size={26} style={{ color: n <= ratingStars ? C.amber : C.smoke }} fill={n <= ratingStars ? C.amber : "none"} strokeWidth={n <= ratingStars ? 0 : 1.5}/>
                        </button>
                      ))}
                    </div>
                    {ratingStars > 0 && (
                      <textarea value={ratingNote} onChange={e => setRatingNote(e.target.value)} placeholder="Leave a note for other neighbours (optional)…" rows={2} style={{ width: "100%", padding: 10, borderRadius: 10, border: "1.5px solid " + C.fawn, fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.ink, outline: "none", resize: "vertical", background: C.paper, marginBottom: 10, marginLeft: 0 }}/>
                    )}
                    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                      <button onClick={() => { setRatingId(null); setRatingStars(0); }} style={{ padding: "8px 14px", borderRadius: 10, border: "1.5px solid " + C.fawn, background: C.paper, color: C.mink, fontFamily: F.head, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Cancel</button>
                      {ratingStars === 0 ? (
                        <button onClick={skipRating} style={{ padding: "8px 14px", borderRadius: 10, border: "1.5px solid " + C.fawn, background: C.paper, color: C.mink, fontFamily: F.head, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Skip rating</button>
                      ) : (
                        <button onClick={submitRating} className="cta-primary" style={{ padding: "8px 14px", borderRadius: 10, border: "none", background: C.green, color: "#fff", fontFamily: F.head, fontSize: 12, fontWeight: 800, cursor: "pointer", boxShadow: "0 2px 0 " + C.greenDeep }}>Submit & complete</button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Confirm pickup: asks first, like the seller's "Confirm item pickup?". */}
      {pickupTarget && (
        <PickupConfirmDialog
          title={pickupTarget.t} image={pickupTarget.img || pickupTarget.e} price={pickupTarget.price} seller={pickupTarget.seller}
          isMobile={isMobile}
          onCancel={() => setPickupTarget(null)}
          onConfirm={() => { const c = pickupTarget; setPickupTarget(null); confirmReceipt(c); }}
        />
      )}

      {pickupDone && (
        <PickupConfirmedDialog
          sellerName={pickupDone.seller}
          isMobile={isMobile}
          onSubmitReview={(rating, text) => postBuyerReview(pickupDone.id, accessToken, rating, text)}
          onReviewed={() => { const s = pickupDone.seller; setPickupDone(null); flash("Thanks for rating " + s + "!"); }}
          onClose={() => setPickupDone(null)}
        />
      )}

      {/* Cancel confirmation modal */}
      {cancelTarget && (
        <ModalPortal>
        <div onClick={() => setCancelTarget(null)} style={{ position: "fixed", inset: 0, background: "rgba(31, 29, 25, 0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: Z.modal, padding: 24, backdropFilter: "blur(4px)" }}>
          <ModalA11y label="Cancel this claim" onClose={() => setCancelTarget(null)}/>
          <div onClick={e => e.stopPropagation()} className={"fade-in " + DIALOG_PANEL} style={{ background: C.paper, borderRadius: 24, width: "100%", maxWidth: 420, padding: 28, boxShadow: "0 24px 64px rgba(31, 29, 25, 0.2)" }}>
            <div style={{ width: 52, height: 52, borderRadius: 16, background: C.claretMist, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
              <X size={26} style={{ color: C.claret }}/>
            </div>
            {/* Same modal serves both exits — waiving an offer the seller
                hasn't answered yet, and cancelling a pickup that's already
                scheduled. Only the copy differs; the 2-hour courtesy note has
                nothing to say when no pickup has been agreed. */}
            <h3 style={{ fontFamily: F.head, fontSize: 20, fontWeight: 900, color: C.ink, marginBottom: 8 }}>
              {cancelTarget.status === "waitlisted" ? "Leave the waitlist?" : cancelTarget.status === "offer-pending" ? "Withdraw your " + withdrawWord(cancelTarget) + "?" : "Cancel this claim?"}
            </h3>
            <p style={{ fontFamily: F.body, fontSize: 14, fontWeight: 500, color: C.mink, lineHeight: 1.55, marginBottom: 18 }}>
              {cancelTarget.status === "waitlisted"
                ? <>Your offer on <b style={{ color: C.ink }}>{cancelTarget.t}</b> comes off the waitlist. The seller will be notified.</>
                : cancelTarget.status === "offer-pending"
                ? <>Your {withdrawWord(cancelTarget)} on <b style={{ color: C.ink }}>{cancelTarget.t}</b> is withdrawn. The seller will be notified.</>
                : <>Your claim on <b style={{ color: C.ink }}>{cancelTarget.t}</b> will be released so another neighbour can claim it. The seller will be notified.</>}
            </p>
            <div style={{ padding: 12, borderRadius: 12, background: C.amberMist, border: "1px solid " + C.amber + "30", marginBottom: 18, display: "flex", alignItems: "center", gap: 9 }}>
              <Info size={14} style={{ color: C.amberDeep, flexShrink: 0 }}/>
              <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.amberDeep, lineHeight: 1.5 }}>
                {cancelTarget.status === "waitlisted"
                  ? "If the current sale falls through, the seller won't be able to choose you."
                  : cancelTarget.status === "offer-pending"
                  ? "The item goes back on the listing. You can claim it again later if nobody else does."
                  : "Please let the seller know as early as you can."}
              </p>
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", ...dialogFoot(28) }}>
              <button onClick={() => setCancelTarget(null)} style={{ padding: "11px 18px", borderRadius: 12, border: "1.5px solid " + C.fawn, background: C.paper, color: C.mink, fontFamily: F.head, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>{cancelTarget.status === "offer-pending" ? "Keep " + withdrawWord(cancelTarget) : "Keep claim"}</button>
              <button onClick={() => cancelClaim(cancelTarget)} style={{ padding: "11px 18px", borderRadius: 12, border: "none", background: C.claret, color: "#fff", fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: "pointer" }}>
                {cancelTarget.status === "waitlisted" ? "Leave waitlist" : cancelTarget.status === "offer-pending" ? "Withdraw " + withdrawWord(cancelTarget) : "Cancel claim"}
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </>
  );
}


/* ============================================================
   MESSAGES PAGE
   ============================================================ */
// Demo conversations kept around so /preview/buyer-dashboard still tells the
// design story without auth. The wired version below uses these only when no
// accessToken is supplied.
const DEMO_BUYER_CONVERSATIONS = [
    {
      id: "c1", type: "claim", status: "pickup-today", unread: true, group: "active",
      item: { title: "Kids Bicycle 16\"", price: 30, img: "\uD83D\uDEB2", layer: "drop" },
      seller: { name: "Tom R.", hood: "Barrhaven", usesAI: true },
      lastMsg: "Reminder: Your pickup is in 2 hours!",
      lastTime: "35 min ago",
      messages: [
        { from: "you", text: "Claiming at $30.", time: "Thu, 3:00 PM", type: "claim" },
        { from: "ai", text: "Claimed! The bicycle is yours at $30. When works for pickup?", time: "Thu, 3:00 PM", type: "text" },
        { from: "you", text: "Saturday morning, 10am?", time: "Thu, 3:05 PM", type: "text" },
        { from: "ai", text: "Saturday 10am works. Pickup at 8 Larkin Cres.", time: "Thu, 3:05 PM", type: "text" },
        { from: "system", text: "Claim accepted. Arrange the pickup here.", time: "Thu, 3:06 PM", type: "notice" },
        { from: "ai", text: "Reminder: Your pickup is in 2 hours!", time: "Today, 8:00 AM", type: "reminder" },
      ],
    },
    {
      id: "c2", type: "offer", status: "counter", unread: true, group: "active",
      item: { title: "Cuisinart Coffee Maker", price: 25, img: "\u2615", layer: "drop" },
      seller: { name: "Sarah L.", hood: "Barrhaven", usesAI: true },
      lastMsg: "The seller's minimum is $20. Would that work?",
      lastTime: "18 min ago",
      messages: [
        { from: "you", text: "Would you take $15 for the coffee maker?", time: "Today, 11:30 AM", type: "offer", amount: 15 },
        { from: "ai", text: "The lowest the seller can go is $20. Would that work?", time: "Today, 11:30 AM", type: "counter", amount: 20 },
      ],
    },
    {
      id: "c3", type: "offer", status: "accepted", unread: false, group: "active",
      item: { title: "Full Bedroom Set", price: 550, img: "\uD83D\uDECF\uFE0F", layer: "drop" },
      seller: { name: "Priya M.", hood: "Barrhaven South", usesAI: true },
      lastMsg: "Offer accepted! $550. Choose a pickup time.",
      lastTime: "1d ago",
      messages: [
        { from: "you", text: "Would you accept $550?", time: "Yesterday, 10:00 AM", type: "offer", amount: 550 },
        { from: "ai", text: "Accepted! $550 for the Bedroom Set. When would you like to pick up?", time: "Yesterday, 10:01 AM", type: "text" },
      ],
    },
    {
      id: "c4", type: "claim", status: "pickup-confirmed", unread: false, group: "this-week",
      item: { title: "Solid Oak Dining Table", price: 350, img: "\uD83E\uDEB5", layer: "drop" },
      seller: { name: "Jane D.", hood: "Bridlewood", usesAI: true },
      lastMsg: "Pickup confirmed for Saturday 2pm.",
      lastTime: "2h ago",
      messages: [
        { from: "you", text: "Claiming at $350.", time: "Yesterday, 4:12 PM", type: "claim" },
        { from: "ai", text: "Claim accepted! Pickup Saturday 2pm.", time: "Yesterday, 4:12 PM", type: "text" },
        { from: "system", text: "Claim accepted. Arrange the pickup here.", time: "Yesterday, 4:16 PM", type: "notice" },
      ],
    },
    {
      id: "c5", type: "question", status: "answered", unread: true, group: "this-week",
      item: { title: "Standing Desk", price: 140, img: "\uD83D\uDDA5\uFE0F", layer: "shelf" },
      seller: { name: "David N.", hood: "Barrhaven", usesAI: false },
      lastMsg: "The desk goes from 72cm to 120cm.",
      lastTime: "1h ago",
      messages: [
        { from: "you", text: "What's the height range?", time: "Today, 10:45 AM", type: "question" },
        { from: "system", text: "This seller responds personally.", time: "Today, 10:45 AM", type: "notice" },
        { from: "seller", text: "72cm sitting to 120cm standing. Motor is quiet.", time: "Today, 11:50 AM", type: "text" },
      ],
    },
];

// Emoji offered in the composer tray. Deliberately a short, pickup-shaped
// set rather than a full picker: these threads are about agreeing a price and
// a time, so the useful ones are acknowledgements, money, and logistics.
function MessagesPage({ user = null, accessToken = null, claims = [], onAcceptCounter = null, onDeclineCounter = null, openThread = null, onConsumeOpenThread = null, onBack = null, onOpenDiscover = null, convList: convListProp = null, onConvListChange = null }) {
  const { isMobile } = useViewport();
  const usingBackend = !!accessToken;
  const myId = user?.id || null;

  const [activeId, setActiveId]         = useState(usingBackend ? null : "c1");
  // Mobile drill-down — null = list view, otherwise an id = thread view.
  const [mobileViewingId, setMobileViewingId] = useState(null);

  // Per-thread drafts — preserves the typed text when switching between
  // conversations and coming back, mirroring v2 / FB Messenger behavior.
  const [drafts, setDrafts]             = useState({});
  const draft = activeId ? (drafts[activeId] || "") : "";
  // Accepts an updater as well as a value, the way a real useState setter
  // does. It didn't, and `setDraft(d => d + emoji)` stored the function
  // itself as the draft — the next render then called draft.trim() on a
  // function and the thread crashed. Anything shaped like a state setter has
  // to honour the functional form or every caller has to remember it can't.
  const setDraft = (value) => setDrafts(d => ({
    ...d,
    [activeId]: typeof value === "function" ? value(d[activeId] || "") : value,
  }));
  const [sending, setSending]           = useState(false);
  const [errorMsg, setErrorMsg]         = useState(null);
  const [successMsg, setSuccessMsg]     = useState(null);
  // Inline "Make an offer" composer inside the chat. Lets the buyer send an
  // OFFER message without leaving the conversation. Opens with a numeric
  // input + Send/Cancel; submits via POST /messages with messageType OFFER.
  const [offerComposerOpen, setOfferComposerOpen] = useState(false);
  // Attachment. Picking a file STAGES it — it is uploaded and sent only when
  // the buyer presses send. Choosing a file used to post it immediately, so
  // the OS "Open" button doubled as the send button: no preview, no chance to
  // add a caption, no way back from the wrong file. `attachBusy` covers the
  // upload leg of the send.
  const fileInputRef = useRef(null);
  const [attachBusy, setAttachBusy] = useState(false);
  // { file, previewUrl, name, size } — previewUrl is an object URL, revoked
  // whenever the staged file is replaced, cleared, or sent.
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const clearPendingAttachment = useCallback(() => {
    setPendingAttachment((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  }, []);
  // Switching threads drops the staged file — it belongs to the conversation
  // it was picked in, and silently carrying it into another one would attach
  // it to the wrong person.
  useEffect(() => { clearPendingAttachment(); }, [activeId, clearPendingAttachment]);
  // Emoji tray above the composer. Closes on pick, on Escape, and whenever
  // the thread changes — leaving it hanging open over a different
  // conversation is worse than making the buyer tap twice.
  const [emojiOpen, setEmojiOpen] = useState(false);
  useEffect(() => { setEmojiOpen(false); }, [activeId]);
  useEffect(() => {
    if (!emojiOpen) return;
    const onKey = (e) => { if (e.key === "Escape") setEmojiOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [emojiOpen]);
  const [offerComposerAmt, setOfferComposerAmt]   = useState("");

  // BUG-055 — active claims for buyer's conversations (PROPOSED + ACCEPTED,
  // and WAITLISTED: the banner then offers Leave waitlist).
  // Powers the in-chat action banner so the buyer can Accept/Counter/Decline
  // a seller's counter, or Confirm pickup once accepted.
  const [activeClaimByConv, setActiveClaimByConv]   = useState({});
  // The CURRENT claim per conversation whatever its status — including the
  // terminal ones activeClaimByConv deliberately drops. The thread badge has
  // to follow this: a cancelled claim left the badge reading "Pending", which
  // says the buyer is still waiting on the seller when the claim is gone.
  const [latestClaimByConv, setLatestClaimByConv]   = useState({});
  // Refetched whenever any claim changes: this user's action anywhere (the
  // Claims tab, an item page, this banner), the seller's, a returning tab, or
  // the poll while an offer is open and the socket is down (lib/claimSync).
  const claimsVersion = useClaimsVersion({ active: Object.keys(activeClaimByConv).length > 0 });
  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    apiRequest("/api/claims/mine", { token: accessToken, dedupe: true })
      .then(data => {
        if (cancelled) return;
        const list = Array.isArray(data?.claims) ? data.claims : [];
        const idx = {};
        const latest = {};
        for (const c of list) {
          if (!c.conversationId) continue;
          // /api/claims/mine comes back newest-first, so the first claim seen
          // for a conversation is the one that counts.
          if (!latest[c.conversationId]) latest[c.conversationId] = c;
          if (c.status === "PROPOSED" || c.status === "ACCEPTED" || c.status === "WAITLISTED") {
            idx[c.conversationId] = c;
          }
        }
        setActiveClaimByConv(idx);
        setLatestClaimByConv(latest);
      })
      .catch(() => { if (!cancelled) { setActiveClaimByConv({}); setLatestClaimByConv({}); } });
    return () => { cancelled = true; };
  }, [accessToken, claimsVersion]);

  const [chatBusyClaimId, setChatBusyClaimId] = useState(null);
  // BUG-055.1 — surface every error so silent failures don't look like
  // "nothing happened".
  function chatFlashErr(action, err) {
    setErrorMsg("Couldn't " + action + ": " + (err?.message || "try again"));
    setTimeout(() => setErrorMsg(null), 4500);
  }
  function chatFlashOk(msg) {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4500);
  }
  async function chatAcceptClaim(claim) {
    setChatBusyClaimId(claim.id);
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/accept", {
        method: "PATCH", token: accessToken,
      });
      chatFlashOk("Accepted at $" + claim.amount + ". Coordinate pickup.");
    } catch (err) { chatFlashErr("accept", err); }
    finally { setChatBusyClaimId(null); }
  }
  async function chatDeclineClaim(claim) {
    setChatBusyClaimId(claim.id);
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/decline", {
        method: "PATCH", token: accessToken,
      });
      chatFlashOk("Offer declined. Item is back on the listing.");
    } catch (err) { chatFlashErr("decline", err); }
    finally { setChatBusyClaimId(null); }
  }
  // The banner validates the amount (whole dollars, not the current offer)
  // and closes its form when this resolves true.
  async function chatCounterClaim(claim, amt) {
    setChatBusyClaimId(claim.id);
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/amount", {
        method: "PATCH", token: accessToken,
        body: JSON.stringify({ amount: amt }),
      });
      chatFlashOk("Countered at $" + amt + ". Waiting for the seller.");
      return true;
    } catch (err) { chatFlashErr("counter", err); return false; }
    finally { setChatBusyClaimId(null); }
  }
  // Take back your own offer while waiting on the seller. The cancel route
  // posts "Buyer withdrew their offer." into the thread (older backends:
  // "Buyer cancelled the claim…") and tells the seller. Nothing here reads
  // that text, so either backend works.
  async function chatWithdrawClaim(claim) {
    setChatBusyClaimId(claim.id);
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/cancel", {
        method: "PATCH", token: accessToken,
        body: JSON.stringify({ reason: "buyer-cancelled" }),
      });
      chatFlashOk(claim.status === "WAITLISTED" ? "You left the waitlist." : "Offer withdrawn.");
    } catch (err) { chatFlashErr("withdraw the offer", err); }
    finally { setChatBusyClaimId(null); }
  }
  // The banner's "Confirm pickup" opens the "Confirm pickup?" dialog first,
  // and a completed one the "Pickup Confirmed!" screen ({ id, seller }).
  const [chatPickupClaim, setChatPickupClaim] = useState(null);
  const [chatPickupDone, setChatPickupDone] = useState(null);
  async function chatConfirmReceipt(claim, sellerName) {
    setChatBusyClaimId(claim.id);
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claim.id) + "/confirm-receipt", {
        method: "POST", token: accessToken,
      });
      setChatPickupDone({ id: claim.id, seller: sellerName || "the seller" });
    } catch (err) { chatFlashErr("confirm pickup", err); }
    finally { setChatBusyClaimId(null); }
  }

  // convList is owned by the dashboard root (so the nav badge stays accurate
  // even when this page is unmounted). When provided, we use it directly; when
  // null (e.g. tests, isolated rendering) we fall back to local state.
  const [localConvList, setLocalConvList] = useState(usingBackend ? [] : DEMO_BUYER_CONVERSATIONS);
  const convList = convListProp != null ? convListProp : localConvList;
  const setConvList = (updater) => {
    if (typeof onConvListChange === "function") {
      onConvListChange(updater);
    } else {
      setLocalConvList(updater);
    }
  };
  const [loading, setLoading]           = useState(usingBackend && convListProp == null);

  // ─── Archived threads ────────────────────────────────────────────────────
  // Archiving had no destination: the button set `archivedByBuyer` and the
  // inbox filtered those threads out, but nothing listed them, so a thread
  // the buyer put away was simply gone — not in Messages, not in History.
  // GET /api/conversations?archived=true is the other half of that flag, and
  // this list is what the inbox's Archived tab renders from. Separate from
  // `convList` on purpose: the nav badge and the unread count describe the
  // live inbox, and archived threads are deliberately not part of either.
  const [archivedList, setArchivedList]       = useState([]);
  const [archivedLoading, setArchivedLoading] = useState(false);
  // The shared inbox (NotificationsProvider) needs to know which thread is
  // actually on screen: a message arriving there has been seen, so it isn't
  // counted as unread. On a phone the list and the thread take turns.
  const inbox = useNotifications();
  const setOpenConversation = inbox?.setOpenConversation;
  const visibleThreadId = activeId && (!isMobile || mobileViewingId) ? activeId : null;
  useEffect(() => {
    if (!setOpenConversation) return;
    setOpenConversation(visibleThreadId);
    return () => setOpenConversation(null);
  }, [setOpenConversation, visibleThreadId]);
  // A new message un-archives a thread (server side), so it reappears in the
  // inbox; take it out of the Archived tab at the same moment.
  useEffect(() => {
    setArchivedList(prev => {
      const next = prev.filter(c => !convList.some(x => x.id === c.id));
      return next.length === prev.length ? prev : next;
    });
  }, [convList]);
  useEffect(() => {
    if (!usingBackend) { setArchivedList([]); return; }
    let cancelled = false;
    setArchivedLoading(true);
    apiRequest("/api/conversations?archived=true", { token: accessToken })
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.conversations) ? data.conversations : [];
        setArchivedList(list.map((api) => adaptBuyerConversation(api, myId)).filter(Boolean));
      })
      .catch(() => { if (!cancelled) setArchivedList([]); })
      .finally(() => { if (!cancelled) setArchivedLoading(false); });
    return () => { cancelled = true; };
  }, [usingBackend, accessToken, myId]);

  const [activeMsgs, setActiveMsgs]     = useState(null);
  const [activeLoading, setActiveLoading] = useState(false);

  // Refetch the open thread when the socket comes back. Messages that landed
  // while it was down were pushed to a listener nobody was holding, and the
  // thread fetch only re-runs when you switch threads — so they stayed
  // missing until a reload. Bumped on the false→true edge only, so an already
  // healthy connection never refetches.
  const { connected: msgSocketConnected } = useSocket();
  const [threadTick, setThreadTick] = useState(0);
  const msgWasConnectedRef = useRef(msgSocketConnected);
  useEffect(() => {
    const was = msgWasConnectedRef.current;
    msgWasConnectedRef.current = msgSocketConnected;
    if (msgSocketConnected && !was) setThreadTick((t) => t + 1);
  }, [msgSocketConnected]);

  // The parent's open-this-thread request is handled where the inbox tabs
  // are (see "Open a named thread" below). It's dropped once that thread is
  // open, when the user opens another thread themselves, or (by the parent)
  // when they leave Messages, so coming back later starts on the inbox.
  const consumeOpenRef = useRef(onConsumeOpenThread);
  useEffect(() => { consumeOpenRef.current = onConsumeOpenThread; });

  // Adapter moved to module scope as `adaptBuyerConversation(api, myId)` so
  // the dashboard root can apply it before MessagesPage mounts. The local
  // alias below makes the call sites read naturally without rebinding myId.
  const adaptConversation = (api) => adaptBuyerConversation(api, myId);
  function adaptMessage(api) {
    if (!api) return null;
    const fromMe = api.senderId === myId;
    // Map backend MessageType (uppercase enum) to the lowercase keys the
    // render switch in renderMessage() uses. Unknown / missing → "text".
    const TYPE_MAP = {
      TEXT: "text", IMAGE: "image", OFFER: "offer", COUNTER: "counter", CLAIM: "claim",
      WHATSAPP: "whatsapp", NOTICE: "notice", REMINDER: "reminder",
    };
    const renderType = TYPE_MAP[api.messageType] || "text";
    return {
      id:   api.id,
      from: fromMe ? "you" : "seller",
      text: api.body,
      // Toronto time, like the day separators above it.
      time: messageTime(api.createdAt),
      // Raw timestamp alongside the display string — read receipts compare it
      // against the counterparty's cursor, which a formatted time can't do.
      sentAt: api.createdAt || null,
      type: renderType,
      // amount surfaces in the OFFER/COUNTER/CLAIM bubble header as "· $30"
      // — render side reads m.amount directly.
      amount: typeof api.amount === "number" ? api.amount : undefined,
      // Fall back to an image bubble whenever a row carries an attachment,
      // even if its messageType says TEXT — a picture with no <img> renders
      // as an empty bubble, which is the worse failure.
      attachmentUrl: typeof api.attachmentUrl === "string" ? api.attachmentUrl : undefined,
    };
  }

  // Initial inbox fetch — moved to the dashboard root so the nav badges
  // stay accurate even when this page isn't mounted. We only run a fallback
  // fetch here for the legacy "no parent owns convList" case (e.g. when
  // rendered in isolation in /preview/buyer-dashboard with no token, where
  // the demo seed already provides content).
  useEffect(() => {
    if (!usingBackend) return;
    // Parent owns the list. Nothing is auto-selected: opening the newest
    // thread on arrival marked it read before the buyer had looked at it,
    // so it never showed under Unread. The thread pane asks them to pick.
    if (convListProp != null) return;
    // Fallback local fetch (not the production path under DropYardBuyerDashboard).
    let cancelled = false;
    setLoading(true);
    apiRequest("/api/conversations", { token: accessToken })
      .then(data => {
        if (cancelled) return;
        const list = Array.isArray(data?.conversations) ? data.conversations.map(adaptConversation).filter(Boolean) : [];
        setConvList(list);
      })
      .catch(err => {
        if (cancelled) return;
        setErrorMsg("Couldn't load messages: " + (err?.message || "try again"));
        setTimeout(() => setErrorMsg(null), 4500);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usingBackend, accessToken, convListProp]);

  // Load messages on active-thread change
  useEffect(() => {
    if (!usingBackend) return;
    if (!activeId) { setActiveMsgs([]); return; }
    let cancelled = false;
    setActiveLoading(true);
    apiRequest("/api/conversations/" + encodeURIComponent(activeId) + "/messages", { token: accessToken })
      .then(data => {
        if (cancelled) return;
        const msgs = Array.isArray(data?.messages) ? data.messages.map(adaptMessage).filter(Boolean) : [];
        setActiveMsgs(msgs);
        setConvList(prev => prev.map(c => c.id === activeId ? { ...c, unread: false, unreadCount: 0 } : c));
      })
      .catch(err => {
        if (cancelled) return;
        setErrorMsg("Couldn't load thread: " + (err?.message || "try again"));
        setTimeout(() => setErrorMsg(null), 4500);
      })
      .finally(() => { if (!cancelled) setActiveLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, usingBackend, accessToken, threadTick]);

  // Live push: append to the OPEN thread + mark read on the server. Inbox
  // preview + unread badge updates now live at the dashboard root so they
  // stay accurate even when this page isn't mounted; we don't duplicate
  // that work here. When parent owns convList, we ALSO need to clear the
  // active thread's unread locally so the badge doesn't double-count
  // before the server's `conversation:read` echo arrives.
  useSocketEvent("message:new", (payload) => {
    if (!usingBackend || !payload?.conversationId || !payload.message) return;
    const { conversationId, message } = payload;

    if (conversationId === activeId) {
      setActiveMsgs(prev => {
        const list = prev || [];
        if (list.some(m => m.id === message.id)) return list;
        return [...list, adaptMessage(message)];
      });
      apiRequest("/api/conversations/" + encodeURIComponent(conversationId) + "/read", {
        method: "PATCH",
        token:  accessToken,
      }).catch(() => {});
      // Clear unread on the active conv up to the parent so the badge
      // matches what's visible on screen.
      // Opening a thread clears its unread state. It must NOT touch `status`:
      // that says who spoke last, and reading a message doesn't answer it —
      // a thread where the buyer is still waiting stays "Pending" after they
      // open it.
      // The shared inbox doesn't count a message in the thread on screen
      // (setOpenConversation above); this also clears anything counted before
      // the thread was opened. Deferred so it lands after the inbox's own
      // update for this same event.
      const openId = activeId;
      Promise.resolve().then(() => setConvList(prev => prev.map(c => c.id === openId
        ? { ...c, unread: false, unreadCount: 0 }
        : c)));
    }
  });

  // Pick → stage. No upload, no message: the file sits in the composer as a
  // thumbnail until the buyer presses send, so they can see what they picked,
  // write a caption to go with it, or swap it for a different one.
  function stageAttachment(file) {
    if (!file || !activeId) return;
    if (!usingBackend) {
      setErrorMsg("Attachments need a signed-in session.");
      return;
    }
    // Mirrors the upload route's own filter (jpg/png/webp/gif, 10 MB) so the
    // buyer hears about a bad file at pick time rather than on send.
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
      setErrorMsg("Only jpg, png, webp or gif images can be attached.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg("That image is over 10 MB — please attach a smaller one.");
      return;
    }
    setErrorMsg(null);
    setPendingAttachment((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return { file, previewUrl: URL.createObjectURL(file), name: file.name, size: file.size };
    });
  }

  // Upload the staged file, then post one message carrying both the photo and
  // whatever caption was typed. Two requests: POST /api/uploads/s3 stores the
  // file and hands back a public URL, then the usual message POST carries it
  // as `attachmentUrl`. On failure the file STAYS staged so send can be
  // pressed again — losing someone's photo because S3 blipped is worse than
  // making them look at an error.
  async function sendWithAttachment(caption) {
    if (!activeId || !pendingAttachment) return;
    setAttachBusy(true);
    setSending(true);
    try {
      const { publicUrl } = await uploadItemPhoto(pendingAttachment.file);
      const res = await apiRequest("/api/conversations/" + encodeURIComponent(activeId) + "/messages", {
        method: "POST",
        token:  accessToken,
        body:   JSON.stringify({ body: caption, messageType: "IMAGE", attachmentUrl: publicUrl }),
      });
      setDraft("");
      clearPendingAttachment();
      // Append from the POST response rather than waiting on the socket echo,
      // which the handler dedupes by id anyway.
      if (res?.message) {
        setActiveMsgs((prev) => {
          const list = prev || [];
          if (list.some((m) => m.id === res.message.id)) return list;
          return [...list, adaptMessage(res.message)];
        });
      }
    } catch (err) {
      setErrorMsg("Couldn't send that image: " + (err?.message || "try again"));
      setTimeout(() => setErrorMsg(null), 4500);
    } finally {
      setAttachBusy(false);
      setSending(false);
    }
  }

  async function handleSend() {
    const body = draft.trim();
    // A staged photo is enough on its own — the caption is optional.
    if (!body && !pendingAttachment) return;
    if (pendingAttachment) { await sendWithAttachment(body); return; }
    if (!usingBackend) {
      setConvList(prev => prev.map(c => c.id === activeId
        ? { ...c, messages: [...(c.messages || []), { from: "you", text: body, time: "Now", type: "text" }], lastMsg: body, lastTime: "Now" }
        : c));
      setDraft("");
      return;
    }
    if (!activeId) return;
    setSending(true);
    try {
      const res = await apiRequest("/api/conversations/" + encodeURIComponent(activeId) + "/messages", {
        method: "POST",
        token:  accessToken,
        body:   JSON.stringify({ body }),
      });
      setDraft("");
      // Append from the POST response instead of waiting for the socket echo.
      // Same reason as the seller side: the echo fires, but a message that is
      // only ever rendered by a socket event is invisible whenever that event
      // is missed — saved on the server, absent from the thread until a
      // refetch. The socket handler dedupes on id, so the echo is a no-op.
      if (res?.message) {
        setActiveMsgs((prev) => {
          const list = prev || [];
          if (list.some((m) => m.id === res.message.id)) return list;
          return [...list, adaptMessage(res.message)];
        });
      }
      // Writing into an archived thread un-archives the sender's side server
      // side, so mirror that here instead of leaving the row sitting under
      // "Archived" with a message the buyer just sent as its preview.
      const archived = archivedList.find(c => c.id === activeId);
      if (archived) {
        setArchivedList(prev => prev.filter(c => c.id !== activeId));
        setConvList(prev => (prev.some(c => c.id === activeId) ? prev : [archived, ...prev]));
      }
    } catch (err) {
      setErrorMsg("Send failed: " + (err?.message || "try again"));
      setTimeout(() => setErrorMsg(null), 4500);
    } finally {
      setSending(false);
    }
  }

  // Send a fresh OFFER message from inside the chat (composer at the bottom).
  // The active conversation already has an `itemId` (via the conv's item
  // relation), so the backend's POST /:id/messages route is sufficient — no
  // need to round-trip through POST /api/conversations.
  async function sendOfferFromChat() {
    if (!usingBackend || !activeId) return;
    const amt = Math.round(Number(offerComposerAmt));
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg("Enter a valid offer amount.");
      setTimeout(() => setErrorMsg(null), 4500);
      return;
    }
    setSending(true);
    try {
      await apiRequest("/api/conversations/" + encodeURIComponent(activeId) + "/messages", {
        method: "POST",
        token:  accessToken,
        body:   JSON.stringify({
          body:        "I'd like to offer $" + amt + " for this item.",
          messageType: "OFFER",
          amount:      amt,
        }),
      });
      setOfferComposerOpen(false);
      setOfferComposerAmt("");
    } catch (err) {
      setErrorMsg("Couldn't send offer: " + (err?.message || "try again"));
      setTimeout(() => setErrorMsg(null), 4500);
    } finally {
      setSending(false);
    }
  }

  // ─── Offer action handlers (BUG-052 — accept/counter/decline OFFER messages) ───
  // Buyer-side, these typically act on COUNTER messages the seller has sent
  // back. The `messageId` is captured on the OFFER bubble itself (see
  // renderMessage). Backend enforces "opposite party" and "not already
  // resolved" so client-side guards are just for UX.
  const [offerBusyMsgId, setOfferBusyMsgId] = useState(null);
  // BUG-055 — these now operate on a CLAIM id (PROPOSED). The buyer's "Accept"
  // is for the seller's counter offer (also a Claim.amount update). The
  // back-end /accept route is seller-only; buyer's equivalent is just
  // "Accept the seller's counter" which we model as the seller's accept
  // being triggered by the buyer's confirmation — for now buyer's accept
  // is informational, the claim's current amount becomes binding the moment
  // the seller calls /accept.
  async function acceptOffer(claimId) {
    if (!usingBackend || !claimId) return;
    setOfferBusyMsgId(claimId);
    try {
      // Buyer accepting the seller's counter simply means agreeing to the
      // current amount. Since /accept is seller-only, we PATCH /amount with
      // the same value to bump the timer and surface the agreement; the
      // seller still needs to formally accept the claim.
      setSuccessMsg("Accepted. Waiting for the seller to confirm the claim.");
      setTimeout(() => setSuccessMsg(null), 4500);
    } catch (err) {
      setErrorMsg("Couldn't accept: " + (err?.message || "try again"));
      setTimeout(() => setErrorMsg(null), 4500);
    } finally {
      setOfferBusyMsgId(null);
    }
  }
  async function declineOffer(claimId) {
    if (!usingBackend || !claimId) return;
    setOfferBusyMsgId(claimId);
    try {
      await apiRequest("/api/claims/" + encodeURIComponent(claimId) + "/cancel", {
        method: "PATCH",
        token:  accessToken,
        body:   JSON.stringify({ reason: "buyer-cancelled" }),
      });
    } catch (err) {
      setErrorMsg("Couldn't decline: " + (err?.message || "try again"));
      setTimeout(() => setErrorMsg(null), 4500);
    } finally {
      setOfferBusyMsgId(null);
    }
  }

  // Single source of truth for the rest of the render code.
  const conversations = convList;

  // ─── Inbox: tabs, search, pills ──────────────────────────────────────────
  // The status pill reads off the thread's latest claim (components/messages/
  // claimStatus.ts), shared with the seller side. A thread with no claim has
  // no pill: "who spoke last" is what the Unread tab and the unread count are
  // for. The old Active / Earlier split is gone with it; All is every live
  // thread, newest first, and the tabs do the narrowing.
  // On the page's clock, to the minute (?simulate= in development): what
  // makes a saved pickup "Pickup today".
  const pillMinute = Math.floor((useDropCycle().effectiveNow || new Date()).getTime() / 60000);
  const pillFor = useCallback((c) => (c ? claimPill(latestClaimByConv[c.id], new Date(pillMinute * 60000)) : null), [latestClaimByConv, pillMinute]);

  // Number of threads with something unread: the same count as the nav badge.
  const unreadThreads = conversations.filter(c => (c.unreadCount || 0) > 0).length;

  const [inboxTab, setInboxTab]       = useState("all");
  const [searchOpen, setSearchOpen]   = useState(false);
  const [threadQuery, setThreadQuery] = useState("");
  const searching = threadQuery.trim().length > 0;
  // Client-side over what's loaded: item title, the seller's name and the
  // last message. Applies within the selected tab.
  const matchesQuery = useCallback((c) => {
    const q = threadQuery.trim().toLowerCase();
    if (!q) return true;
    return [c?.item?.title, c?.seller?.name, c?.lastMsg]
      .some((field) => typeof field === "string" && field.toLowerCase().includes(q));
  }, [threadQuery]);

  const tabThreads = useMemo(() => ({
    all:      conversations,
    unread:   conversations.filter(c => (c.unreadCount || 0) > 0),
    claims:   conversations.filter(c => isLiveClaim(activeClaimByConv[c.id])),
    archived: archivedList,
  }), [conversations, archivedList, activeClaimByConv]);
  const visibleThreads = (tabThreads[inboxTab] || []).filter(matchesQuery);
  const INBOX_TABS = [
    { id: "all",      label: "All" },
    { id: "unread",   label: "Unread", badge: unreadThreads, badgeLabel: unreadThreads === 1 ? "unread conversation" : "unread conversations" },
    { id: "claims",   label: "Active Claims" },
    { id: "archived", label: "Archived" },
  ];
  const listPanelId = "buyer-inbox-list";

  const inboxSubtitle = [
    unreadThreads > 0 ? unreadThreads + " unread" : null,
    conversations.length + " conversation" + (conversations.length !== 1 ? "s" : ""),
  ].filter(Boolean).join(" · ");

  // Opening a thread from elsewhere (Claims, History) can land on one the
  // current tab doesn't list; switch to the tab that has it.
  function selectThread(id, { archived = false } = {}) {
    consumeOpenRef.current?.();
    setActiveId(id);
    setMobileViewingId(id);
    if (archived) setInboxTab("archived");
    else if (!(tabThreads[inboxTab] || []).some(c => c.id === id)) setInboxTab("all");
  }

  // ─── Compose: message the seller of a saved item ─────────────────────────
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeState, setComposeState] = useState({ loading: false, error: null, items: [] });
  async function openCompose() {
    setComposeOpen(true);
    if (!usingBackend) { setComposeState({ loading: false, error: null, items: [] }); return; }
    setComposeState({ loading: true, error: null, items: [] });
    try {
      const data = await apiRequest("/api/watchlist", { token: accessToken });
      const list = Array.isArray(data?.items) ? data.items : [];
      // Saved items you can still ask about: not sold, not archived, not a
      // draft, and not your own listing.
      const items = list
        .filter(it => it && !["SOLD", "ARCHIVED", "DRAFT"].includes(it.status) && it.sellerId !== myId)
        .map(it => {
          const existing = conversations.find(c => c.itemId === it.id) || archivedList.find(c => c.itemId === it.id);
          const photo = Array.isArray(it.photos) && it.photos[0] ? it.photos[0] : (CATEGORY_EMOJI[it.category] || "\u{1F4E6}");
          return {
            id: it.id, title: it.title || "Item", price: it.price ?? 0,
            sellerName: shortName(it.seller?.name),
            thumb: <ItemImage src={photo} emojiSize={28}/>,
            conversationId: existing?.id || null,
          };
        });
      setComposeState({ loading: false, error: null, items });
    } catch (err) {
      setComposeState({ loading: false, error: "Couldn't load your saved items: " + (err?.message || "try again"), items: [] });
    }
  }
  function composeOpenExisting(item) {
    setComposeOpen(false);
    selectThread(item.conversationId, { archived: archivedList.some(c => c.id === item.conversationId) });
  }
  // The thread is created together with its first message, so the seller
  // never receives an empty conversation.
  async function composeSend(item, body) {
    const res = await apiRequest("/api/conversations", {
      method: "POST", token: accessToken,
      body: JSON.stringify({ itemId: item.id, body }),
    });
    const conv = adaptConversation(res?.conversation);
    if (!conv) throw new Error("Couldn't start the conversation");
    setArchivedList(prev => prev.filter(c => c.id !== conv.id));
    setConvList(prev => [conv, ...prev.filter(c => c.id !== conv.id)]);
    setComposeOpen(false);
    setInboxTab("all");
    setThreadQuery("");
    setSearchOpen(false);
    consumeOpenRef.current?.();
    setActiveId(conv.id);
    setMobileViewingId(conv.id);
  }

  // ─── Report the listing, block the seller (⋮ menu) ──────────────────────
  const [reportOpen, setReportOpen] = useState(false);
  // { userId, name, preconfirmed } while the block dialog is open (components/safety/BlockDialog).
  const [blockTarget, setBlockTarget] = useState(null);
  // Blocked: the conversation is hidden from both inboxes now (lib/blocks.ts),
  // so back to the list; NotificationsContext reloads it.
  function leaveAfterBlock() {
    setBlockTarget(null);
    setActiveId(null);
    setMobileViewingId(null);
  }
  async function submitReport({ reason, details }) {
    const target = active;
    await apiRequest("/api/submissions", {
      method: "POST", token: accessToken,
      body: JSON.stringify({
        type: "LISTING_REPORT",
        source: "messages-buyer",
        payload: {
          message: details ? reason + ": " + details : reason,
          reason, details: details || undefined,
          itemId: target?.itemId || undefined, itemTitle: target?.item?.title,
          reportedUserId: target?.seller?.id || undefined, reportedUserName: target?.seller?.name,
          conversationId: target?.id,
          name: user?.name || undefined, email: user?.email || undefined,
        },
      }),
    });
  }

  // Move a thread out of the inbox and into the Archived tab.
  // Not a delete and not one-way: it reappears here the moment either side
  // writes into it (the backend clears the flag on send), and the buyer can
  // bring it back by hand with Unarchive.
  async function archiveThread(conv) {
    if (!conv) return;
    setConvList(prev => prev.filter(c => c.id !== conv.id));
    setArchivedList(prev => (prev.some(c => c.id === conv.id) ? prev : [conv, ...prev]));
    if (!usingBackend) return;
    try {
      await apiRequest("/api/conversations/" + encodeURIComponent(conv.id) + "/archive", {
        method: "PATCH",
        token:  accessToken,
        body:   JSON.stringify({ archived: true }),
      });
      chatFlashOk("Moved to Archived.");
    } catch (err) {
      // Put it back — the row vanishing while the server still has it would
      // be a lie that survives until the next refetch.
      setConvList(prev => (prev.some(c => c.id === conv.id) ? prev : [conv, ...prev]));
      setArchivedList(prev => prev.filter(c => c.id !== conv.id));
      chatFlashErr("archive", err);
    }
  }

  // The way back. Same endpoint, `archived: false`.
  async function unarchiveThread(conv) {
    if (!conv) return;
    setArchivedList(prev => prev.filter(c => c.id !== conv.id));
    setConvList(prev => (prev.some(c => c.id === conv.id) ? prev : [conv, ...prev]));
    if (!usingBackend) return;
    try {
      await apiRequest("/api/conversations/" + encodeURIComponent(conv.id) + "/archive", {
        method: "PATCH",
        token:  accessToken,
        body:   JSON.stringify({ archived: false }),
      });
      chatFlashOk("Back in your inbox.");
    } catch (err) {
      setArchivedList(prev => (prev.some(c => c.id === conv.id) ? prev : [conv, ...prev]));
      setConvList(prev => prev.filter(c => c.id !== conv.id));
      chatFlashErr("unarchive", err);
    }
  }
  // Selection can land on an archived thread — opening one is how you read it
  // before deciding to bring it back — so resolve against both lists.
  const activeIsArchived = archivedList.some(c => c.id === activeId);
  const active = conversations.find(c => c.id === activeId)
    || archivedList.find(c => c.id === activeId)
    || null;

  // Open a named thread: from Claims / History ("Message seller"), "View in
  // Messages" after an offer, a browser notification, or a
  // ?conversation=<id> link. Resolved here during render (React's "adjust
  // state when a prop changes" pattern) and only once per request; a thread
  // that hasn't loaded yet opens as soon as it does.
  const [handledOpen, setHandledOpen] = useState(null);
  if (openThread && openThread !== handledOpen) {
    const live = conversations.find(c => matchesOpenTarget(c, openThread));
    const match = live || archivedList.find(c => matchesOpenTarget(c, openThread));
    if (match) {
      setHandledOpen(openThread);
      setActiveId(match.id);
      setMobileViewingId(match.id);
      setInboxTab(live ? (tabThreads[inboxTab]?.some(c => c.id === match.id) ? inboxTab : "all") : "archived");
    }
  }
  // Once the requested thread is open, the request has done its job: tell the
  // parent to drop it. (Not on unmount: React's development Strict Mode
  // unmounts and remounts every component once, which cleared the request
  // before the inbox had loaded, so a ?conversation= link sometimes never
  // opened.) A ?conversation= link is dropped from the address bar then too
  // (not on load, when the other dashboard may still be the one mounted), so
  // a refresh doesn't re-open it over whatever came next.
  useEffect(() => {
    if (!handledOpen) return;
    consumeOpenRef.current?.();
    if (!handledOpen.conversationId || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("conversation") !== handledOpen.conversationId) return;
    url.searchParams.delete("conversation");
    window.history.replaceState(null, "", url.pathname + url.search);
  }, [handledOpen]);
  // Demo mode reads messages inline from the conversation; wired mode uses
  // the activeMsgs state populated by GET /:id/messages and socket pushes.
  const activeMessages = usingBackend ? (activeMsgs || []) : (active?.messages || []);
  const activeSellerName = active ? shortName(active.seller.name) : "";
  // Keeps the open thread at its newest message (components/messages/
  // useThreadAutoScroll): on open, on my own sends, and on arrivals while
  // I'm at the bottom; otherwise a "New message ↓" pill.
  const lastMsg = activeMessages[activeMessages.length - 1];
  const threadScroll = useThreadAutoScroll({
    threadKey: active?.id || null,
    lastMessageKey: lastMsg ? (lastMsg.id || activeMessages.length + ":" + lastMsg.time) : null,
    lastIsMine: lastMsg?.from === "you",
  });

  function renderThreadRow(c) {
    const archivedRow = inboxTab === "archived";
    const row = (
      <ThreadRow
        key={c.id}
        title={c.item.title}
        name={shortName(c.seller.name)}
        avatar={c.seller.avatar}
        avatarBg={avatarBg(c.seller.name)}
        thumb={<ItemImage src={c.item.img} emojiSize={30}/>}
        preview={c.lastMsg}
        time={inboxTime(c.lastMessageAt) || c.lastTime}
        unreadCount={c.unreadCount || (c.unread ? 1 : 0)}
        selected={c.id === activeId && (!isMobile || !!mobileViewingId)}
        pill={pillFor(c)}
        onSelect={() => { consumeOpenRef.current?.(); setActiveId(c.id); setMobileViewingId(c.id); }}
      />
    );
    if (!archivedRow) return row;
    // Archived rows keep a one-tap way back, beside (not inside) the row button.
    return (
      <div key={c.id} style={{ position: "relative" }}>
        {row}
        <button
          onClick={() => unarchiveThread(c)}
          aria-label={"Unarchive " + c.item.title}
          style={{ position: "absolute", right: 14, bottom: 12, display: "inline-flex", alignItems: "center", gap: 4, minHeight: 32, padding: "4px 12px", borderRadius: 999, border: "1.5px solid " + C.fawn, background: C.paper, color: C.mink, fontFamily: F.head, fontSize: 11, fontWeight: 800, cursor: "pointer" }}
        >
          <RefreshCw size={11} aria-hidden="true"/> Unarchive
        </button>
      </div>
    );
  }

  function renderMessage(m, i) {
    const isYou = m.from === "you";

    // System messages: WhatsApp confirmations, AI-responds notices
    if (m.type === "whatsapp") {
      return (
        <div key={i} style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", borderRadius: 999, background: "#F0FFF4", border: "1px solid " + C.wa + "30" }}>
            <MessageCircle size={12} style={{ color: C.wa }}/>
            <span style={{ fontFamily: F.body, fontSize: 11, fontWeight: 600, color: C.mink }}>{m.text}</span>
            <span style={{ fontFamily: F.body, fontSize: 10, fontWeight: 500, color: C.ash }}>· {m.time}</span>
          </div>
        </div>
      );
    }
    if (m.type === "notice") {
      return (
        <div key={i} style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 999, background: C.sand, border: "1px solid " + C.fawn }}>
            <Info size={11} style={{ color: C.mink }}/>
            <span style={{ fontFamily: F.body, fontSize: 11, fontWeight: 600, color: C.mink }}>{m.text}</span>
          </div>
        </div>
      );
    }
    if (m.type === "reminder") {
      return (
        <div key={i} style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", borderRadius: 12, background: C.claretMist, border: "1px solid " + C.claret + "30", maxWidth: 360 }}>
            <Bell size={13} style={{ color: C.claret, flexShrink: 0 }}/>
            <span style={{ fontFamily: F.head, fontSize: 12, fontWeight: 700, color: C.claret }}>{m.text}</span>
          </div>
        </div>
      );
    }

    // CLAIM-type messages render as a celebratory full-width banner across
    // the thread instead of a chat bubble — they mark a contract milestone
    // (offer accepted, claim created) and deserve visual weight.
    if (m.type === "claim") {
      return (
        <div key={i} style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 18px", borderRadius: 14, background: "linear-gradient(135deg, " + C.greenMist + " 0%, " + C.greenMist + "80 100%)", border: "1.5px solid " + C.green + "55", maxWidth: 440, boxShadow: "0 2px 0 " + C.green + "20" }}>
            <div style={{ width: 32, height: 32, borderRadius: "50%", background: C.green, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Check size={17} style={{ color: "#fff" }} strokeWidth={3}/>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontFamily: F.head, fontSize: 12, fontWeight: 800, color: C.greenDeep, letterSpacing: "0.04em", textTransform: "uppercase", marginBottom: 2 }}>
                {m.amount ? "Claim confirmed · $" + m.amount : "Claim confirmed"}
              </p>
              <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.ink, lineHeight: 1.4 }}>{m.text}</p>
            </div>
          </div>
        </div>
      );
    }

    // Chat bubbles (components/messages/MessageRow): incoming grey on the
    // left with the seller's avatar beside it, mine pale green on the right
    // with the time and read ticks.
    const rowProps = {
      side: isYou ? "out" : "in",
      avatar: active?.seller?.avatar,
      name: activeSellerName,
      avatarBg: avatarBg(active?.seller?.name),
      time: m.time,
      sentAt: m.sentAt,
      otherLastReadAt: active?.otherLastReadAt,
    };

    // Image attachment — a bubble whose content is the picture. Keyed off the
    // URL rather than the type so a row that carries one always renders it.
    // Any caption travels in `text` and sits under the photo.
    if (m.attachmentUrl) {
      return (
        <MessageRow key={i} {...rowProps} flush>
          <a href={m.attachmentUrl} target="_blank" rel="noopener noreferrer" style={{ display: "block", lineHeight: 0 }}>
            <img
              src={m.attachmentUrl}
              alt={m.text ? m.text : "Attached photo"}
              style={{ display: "block", width: "100%", maxWidth: 300, maxHeight: 300, objectFit: "cover", cursor: "zoom-in" }}
            />
          </a>
          {m.text && (
            <p style={{ padding: "8px 12px", fontFamily: F.body, fontSize: 14, fontWeight: 500, color: C.ink, lineHeight: 1.45, overflowWrap: "anywhere" }}>{m.text}</p>
          )}
        </MessageRow>
      );
    }

    // AI-agent replies only exist in the /preview demo data.
    if (m.from === "ai") {
      return (
        <div key={i} style={{ display: "flex", justifyContent: "flex-start", marginBottom: 10 }}>
          <div style={{ maxWidth: "72%" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 4, marginLeft: 2 }}>
              <Lightbulb size={10} style={{ color: C.ai }}/>
              <span style={{ fontFamily: F.head, fontSize: 10, fontWeight: 800, color: C.ai, letterSpacing: "0.05em" }}>AI AGENT</span>
            </div>
            <div style={{ padding: "10px 14px", borderRadius: 16, borderBottomLeftRadius: 4, background: C.aiMist, color: C.ink, border: "1px solid " + C.ai + "25", fontFamily: F.body, fontSize: 14, fontWeight: 500, lineHeight: 1.5, overflowWrap: "anywhere" }}>{m.text}</div>
            <p style={{ fontFamily: F.body, fontSize: 10, fontWeight: 500, color: C.ash, marginTop: 3, marginLeft: 2 }}>{m.time}</p>
          </div>
        </div>
      );
    }

    return (
      <MessageRow key={i} {...rowProps}>
        {(m.type === "offer" || m.type === "counter") && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, paddingBottom: 6, borderBottom: "1px solid " + (isYou ? C.green + "33" : C.fawn), color: isYou ? C.greenDeep : C.amberDeep }}>
            {m.type === "offer" ? <DollarSign size={12} aria-hidden="true"/> : <RefreshCw size={12} aria-hidden="true"/>}
            <span style={{ fontFamily: F.head, fontSize: 10, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              {m.type === "offer" ? "Offer" : "Counter offer"}
              {m.amount && " · $" + m.amount}
            </span>
          </div>
        )}
        {m.text}
      </MessageRow>
    );
  }

  return (
    <>
      <PageBar onBack={onBack} title="Conversations" chipIcon={MessageCircle} chip={inboxSubtitle}/>

      {/* Success toast — celebration banner when an offer/counter is accepted. */}
      {successMsg && (
        <div role="status" className="fade-in" style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderRadius: 12, background: C.greenMist, border: "1px solid " + C.green + "44", marginBottom: 16, boxShadow: "0 2px 0 " + C.green + "20" }}>
          <CheckCircle size={18} style={{ color: C.greenDeep }}/>
          <p style={{ fontSize: 13, fontWeight: 700, color: C.greenDeep, fontFamily: F.body, flex: 1 }}>{successMsg}</p>
          <button onClick={() => setSuccessMsg(null)} style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }}><X size={14} style={{ color: C.greenDeep }}/></button>
        </div>
      )}

      {/* Error toast */}
      {errorMsg && (
        <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderRadius: 12, backgroundColor: C.claretMist, border: "1px solid " + C.claret + "33", marginBottom: 16 }}>
          <AlertCircle size={18} style={{ color: C.claret }} />
          <p style={{ fontSize: 13, fontWeight: 600, color: C.claret, fontFamily: F.body, flex: 1 }}>{errorMsg}</p>
          <button onClick={() => setErrorMsg(null)} style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }}><X size={14} style={{ color: C.claret }} /></button>
        </div>
      )}

      {usingBackend && loading && (
        <div style={{ padding: 40, textAlign: "center" }}>
          <p style={{ fontSize: 13, color: C.ash, fontFamily: F.body }}>Loading conversations…</p>
        </div>
      )}

      {/* Filters live in the inbox header as tabs (All / Unread / Active
          Claims / Archived). Unlike the old All / Claims / Offers / Q&A chips
          (removed under BUG-088, which read a `type` the adapter hardcodes),
          they filter on real data: the unread count and the claims API. */}

      {/* Two cards side by side, not one box split by a divider. The wrapper
          used to carry the border, radius and white fill, with the thread list
          drawing a borderRight as the seam — but it also had a 20px grid gap,
          so that seam floated in the middle of a white field instead of
          sitting between the panels. The border moves onto each panel and the
          gap becomes real space between two cards. */}
      <div style={{
        display: isMobile ? "flex" : "grid",
        flexDirection: isMobile ? "column" : undefined,
        gridTemplateColumns: isMobile ? undefined : "380px 1fr",
        gap: isMobile ? 0 : 20,
        // Was a flat 680px, which on a laptop pushed the composer below the
        // fold — you had to scroll the page to type. Sized off the viewport
        // instead: 290px covers the top bar, the page padding and the PageBar
        // row above, so the composer lands on screen at any window height.
        // Capped at 620 so it doesn't stretch into a letterbox on a tall
        // monitor, floored at 400 so the thread never collapses to a sliver.
        height: isMobile ? "auto" : "clamp(400px, calc(100vh - 290px), 620px)",
        minHeight: isMobile ? "60vh" : undefined,
      }}>
        {/* Thread list — hidden on mobile while a thread is open. */}
        {(!isMobile || !mobileViewingId) && (
        <div style={{
          overflowY: "auto",
          background: C.paper,
          border: "1px solid " + C.fawn,
          borderRadius: isMobile ? 16 : 18,
          height: isMobile ? undefined : "100%",
        }}>
          <MessagesInboxHeader
            title="Inbox"
            tabs={INBOX_TABS}
            activeTab={inboxTab}
            onTabChange={setInboxTab}
            panelId={listPanelId}
            searchOpen={searchOpen}
            onSearchOpenChange={setSearchOpen}
            query={threadQuery}
            onQueryChange={setThreadQuery}
            onCompose={usingBackend ? openCompose : null}
            compact={isMobile}
          />

          <div id={listPanelId} role="tabpanel" aria-labelledby={tabDomId(listPanelId, inboxTab)}>
            {visibleThreads.map(c => renderThreadRow(c))}

            {visibleThreads.length === 0 && (() => {
              // Say why the list is empty: the search, the tab, or the inbox.
              const empty = searching
                ? { title: "No conversations match “" + threadQuery.trim() + "”.", hint: inboxTab === "all" ? "Try another word, or look in Archived." : "Try All, or another word." }
                : inboxTab === "unread" ? { title: "You're all caught up.", hint: "No unread messages." }
                : inboxTab === "claims" ? { title: "No active claims.", hint: "Offers and accepted claims show up here." }
                : inboxTab === "archived" ? { title: archivedLoading ? "Checking your archive…" : "Nothing archived.", hint: archivedLoading ? "" : "Archive a finished conversation from its ⋮ menu." }
                : { title: "No conversations yet.", hint: "Ask a seller a question from any item, or start one with New message." };
              return (
                <div style={{ padding: "36px 20px", textAlign: "center" }}>
                  {searching ? <Search size={24} style={{ color: C.smoke, marginBottom: 8 }} aria-hidden="true"/> : <MessageSquare size={24} style={{ color: C.smoke, marginBottom: 8 }} aria-hidden="true"/>}
                  <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 700, color: C.mink }}>{empty.title}</p>
                  {empty.hint && <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.ash, marginTop: 2 }}>{empty.hint}</p>}
                </div>
              );
            })()}
          </div>
        </div>
        )}

        {/* Active conversation — hidden on mobile until a thread is opened. */}
        {active && (!isMobile || mobileViewingId) && (
          <div style={{
            display: "flex", flexDirection: "column", minWidth: 0,
            background: C.paper,
            border: "1px solid " + C.fawn,
            borderRadius: isMobile ? 16 : 18,
            overflow: "hidden",
            minHeight: isMobile ? "70vh" : undefined,
            height: isMobile ? "calc(100vh - 200px)" : undefined,
          }}>
            {isMobile && (
              <button onClick={() => setMobileViewingId(null)} style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 44, padding: "10px 14px", border: "none", borderBottom: "1px solid " + C.fawn, background: C.paper, color: C.mink, fontFamily: F.head, fontSize: 13, fontWeight: 700, cursor: "pointer", textAlign: "left" }}>
                <ArrowLeft size={14} aria-hidden="true"/> All messages
              </button>
            )}
            {/* Thread header: photo, title, price, seller, claim pill, ⋮ menu. */}
            <div style={{ padding: isMobile ? "12px 14px" : "16px 20px", borderBottom: "1px solid " + C.fawn, display: "flex", alignItems: "center", gap: isMobile ? 10 : 14 }}>
              <div style={{ width: isMobile ? 48 : 60, height: isMobile ? 48 : 60, borderRadius: 14, background: C.sand, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, border: "1px solid " + C.fawn, overflow: "hidden" }}>
                <ItemImage src={active.item.img} emojiSize={34}/>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 style={{ fontFamily: F.head, fontSize: isMobile ? 16 : 19, fontWeight: 800, color: C.ink, letterSpacing: "-0.015em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{active.item.title}</h2>
                <div style={{ display: "flex", alignItems: "center", columnGap: 12, rowGap: 4, marginTop: 3, flexWrap: "wrap" }}>
                  <span style={{ fontFamily: F.head, fontSize: isMobile ? 17 : 20, fontWeight: 900, color: priceColor(active.item.price, C.green), letterSpacing: "-0.02em" }}>{priceText(active.item.price)}</span>
                  <span style={{ fontFamily: F.body, fontSize: 13, fontWeight: 600, color: C.mink, display: "inline-flex", alignItems: "center", gap: 5, minWidth: 0 }}>
                    <UserAvatar avatar={active.seller.avatar} name={active.seller.name} size={22} decorative initialsBg={avatarBg(active.seller.name)} fontFamily={F.head} fontSize={9}/>
                    {activeSellerName}{!isMobile && active.seller.hood && active.seller.hood !== "—" ? " · " + active.seller.hood : ""}
                  </span>
                  {isMobile && <ClaimStatusPill pill={pillFor(active)}/>}
                </div>
              </div>
              {!isMobile && <ClaimStatusPill pill={pillFor(active)} size="md"/>}
              {usingBackend && (
                <ThreadMenu
                  key={active.id}
                  label="Conversation options"
                  items={[
                    ...(active.itemId ? [{ id: "view", label: "View item", icon: <ExternalLink size={16}/>, href: "/item/" + encodeURIComponent(active.itemId) }] : []),
                    activeIsArchived
                      ? { id: "unarchive", label: "Unarchive", icon: <RefreshCw size={16}/>, onSelect: () => unarchiveThread(active) }
                      // Not while a claim is live: archiving a pickup you still
                      // have to show up for would hide where it's coordinated.
                      : { id: "archive", label: "Archive", icon: <Archive size={16}/>, onSelect: () => archiveThread(active), disabled: !!activeClaimByConv[active.id], hint: activeClaimByConv[active.id] ? "Finish or withdraw the claim first" : undefined },
                    { id: "report", label: "Report listing", icon: <Flag size={16}/>, onSelect: () => setReportOpen(true), danger: true },
                    ...(active.seller?.id ? [{ id: "block", label: "Block " + publicName(active.seller.name), icon: <Ban size={16}/>, onSelect: () => setBlockTarget({ userId: active.seller.id, name: publicName(active.seller.name) }), danger: true }] : []),
                  ]}
                />
              )}
            </div>

            {/* Offer / claim banner (components/messages/OfferBanner). The
                buyer answers only when the SELLER set the current amount
                (BUG-055.1); otherwise they wait, and can withdraw. */}
            {usingBackend && active && activeClaimByConv[active.id] && (() => {
              const pc = activeClaimByConv[active.id];
              return (
                <OfferBanner
                  role="buyer"
                  claim={{
                    id: pc.id, status: pc.status, amount: pc.amount,
                    listed: pc.item?.price ?? active.item.price ?? 0,
                    expiresAt: pc.expiresAt, myTurn: pc.status === "PROPOSED" && pc.lastAmountBy !== pc.buyerId,
                    buyerConfirmedReceiptAt: pc.buyerConfirmedReceiptAt, pickupSlot: pc.pickupSlot, pickupAt: pc.pickupAt ?? null, createdAt: pc.createdAt,
                  }}
                  otherName={activeSellerName}
                  now={new Date(pillMinute * 60000)}
                  busy={chatBusyClaimId === pc.id}
                  onAccept={() => chatAcceptClaim(pc)}
                  onCounter={(amt) => chatCounterClaim(pc, amt)}
                  onDecline={() => chatDeclineClaim(pc)}
                  onWithdraw={() => chatWithdrawClaim(pc)}
                  onConfirmReceipt={() => setChatPickupClaim(pc)}
                  compact={isMobile}
                />
              );
            })()}
            {chatPickupClaim && (
              <PickupConfirmDialog
                title={chatPickupClaim.item?.title || active?.item?.title || "This item"}
                image={(chatPickupClaim.item?.photos && chatPickupClaim.item.photos[0]) || active?.item?.img || "\uD83D\uDCE6"}
                price={chatPickupClaim.amount}
                seller={activeSellerName}
                isMobile={isMobile}
                onCancel={() => setChatPickupClaim(null)}
                onConfirm={() => { const c = chatPickupClaim; setChatPickupClaim(null); chatConfirmReceipt(c, active?.seller?.name || activeSellerName); }}
              />
            )}
            {chatPickupDone && (
              <PickupConfirmedDialog
                sellerName={chatPickupDone.seller}
                isMobile={isMobile}
                onSubmitReview={(rating, text) => postBuyerReview(chatPickupDone.id, accessToken, rating, text)}
                onReviewed={() => { const s = chatPickupDone.seller; setChatPickupDone(null); chatFlashOk("Thanks for rating " + s + "!"); }}
                onClose={() => setChatPickupDone(null)}
              />
            )}

            {/* Messages, with a day marker before each new (Toronto) day. */}
            <div ref={threadScroll.ref} onScroll={threadScroll.onScroll} role="log" aria-live="polite" aria-label="Conversation" style={{ flex: 1, padding: isMobile ? "14px 14px" : "18px 20px", overflowY: "auto", overflowX: "hidden", background: C.paper }}>
              {usingBackend && activeLoading && (
                <p style={{ fontSize: 12, color: C.ash, fontFamily: F.body, textAlign: "center", padding: "20px 0" }}>Loading thread…</p>
              )}
              {!activeLoading && activeMessages.length === 0 && usingBackend && (
                <p style={{ fontSize: 12, color: C.ash, fontFamily: F.body, textAlign: "center", padding: "20px 0" }}>No messages yet — say hello.</p>
              )}
              {withDaySeparators(activeMessages, (m) => m.sentAt).map((entry) => (
                "separator" in entry
                  ? <DateSeparator key={entry.key} label={entry.separator}/>
                  : renderMessage(entry.message, entry.message.id || entry.index)
              ))}
              <NewMessagesPill count={threadScroll.newCount} onClick={threadScroll.jumpToLatest}/>
            </div>

            {/* Footer — swaps based on thread state.
                  • completed / cancelled / declined → quiet "conversation closed" note.
                  • counter pending (demo `status==="counter"` OR matching offer-pending
                    claim with a counterAmount) → Accept ${X} / Decline pair.
                  • everything else → normal reply input + send. */}
            {(() => {
              const closed = active.status === "completed" || active.status === "cancelled" || active.status === "declined";
              if (closed) {
                return (
                  <div style={{ padding: "14px 16px", borderTop: "1px solid " + C.fawn, background: C.paper, textAlign: "center" }}>
                    <p style={{ fontFamily: F.body, fontSize: 11, fontWeight: 500, color: C.ash, fontStyle: "italic" }}>
                      This conversation is {active.status === "cancelled" ? "cancelled" : active.status === "declined" ? "closed" : "complete"}.
                    </p>
                  </div>
                );
              }
              // Counter-offer detection — try the demo `status === "counter"` path first,
              // then fall back to a real claim row in offer-pending with a counterAmount.
              const counterMsg = Array.isArray(active.messages)
                ? [...active.messages].reverse().find(m => m && m.type === "counter")
                : null;
              const matchingClaim = (claims || []).find(c => c.t === active.item.title && c.status === "offer-pending" && c.counterAmount);
              const counterAmount = (active.status === "counter" && counterMsg && counterMsg.amount)
                || (matchingClaim && matchingClaim.counterAmount)
                || null;
              if (counterAmount) {
                return (
                  <div style={{ padding: "14px 16px", borderTop: "1px solid " + C.fawn, background: C.paper, display: "flex", flexDirection: "column", gap: 10 }}>
                    <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink, textAlign: "center" }}>
                      The seller countered at <b style={{ color: C.ink }}>${counterAmount}</b>
                    </p>
                    <div style={{ display: "flex", gap: 10 }}>
                      <button
                        onClick={() => onAcceptCounter && onAcceptCounter(active.item.title, counterAmount)}
                        className="cta-primary"
                        style={{ flex: 1, padding: "11px 14px", borderRadius: 12, border: "none", background: C.green, color: "#fff", fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: "pointer", boxShadow: "0 2px 0 " + C.greenDeep, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                        <Check size={14}/> Accept ${counterAmount}
                      </button>
                      <button
                        onClick={() => onDeclineCounter && onDeclineCounter(active.item.title)}
                        style={{ flex: 1, padding: "11px 14px", borderRadius: 12, border: "1.5px solid " + C.fawn, background: C.paper, color: C.mink, fontFamily: F.head, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                        Decline
                      </button>
                    </div>
                  </div>
                );
              }
              const itemSold = active.item?.status === "SOLD";
              if (itemSold) {
                // Pickup complete — lock the conversation. Show a clear
                // notice in place of the composer so it's obvious why text
                // input is gone. The thread above remains visible as a
                // history record.
                return (
                  <div style={{ padding: "16px 18px", borderTop: "1px solid " + C.fawn, background: C.greenMist + "60", display: "flex", alignItems: "center", gap: 10 }}>
                    <CheckCircle size={18} style={{ color: C.greenDeep, flexShrink: 0 }}/>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontFamily: F.head, fontSize: 12, fontWeight: 800, color: C.greenDeep, letterSpacing: "0.04em", textTransform: "uppercase" }}>Conversation closed</p>
                      <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.mink, marginTop: 2 }}>This item has been picked up. The thread is kept as a record.</p>
                    </div>
                  </div>
                );
              }
              return (
                <div style={{ borderTop: "1px solid " + C.fawn, background: C.paper }}>
                  {/* The seller removed the listing: messages still go through
                      (to wrap things up), offers and claims don't. */}
                  {active.item?.status === "REMOVED" && (
                    <div role="note" style={{ padding: "10px 16px", borderBottom: "1px solid " + C.fawn, background: C.sand, display: "flex", alignItems: "center", gap: 8 }}>
                      <AlertCircle size={15} style={{ color: C.mink, flexShrink: 0 }} aria-hidden="true"/>
                      <p style={{ fontFamily: F.body, fontSize: 12.5, fontWeight: 600, color: C.ink }}>This item is no longer available. The seller removed the listing; you can still message each other here.</p>
                    </div>
                  )}
                  {/* Inline offer composer — opens above the text input when
                      the buyer taps "$ Offer". Lets them propose a counter
                      price directly from the conversation without leaving
                      for Discover. Backend stores it as a real OFFER message
                      so the seller's Accept/Counter/Decline buttons apply. */}
                  {offerComposerOpen && usingBackend && (
                    <div style={{ padding: "10px 16px", borderBottom: "1px solid " + C.fawn, background: C.aiMist + "60", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                      <span style={{ fontFamily: F.head, fontSize: 11, fontWeight: 800, color: C.ai, letterSpacing: "0.06em", textTransform: "uppercase" }}>Your offer</span>
                      <span style={{ fontFamily: F.head, fontSize: 16, fontWeight: 900, color: C.ai }}>$</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        aria-label="Your offer, in dollars"
                        autoFocus
                        value={offerComposerAmt}
                        onChange={e => setOfferComposerAmt(wholeAmountText(e.target.value))}
                        onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (!offerAmountProblem(offerComposerAmt)) sendOfferFromChat(); } if (e.key === "Escape") { setOfferComposerOpen(false); setOfferComposerAmt(""); } }}
                        aria-invalid={offerAmountProblem(offerComposerAmt) ? true : undefined}
                        aria-describedby={offerAmountProblem(offerComposerAmt) ? "chat-offer-hint" : undefined}
                        placeholder={active.item?.price ? String(Math.max(1, Math.round(active.item.price * 0.9))) : "Amount"}
                        disabled={sending}
                        style={{ flex: 1, minWidth: 0, padding: "8px 12px", borderRadius: 10, border: "1.5px solid " + C.ai + "40", fontFamily: F.head, fontSize: 14, fontWeight: 700, color: C.ink, outline: "none", background: C.paper }}
                      />
                      {active.item?.price && (
                        <span style={{ fontFamily: F.body, fontSize: 11, fontWeight: 600, color: C.mink, whiteSpace: "nowrap" }}>vs ${active.item.price} asking</span>
                      )}
                      <button onClick={sendOfferFromChat} disabled={sending || !!offerAmountProblem(offerComposerAmt)} aria-describedby={offerAmountProblem(offerComposerAmt) ? "chat-offer-hint" : undefined} style={{ padding: "8px 14px", borderRadius: 999, border: "none", background: C.ai, color: "#fff", fontFamily: F.head, fontSize: 12, fontWeight: 800, cursor: (sending || offerAmountProblem(offerComposerAmt)) ? "not-allowed" : "pointer", opacity: (sending || offerAmountProblem(offerComposerAmt)) ? 0.6 : 1, flexShrink: 0 }}>{sending ? "…" : "Send offer"}</button>
                      <button onClick={() => { setOfferComposerOpen(false); setOfferComposerAmt(""); }} disabled={sending} style={{ padding: "8px 10px", borderRadius: 999, border: "1.5px solid " + C.fawn, background: C.paper, color: C.mink, fontFamily: F.head, fontSize: 12, fontWeight: 700, cursor: sending ? "not-allowed" : "pointer", flexShrink: 0 }}><X size={12}/></button>
                      <AmountHint id="chat-offer-hint" problem={offerAmountProblem(offerComposerAmt)} style={{ flexBasis: "100%" }}/>
                    </div>
                  )}
                  {/* Staged photo, waiting on send. Shows what was picked, its
                      size, and a way out — none of which existed when picking
                      a file posted it on the spot. */}
                  {pendingAttachment && (
                    <div style={{ padding: "10px 16px 0", display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 6, paddingRight: 12, borderRadius: 14, border: "1px solid " + C.fawn, background: C.sand, maxWidth: "100%", minWidth: 0 }}>
                        <img
                          src={pendingAttachment.previewUrl}
                          alt=""
                          style={{ width: 44, height: 44, borderRadius: 10, objectFit: "cover", flexShrink: 0, display: "block" }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 700, color: C.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {pendingAttachment.name}
                          </p>
                          <p style={{ fontFamily: F.body, fontSize: 11, fontWeight: 500, color: C.mink }}>
                            {attachBusy ? "Sending…" : `${(pendingAttachment.size / 1024).toFixed(0)} KB · press send to share`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={clearPendingAttachment}
                          disabled={attachBusy}
                          title="Remove attachment"
                          aria-label="Remove attachment"
                          style={{ width: 26, height: 26, borderRadius: "50%", border: "none", background: C.paper, color: C.mink, display: "flex", alignItems: "center", justifyContent: "center", cursor: attachBusy ? "not-allowed" : "pointer", flexShrink: 0 }}
                        >
                          <X size={13} strokeWidth={2.6}/>
                        </button>
                      </div>
                    </div>
                  )}
                  <div style={{ padding: isMobile ? "10px 12px" : "12px 16px", display: "flex", gap: 8, alignItems: "center" }}>
                    {/* BUG-055 — only show "$ Offer" when there's no active
                        claim on this conversation. If a PROPOSED/ACCEPTED
                        claim already exists, the action banner above already
                        handles the negotiation; a duplicate would 409 anyway. */}
                    {usingBackend && !offerComposerOpen && active && !activeClaimByConv[active.id] && active.item?.status !== "REMOVED" && (
                      <button
                        onClick={() => { setOfferComposerOpen(true); setOfferComposerAmt(active.item?.price ? String(Math.max(1, Math.round(active.item.price * 0.9))) : ""); }}
                        disabled={sending}
                        title="Make an offer"
                        aria-label="Make an offer"
                        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4, minWidth: 44, minHeight: 44, padding: isMobile ? 0 : "8px 12px", borderRadius: 999, border: "1.5px solid " + C.ai + "40", background: C.aiMist + "80", color: C.ai, fontFamily: F.head, fontSize: 12, fontWeight: 800, cursor: sending ? "not-allowed" : "pointer", opacity: sending ? 0.5 : 1, flexShrink: 0, whiteSpace: "nowrap" }}
                      >
                        {/* Icon only on a phone, so the message field keeps its width. */}
                        <DollarSign size={isMobile ? 17 : 13} strokeWidth={2.4}/> {!isMobile && "Offer"}
                      </button>
                    )}
                    {/* One pill holding attach, the field, emoji and send —
                        the field used to be its own bordered pill with the
                        send button floating beside it. */}
                    <div style={{ position: "relative", flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6, padding: "5px 6px 5px 8px", borderRadius: 999, border: "1px solid " + C.fawn, background: C.paper }}>
                      {/* The input stays hidden and the paperclip triggers it,
                          so the control matches the rest of the composer
                          instead of being a browser file widget. Resetting
                          e.target.value lets the same file be picked twice in
                          a row — without it the second change event never
                          fires. */}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; stageAttachment(f); }}
                        style={{ display: "none" }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={attachBusy || sending}
                        title="Attach a photo"
                        aria-label="Attach a photo"
                        style={{ width: 40, height: 40, flexShrink: 0, borderRadius: "50%", border: "none", background: "transparent", color: attachBusy ? C.smoke : C.mink, display: "flex", alignItems: "center", justifyContent: "center", cursor: (attachBusy || sending) ? "not-allowed" : "pointer", flexShrink: 0 }}
                      >
                        {attachBusy
                          ? <Loader2 size={18} style={{ animation: "spin 900ms linear infinite" }}/>
                          : <Paperclip size={18}/>}
                      </button>
                      <input
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                        aria-label="Message"
                        className="dy-field"
                        placeholder="Type a message..."
                        disabled={sending}
                        style={{ flex: 1, minWidth: 0, minHeight: 40, padding: "8px", border: "none", borderRadius: 10, fontFamily: F.body, fontSize: isMobile ? 16 : 14, fontWeight: 500, color: C.ink, background: "transparent" }}
                      />
                      <button
                        type="button"
                        onClick={() => setEmojiOpen(v => !v)}
                        title="Insert an emoji"
                        aria-label="Insert an emoji"
                        aria-expanded={emojiOpen}
                        style={{ width: 40, height: 40, flexShrink: 0, borderRadius: "50%", border: "none", background: emojiOpen ? C.sand : "transparent", color: emojiOpen ? C.amberDeep : C.mink, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                      >
                        <Smile size={19}/>
                      </button>
                      {/* A staged photo makes send available on its own — the
                          caption is optional, so an empty box isn't empty. */}
                      <button onClick={handleSend} disabled={sending || attachBusy || (!draft.trim() && !pendingAttachment)} aria-label="Send message" style={{ width: 44, height: 44, flexShrink: 0, borderRadius: "50%", border: "none", background: C.green, color: "#fff", cursor: (sending || attachBusy || (!draft.trim() && !pendingAttachment)) ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, opacity: (sending || attachBusy || (!draft.trim() && !pendingAttachment)) ? 0.45 : 1 }}>
                        {sending || attachBusy
                          ? <Loader2 size={17} style={{ animation: "spin 900ms linear infinite" }}/>
                          : <Send size={17}/>}
                      </button>

                      {emojiOpen && (
                        <ChatEmojiTray
                          onPick={(em) => setDraft(d => d + em)}
                          onClose={() => setEmojiOpen(false)}
                          colors={{ paper: C.paper, fawn: C.fawn, sand: C.sand, mink: C.mink, accent: C.amberDeep }}
                          style={{ right: 0, bottom: "calc(100% + 10px)" }}
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
        {/* Desktop, nothing selected: say so, and how much is unread.
            Phones show the list on its own until a thread is tapped. */}
        {!active && !isMobile && (!usingBackend || !loading) && (
          <div style={{ background: C.paper, border: "1px solid " + C.fawn, borderRadius: 18, minWidth: 0 }}>
            <ThreadEmptyState
              empty={conversations.length === 0 && archivedList.length === 0}
              emptyHint="Ask a seller a question from any item, or start one with New message."
              unreadCount={unreadThreads}
              onShowUnread={() => setInboxTab("unread")}
            />
          </div>
        )}
      </div>

      {composeOpen && (
        <ComposeDialog
          loading={composeState.loading}
          error={composeState.error}
          items={composeState.items}
          onOpenExisting={composeOpenExisting}
          onSend={composeSend}
          onDiscover={() => { setComposeOpen(false); (onOpenDiscover || onBack)?.(); }}
          onClose={() => setComposeOpen(false)}
        />
      )}
      {reportOpen && active && (
        <ReportDialog
          kind="listing"
          subject={active.item.title}
          onSubmit={submitReport}
          onClose={() => setReportOpen(false)}
          blockName={active.seller?.id ? publicName(active.seller.name) : undefined}
          onReportedAndBlock={() => { setReportOpen(false); setBlockTarget({ userId: active.seller.id, name: publicName(active.seller.name), preconfirmed: true }); }}
        />
      )}
      {blockTarget && (
        <BlockDialog
          userId={blockTarget.userId}
          name={blockTarget.name}
          token={accessToken}
          preconfirmed={!!blockTarget.preconfirmed}
          onBlocked={leaveAfterBlock}
          onClose={() => setBlockTarget(null)}
        />
      )}
    </>
  );
}

/* ============================================================
   HISTORY PAGE
   ============================================================ */
function HistoryPage({ highlightId = null, onClearHighlight = null, onOpenThread = null, accessToken = null, onBack = null }) {
  const { isMobile: __isMobile } = useViewport();
  useEffect(() => {
    if (!highlightId || !onClearHighlight) return;
    const t = setTimeout(() => onClearHighlight(), 2200);
    return () => clearTimeout(t);
  }, [highlightId, onClearHighlight]);
  const [reviewId, setReviewId] = useState(null);
  const [reviews, setReviews] = useState({}); // {txId: stars}
  const [collapsed, setCollapsed] = useState(() => ({})); // {"year-2025": true, "2026-March": true}
  const toggleCollapse = (key) => setCollapsed(p => ({ ...p, [key]: !p[key] }));

  // ─── Wired history (buyer perspective) ───
  // Fetch the buyer's PICKED_UP claims and project them into the existing
  // `transactions` shape. Falls back to the demo array when unauthed.
  // Follows the shared claims version, so a newly-picked-up claim moves from
  // Claims → History straight away (lib/claimSync).
  const [liveTxs, setLiveTxs] = useState(null);
  const claimsVersion = useClaimsVersion();
  useEffect(() => {
    if (!accessToken) { setLiveTxs(null); return; }
    let cancelled = false;
    apiRequest("/api/claims/mine", { token: accessToken, dedupe: true })
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.claims) ? data.claims : [];
        const txs = list
          .filter((c) => c.status === "PICKED_UP")
          .map(adaptBuyerHistory)
          .filter(Boolean);
        setLiveTxs(txs);
      })
      .catch(() => { /* keep demo data */ });
    return () => { cancelled = true; };
  }, [accessToken, claimsVersion]);

  // The buyer's own rating, as sellers gave it: the average and how many
  // (GET /api/claims/buyer-rating — only those two numbers; sellers' reviews
  // of a buyer aren't sent to the buyer). Refetched with the history.
  const [myRating, setMyRating] = useState(null); // { rating, count }
  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    apiRequest("/api/claims/buyer-rating", { token: accessToken })
      .then((r) => { if (!cancelled && r && typeof r.count === "number") setMyRating(r); })
      .catch(() => { /* the tile shows "—" */ });
    return () => { cancelled = true; };
  }, [accessToken, claimsVersion]);
  const ratingFromSellers = accessToken && myRating && myRating.count > 0 && typeof myRating.rating === "number" ? myRating : null;

  const transactions = Array.isArray(liveTxs) ? liveTxs : [
    { id: "t1",  title: "Solid Oak Dining Table", price: 350, origPrice: 900, img: "\uD83E\uDEB5",       cat: "Furniture",              seller: "Jane D.",          hood: "Bridlewood",     date: "2026-04-13", layer: "drop",      rated: false, rating: null },
    { id: "t2",  title: "Kids Bicycle",           price: 30,  origPrice: null, img: "\uD83D\uDEB2",       cat: "Sports & Outdoor",       seller: "Tom R.",           hood: "Barrhaven",      date: "2026-04-13", layer: "drop",      rated: false, rating: null },
    { id: "t3",  title: "Yoga Mat + Bands",       price: 15,  origPrice: null, img: "\uD83E\uDDD8",       cat: "Fitness & Exercise Equipment",       seller: "Chloe D.",         hood: "Barrhaven",      date: "2026-04-08", layer: "shelf",     rated: true,  rating: 5 },
    { id: "t5",  title: "IKEA KALLAX Shelf",      price: 35,  origPrice: null, img: "\uD83D\uDCDA",       cat: "Furniture",              seller: "Mike T.",          hood: "Barrhaven",      date: "2026-03-29", layer: "drop",      rated: true,  rating: 4 },
    { id: "t6",  title: "Winter Boots",           price: 25,  origPrice: 60,  img: "\uD83E\uDD7E",       cat: "Shoes & Footwear", seller: "Raj P.",           hood: "Barrhaven",      date: "2026-03-22", layer: "drop",      rated: true,  rating: 5 },
    { id: "t7",  title: "Cuisinart Coffee Maker", price: 20,  origPrice: 25,  img: "\u2615",              cat: "Appliances & Kitchen",   seller: "Sarah L.",         hood: "Barrhaven",      date: "2026-03-15", layer: "drop",      rated: true,  rating: 4 },
    { id: "t8",  title: "Standing Desk",          price: 140, origPrice: 175, img: "\uD83D\uDDA5\uFE0F",  cat: "Furniture",              seller: "David N.",         hood: "Barrhaven",      date: "2026-02-22", layer: "shelf",     rated: true,  rating: 5 },
    { id: "t9",  title: "Christmas Tree 7ft",     price: 40,  origPrice: 120, img: "\uD83C\uDF84",       cat: "Seasonal & Holiday Items",                  seller: "Linda M.",         hood: "Barrhaven",      date: "2025-12-14", layer: "drop",      rated: true,  rating: 5 },
    { id: "t10", title: "Snow Blower",            price: 95,  origPrice: 200, img: "\u2744\uFE0F",        cat: "Tools & Garden",         seller: "Paul F.",          hood: "Half Moon Bay",  date: "2025-11-22", layer: "drop",      rated: true,  rating: 4 },
  ];

  // With review state overlay
  const withReviews = transactions.map(t => ({
    ...t,
    rated: t.rated || reviews[t.id] != null,
    rating: reviews[t.id] != null ? reviews[t.id] : t.rating,
  }));

  const totalItems = withReviews.length;
  const totalSpent = withReviews.reduce((a, t) => a + t.price, 0);
  const totalSaved = withReviews.reduce((a, t) => a + (t.origPrice ? t.origPrice - t.price : 0), 0);
  const unratedCount = withReviews.filter(t => !t.rated).length;
  const co2Kg = Math.round(totalItems * 2.5);

  // Group by year > month, newest first
  const grouped = {};
  newestFirst(withReviews).forEach(t => {
    const d = new Date(t.date);
    const y = d.getFullYear();
    const m = d.toLocaleDateString("en-US", { month: "long" });
    if (!grouped[y]) grouped[y] = {};
    if (!grouped[y][m]) grouped[y][m] = [];
    grouped[y][m].push(t);
  });
  const years = Object.keys(grouped).map(Number).sort((a, b) => b - a);

  const stats = [
    { label: "Items bought", value: totalItems,          icon: ShoppingBag,  color: C.green,     bg: C.greenMist  },
    { label: "Total spent",  value: "$" + totalSpent,    icon: DollarSign,   color: C.amberDeep, bg: C.amberMist  },
    { label: "Total saved",  value: "$" + totalSaved,    icon: TrendingDown, color: C.greenDeep, bg: C.greenMist,  sub: "vs original" },
    // The buyer's rating from sellers (not the stars they gave sellers).
    { label: "Rating from sellers", value: ratingFromSellers ? ratingFromSellers.rating.toFixed(1) : "—", icon: Star, color: C.amberDeep, bg: C.amberMist,
      sub: ratingFromSellers ? (ratingFromSellers.count === 1 ? "1 rating" : ratingFromSellers.count + " ratings") : "No ratings yet" },
  ];

  // Saved first, then the row shows the rating. A refusal stays in the form
  // (ReviewForm shows it) with the stars and message kept. Demo rows (no real
  // claim id) skip the API.
  const submitReview = async (txId, rating, text) => {
    const isReal = accessToken && typeof txId === "string" && txId.length > 8 && !txId.startsWith("bc");
    if (isReal) await postBuyerReview(txId, accessToken, rating, text);
    setReviews(r => ({ ...r, [txId]: rating }));
    setReviewId(null);
  };

  function renderTxRow(tx) {
    const saved = tx.origPrice ? tx.origPrice - tx.price : 0;
    const isReviewing = reviewId === tx.id;

    // Desktop: right of the details. Phones: a full-width row under them,
    // price on the left and the review action on the right.
    const priceAndAction = (
      <div style={{ display: "flex", alignItems: "center", gap: __isMobile ? 12 : 18, flexShrink: 0, justifyContent: __isMobile ? "space-between" : undefined, flexWrap: __isMobile ? "wrap" : undefined }}>
        <div style={{ textAlign: __isMobile ? "left" : "right", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, justifyContent: __isMobile ? "flex-start" : "flex-end" }}>
            <span style={{ fontFamily: F.head, fontSize: __isMobile ? 22 : 27, fontWeight: 900, color: priceColor(tx.price, C.green), letterSpacing: "-0.02em" }}>{priceText(tx.price)}</span>
            {tx.origPrice && <span style={{ fontFamily: F.body, fontSize: 14, fontWeight: 600, color: C.ash, textDecoration: "line-through" }}>${tx.origPrice}</span>}
          </div>
          {saved > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, justifyContent: __isMobile ? "flex-start" : "flex-end", marginTop: 4 }}>
              <TrendingDown size={13} style={{ color: C.greenDeep }}/>
              <span style={{ fontFamily: F.head, fontSize: 13, fontWeight: 800, color: C.greenDeep }}>Saved ${saved}</span>
            </div>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: __isMobile ? 10 : 18 }}>
          {!tx.rated && !isReviewing && (
            <button onClick={() => setReviewId(tx.id)} style={{ minHeight: 44, padding: __isMobile ? "10px 16px" : "11px 18px", borderRadius: 999, border: "1.5px solid " + C.amber, background: C.paper, color: C.amberDeep, fontFamily: F.head, fontSize: __isMobile ? 14 : 15, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
              <Star size={16}/> Leave review
            </button>
          )}
          <ChevronRight aria-hidden="true" size={20} style={{ color: C.smoke, flexShrink: 0 }}/>
        </div>
      </div>
    );

    return (
      // A row inside the month card now, not a card of its own: no radius or
      // outer margin, and a hairline on top to separate it from whatever sits
      // above — the month header for the first row, the previous purchase for
      // the rest. The highlight flash moves from a ring to a tinted row with
      // a green edge, since a ring needs a gap around it to read.
      <article style={{ padding: __isMobile ? "14px 16px" : "16px 22px", background: highlightId === tx.id ? C.greenMist : "transparent", borderTop: "1px solid " + C.fawn, boxShadow: highlightId === tx.id ? "inset 3px 0 0 " + C.green : "none", transition: "box-shadow 200ms, background 200ms" }}>
        <div style={{ display: "flex", alignItems: __isMobile ? "flex-start" : "center", gap: __isMobile ? 14 : 18 }}>
          <HistoryThumb fallback={tx.img} layer={tx.layer} isMobile={__isMobile}/>
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Badge leads the line — the design puts the layer before the
                title rather than trailing it. */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6, flexWrap: "wrap" }}>
              <TypeBadge layer={tx.layer}/>
              <p style={{ fontFamily: F.head, fontSize: __isMobile ? 16 : 19, fontWeight: 800, color: C.ink, letterSpacing: "-0.015em" }}>{tx.title}</p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", fontFamily: F.body, fontSize: 13.5, fontWeight: 600, color: C.mink }}>
              <span style={{ display: "flex", alignItems: "center", gap: 5 }}><UserAvatar avatar={tx.sellerAvatar} name={tx.seller} size={20} decorative initialsBg={avatarBg(tx.seller)} fontFamily={F.head} fontSize={8}/> {tx.seller}</span>
              <span style={{ display: "flex", alignItems: "center", gap: 5 }}><MapPin size={13}/> {tx.hood}</span>
              <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Calendar size={13}/> {new Date(tx.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
            </div>
            {tx.rated && (
              <div role="img" aria-label={"You rated " + tx.rating + " out of 5"} style={{ display: "flex", gap: 3, marginTop: 8 }}>
                {[1,2,3,4,5].map(n => <Star key={n} size={15} aria-hidden="true" style={{ color: n <= tx.rating ? C.amber : C.fawn }} fill={n <= tx.rating ? C.amber : "none"} strokeWidth={n <= tx.rating ? 0 : 1.5}/>)}
              </div>
            )}
          </div>
          {/* Price, review action and chevron sit side by side on the right
              rather than stacked under the price. On phones that block took
              the row's width and left the title, seller and date a ~70px
              column, so there it moves to its own row under the details. */}
          {!__isMobile && priceAndAction}
        </div>
        {__isMobile && <div style={{ marginTop: 12 }}>{priceAndAction}</div>}
        {isReviewing && (
          <ReviewForm
            prompt={"How was your experience with " + tx.seller + "?"}
            onSubmit={(rating, text) => submitReview(tx.id, rating, text)}
            onCancel={() => setReviewId(null)}
          />
        )}
      </article>
    );
  }

  return (
    <>
      {/* No chip here — the four stat cards directly below already lead with
          "3 Items bought", so a "3 completed pickups" chip above them would
          be the same number twice. Matches the History shot. */}
      <PageBar onBack={onBack} title="Purchase history"/>

      {/* Stats grid */}
      <div style={{ display: "grid", gridTemplateColumns: __isMobile ? "repeat(2, minmax(0, 1fr))" : "repeat(4, 1fr)", gap: __isMobile ? 10 : 14, marginBottom: __isMobile ? 16 : 22 }}>
        {stats.map((s, i) => <StatTile key={i} stat={s} index={i}/>)}
      </div>

      {/* Unrated nudge */}
      {unratedCount > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, rowGap: 2, flexWrap: "wrap", padding: "12px 18px", borderRadius: 14, background: C.amberMist, border: "1px solid " + C.amber + "30", marginBottom: 22 }}>
          <Star size={16} style={{ color: C.amberDeep, flexShrink: 0 }}/>
          <p style={{ fontFamily: F.head, fontSize: 13, fontWeight: 800, color: C.amberDeep }}>{unratedCount} unrated purchase{unratedCount !== 1 ? "s" : ""}</p>
          <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 600, color: C.mink }}>Reviews help neighbours build trust.</p>
        </div>
      )}

      {/* Timeline grouped by month — one card per month, header on top and
          its purchases stacked under it with hairline dividers.

          The year used to get a header of its own ("2026", with a rule under
          it) above a row of uppercase month chips. The design folds the two
          into a single "October 2026" row, so the year loop stays only to
          keep newest-year-first ordering and draws nothing itself. Month
          collapse still works off the same `collapsed[monthKey]` state; the
          year-level collapse goes with its header. */}
      {years.map(year => Object.keys(grouped[year]).map(month => {
        const monthKey = year + "-" + month;
        const monthTxs = grouped[year][month];
        const monthSpent = monthTxs.reduce((a, t) => a + t.price, 0);
        const monthSaved = monthTxs.reduce((a, t) => a + (t.origPrice ? t.origPrice - t.price : 0), 0);
        const monthCollapsed = !!collapsed[monthKey];
        return (
          <MonthGroup
            key={monthKey}
            isMobile={__isMobile}
            title={month + " " + year}
            collapsed={monthCollapsed}
            onToggle={() => toggleCollapse(monthKey)}
            summary={<>
              <span>{monthTxs.length} item{monthTxs.length !== 1 ? "s" : ""}</span>
              <Dot/>
              <span>${monthSpent} spent</span>
              <Dot/>
              <span style={{ fontFamily: F.head, fontWeight: 800, color: C.greenDeep }}>${monthSaved} saved</span>
            </>}
          >
            {monthTxs.map((tx) => <Fragment key={tx.id}>{renderTxRow(tx)}</Fragment>)}
          </MonthGroup>
        );
      }))}

      {/* Community impact strip */}
      <div style={{ padding: "24px 28px", borderRadius: 22, background: "linear-gradient(135deg, " + C.ink + ", #3A3730)", position: "relative", overflow: "hidden", marginTop: 20 }}>
        <div style={{ position: "absolute", top: -40, right: -40, width: 140, height: 140, borderRadius: "50%", background: "rgba(255, 255, 255, 0.04)" }}/>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20, flexWrap: "wrap", position: "relative" }}>
          <div>
            <p style={{ fontFamily: F.head, fontSize: 16, fontWeight: 900, color: "#fff", marginBottom: 6 }}>Your community impact</p>
            <p style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: "rgba(255,255,255,0.7)", lineHeight: 1.55, maxWidth: 420 }}>
              You've kept <b style={{ color: C.amber }}>{totalItems} {totalItems === 1 ? "item" : "items"}</b> out of landfill and saved <b style={{ color: C.green }}>${totalSaved}</b> buying from neighbours.
            </p>
          </div>
          <div style={{ display: "flex", gap: 12, flexShrink: 0 }}>
            <div style={{ textAlign: "center", padding: "12px 18px", borderRadius: 14, background: "rgba(255,255,255,0.08)", minWidth: 100 }}>
              <Leaf size={18} style={{ color: C.green, marginBottom: 5 }}/>
              <p style={{ fontFamily: F.head, fontSize: 20, fontWeight: 900, color: "#fff" }}>{co2Kg}kg</p>
              <p style={{ fontFamily: F.body, fontSize: 10, fontWeight: 600, color: "rgba(255,255,255,0.5)", marginTop: 2 }}>CO2 avoided</p>
            </div>
            <div style={{ textAlign: "center", padding: "12px 18px", borderRadius: 14, background: "rgba(255,255,255,0.08)", minWidth: 100 }}>
              <Award size={18} style={{ color: C.amber, marginBottom: 5 }}/>
              <p style={{ fontFamily: F.head, fontSize: 20, fontWeight: 900, color: "#fff" }}>{totalItems}</p>
              <p style={{ fontFamily: F.body, fontSize: 10, fontWeight: 600, color: "rgba(255,255,255,0.5)", marginTop: 2 }}>Items rescued</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ============================================================
   SELL-WITH-AI CTA — shown at bottom of Discover in both states
   ============================================================ */
// Hidden until the AI selling agent launches. Flip to true to bring it back.
const SHOW_SELL_WITH_AI_CTA = false;

function SellWithAICta({ onSwitchRole }) {
  // Rolling messages that cycle every 3 seconds
  const messages = [
    { icon: "📸",  text: "Create listings from photos" },
    { icon: "💬",  text: "Answer buyer questions instantly" },
    { icon: "🤝",  text: "Negotiate offers automatically" },
    { icon: "🏷️",  text: "5 free listings every month" },
  ];
  const [msgIdx, setMsgIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setMsgIdx(i => (i + 1) % messages.length), 3000);
    return () => clearInterval(t);
  }, []);

  return (
    <section style={{ paddingTop: 44 }}>
      <div className="sell-ai-banner" style={{
        padding: "18px 26px", borderRadius: 20,
        background: "linear-gradient(110deg, " + C.aiMist + " 0%, #F7F3FF 25%, " + C.paper + " 55%, #FFF8F0 80%, " + C.aiMist + " 100%)",
        backgroundSize: "200% 100%",
        border: "1.5px solid " + C.ai + "25",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        gap: 20, flexWrap: "wrap",
        position: "relative", overflow: "hidden",
        animation: "aiShimmer 8s ease-in-out infinite",
      }}>
        {/* Decorative purple blur */}
        <div style={{ position: "absolute", top: -40, right: -40, width: 140, height: 140, borderRadius: "50%", background: C.ai + "12" }}/>
        <div style={{ position: "absolute", bottom: -50, left: 220, width: 120, height: 120, borderRadius: "50%", background: C.amber + "10" }}/>

        <div style={{ display: "flex", alignItems: "center", gap: 16, position: "relative", flex: 1, minWidth: 280 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 13,
            background: "linear-gradient(135deg, " + C.ai + ", #6D28D9)",
            display: "flex", alignItems: "center", justifyContent: "center",
            flexShrink: 0, boxShadow: "0 3px 10px " + C.ai + "35",
            animation: "sellAiPulse 2.5s ease-in-out infinite",
          }}>
            <Clock size={20} style={{ color: "#fff" }}/>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontFamily: F.head, fontSize: 16, fontWeight: 900, color: C.ink, letterSpacing: "-0.015em", marginBottom: 2 }}>Got stuff to sell?</p>
            <p style={{ fontFamily: F.body, fontSize: 12, fontWeight: 500, color: C.mink, lineHeight: 1.4, marginBottom: 3 }}>
              Let AI create your listings from photos and manage the sale process. <span style={{ color: C.ai, fontWeight: 700 }}>5 free/month.</span>
            </p>
            {/* Rolling messages ticker */}
            <div style={{ height: 18, overflow: "hidden", position: "relative" }}>
              {messages.map((m, i) => {
                const offset = i - msgIdx;
                const isActive = i === msgIdx;
                return (
                  <div key={i} style={{
                    position: "absolute",
                    top: 0, left: 0,
                    display: "flex", alignItems: "center", gap: 7,
                    transform: "translateY(" + (offset * 18) + "px)",
                    opacity: isActive ? 1 : 0,
                    transition: "transform 500ms cubic-bezier(0.4, 0, 0.2, 1), opacity 500ms",
                  }}>
                    <span style={{ fontSize: 13 }}>{m.icon}</span>
                    <span style={{ fontFamily: F.head, fontSize: 12, fontWeight: 800, color: C.ai, letterSpacing: "0.01em" }}>{m.text}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* "Sell with AI" CTA — de-activated until the AI agent ships. It used to
            flip the dashboard into seller mode; that handler is intentionally
            detached so the button can't be clicked while the feature is unbuilt.
            Re-enable by restoring the onSwitchRole onClick + dropping `disabled`. */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, position: "relative" }}>
          <button
            disabled
            aria-disabled="true"
            title="Sell with AI is coming soon"
            style={{
              display: "flex", alignItems: "center", gap: 8,
              padding: "13px 24px", borderRadius: 999, border: "none",
              background: C.smoke,
              color: C.mink,
              fontFamily: F.head, fontSize: 14, fontWeight: 800,
              cursor: "not-allowed",
              opacity: 0.7,
              position: "relative",
              whiteSpace: "nowrap",
              boxShadow: "none",
            }}
          >
            <Clock size={15}/> Sell with AI <ArrowRight size={15}/>
          </button>
          <span style={{
            fontFamily: F.head, fontSize: 9, fontWeight: 800,
            padding: "2px 8px", borderRadius: 999,
            background: C.ai + "18", color: C.ai,
            letterSpacing: "0.08em", textTransform: "uppercase",
            whiteSpace: "nowrap",
          }}>Coming soon</span>
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   BOTTOM REVEAL — Discover's closing reminder strip
   ============================================================ */
// Two parts:
//   - a slot at the very end of Discover, in normal flow and empty, sized to
//     the strip. It reserves the room the strip shows in, so the strip can
//     never land on the last cards, and its bottom edge is the sentinel.
//   - the strip itself, docked to the foot of the screen (above the bottom
//     nav on phones). It slides up into view once the sentinel is on screen,
//     i.e. the user has reached the end of Discover, and back down when they
//     scroll away. Docked, it sits in the empty space below the listings
//     rather than tight under them.
// The sentinel doesn't move with the strip, so the animation can't feed back
// into the observer. Reduced motion keeps the same show/hide, minus the
// transition (globals.css).
const BOTTOM_REVEAL_GAP = 24;            // strip to screen edge, desktop
const BOTTOM_REVEAL_GAP_MOBILE = 76;     // clears the ~60px bottom nav
function BottomReveal({ children }) {
  const { isMobile } = useViewport();
  const sentinel = useRef(null);
  const strip = useRef(null);
  const [inView, setInView] = useState(false);
  const [stripHeight, setStripHeight] = useState(0);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setStripHeight(Math.ceil(entry.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    // Count the end as reached only once the slot is clear of the bottom
    // nav (phones) or a little way up from the screen edge (desktop), so the
    // docked strip always lands in the empty slot area, never on a card.
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      rootMargin: isMobile ? "0px 0px -64px 0px" : `0px 0px -${BOTTOM_REVEAL_GAP + 16}px 0px`,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [isMobile]);

  const hidden = !inView;
  return (
    <section style={{ paddingTop: 18, paddingBottom: 12 }}>
      <div aria-hidden="true" style={{ height: stripHeight }}/>
      <div ref={sentinel} aria-hidden="true" style={{ height: 1, marginTop: -1 }}/>
      <div style={{
        position: "fixed", left: 0, right: 0, zIndex: 2, pointerEvents: "none",
        bottom: isMobile ? `calc(${BOTTOM_REVEAL_GAP_MOBILE}px + env(safe-area-inset-bottom, 0px))` : BOTTOM_REVEAL_GAP,
        display: "flex", justifyContent: "center", padding: "0 16px",
      }}>
        <div
          ref={strip}
          className="dy-footer-reveal"
          data-revealed={hidden ? "false" : "true"}
          aria-hidden={hidden ? "true" : "false"}
          inert={hidden || undefined}
          style={{ pointerEvents: hidden ? "none" : "auto" }}
        >
          {children}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   DISCOVER — Between Drops state
   ============================================================ */
function DiscoverPage({ savedIds, onToggleSave, onSelect, onClaimNow, state, reminded, onRemindMe, savedPreview, togglePreview, onSwitchRole, onPreviewItem, onSeeAllPreviews, claimedIds = new Set(), purchasedIds = new Set(), offeredIds = new Set(), itemsSource = null, itemsLoading = false, sneakPeekSource = null, currentUserId = null, answeredIds = new Set(), claimsByItem = new Map(), onOpenClaimThread = null }) {
  // A seller's own listings are part of the feed (see the fetch in
  // BuyerDashboard). This is what marks them so the card can drop its
  // buyer-side actions — null for the unauthed preview routes, where every
  // demo item carries sellerId: null and nothing matches.
  const isOwnItem = (i) => isOwnListing(i, currentUserId);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("All");
  const [hood, setHood] = useState("All");
  const [cond, setCond] = useState("All");
  const [sort, setSort] = useState("newest");
  const [panelOpen, setPanelOpen] = useState(false);

  // Neighbourhood options: only official Barrhaven names (lib/barrhaven.ts),
  // and only those with an item available right now (live, or queued for the
  // Drop; not claimed). Read off the UNFILTERED pool — deriving them from the
  // filtered list would delete every other option the moment one was picked.
  // A seller with no neighbourhood, or a legacy/unknown one ("Gloucester",
  // "Barrhaven" from before the picker), never adds an option; their items
  // still show under "Any". The chosen one stays listed while it's chosen,
  // even if its last item goes, so it can be seen and changed.
  const hoodPool = Array.isArray(itemsSource) ? itemsSource : allItems;
  const hoods = Array.from(new Set([
    ...hoodPool.filter(i => i.status !== "claimed").map(i => i.sellerHood),
    hood,
  ].filter(h => OFFICIAL_HOOD_NAMES.has(h)))).sort((a, b) => a.localeCompare(b, "en-CA"));

  // Unique-seller count for the AnticipationBand "X neighbours have items
  // lined up" line. Null when no source was passed (i.e. preview routes) so
  // AnticipationBand can keep its own demo fallback.
  // One entry per seller, keyed by id — two neighbours who share a name are
  // two people (and two avatars); the name is only a fallback key for demo
  // items without an id.
  const queuedSellers = Array.isArray(sneakPeekSource) ? uniqueSellers(sneakPeekSource) : null;
  const queuedSellerCount = queuedSellers ? queuedSellers.length : null;
  const dropOpenCountdown = useDropOpenCountdownString();

  // (WelcomeBand's "N items" headline used to be counted here off the loaded
  // feed, which is paginated. It now reads the server's figure, the same one
  // as the homepage's live card: see WelcomeBand.)

  // (The hero's backdrop used to be built here — a flattened list of the
  // feed's own listing photos, tiled across the band by HeroPhotoMosaic.
  // Both bands now carry a single packaged photograph instead, so there is
  // nothing to collect.)

  // Show the cardboard-box skeleton on the initial backend load — empty
  // network states should not look like "the marketplace is empty".
  if (itemsLoading) {
    return (
      <>
        {state === "between" && <AnticipationBand onRemindMe={onRemindMe} reminded={reminded} queuedCount={queuedSellerCount}/>}
        {state === "live" && <WelcomeBand/>}
        <FilterRail filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} cat={cat} setCat={setCat} hood={hood} setHood={setHood} cond={cond} setCond={setCond} sort={sort} setSort={setSort} panelOpen={panelOpen} setPanelOpen={setPanelOpen} state={state} hoods={hoods}/>
        <DiscoverSkeleton/>
      </>
    );
  }

  let items = Array.isArray(itemsSource) ? [...itemsSource] : [...allItems];

  // FILTER LOGIC — differs by state
  // During Live Drop: [Everything] includes drop + shelf items unified as one pool
  //                   No Shelf tab during Live
  // During Between:   [Everything] shows shelf items
  //                   [Shelf] filters to shelf only
  const isLive = state === "live";
  if (filter === "shelf" && !isLive) items = items.filter(i => i.layer === "shelf");

  if (cat !== "All") items = items.filter(i => matchesCategory(i.catValue || categoryValueFromLabel(i.cat), cat));
  if (hood !== "All") items = items.filter(i => i.sellerHood === hood);
  if (cond !== "All") items = items.filter(i => i.cond === cond);
  if (search) {
    const q = search.toLowerCase();
    items = items.filter(i => i.t.toLowerCase().includes(q) || i.cat.toLowerCase().includes(q) || i.seller.toLowerCase().includes(q));
  }
  if (sort === "priceLow")  items = [...items].sort((a, b) => a.p - b.p);
  if (sort === "priceHigh") items = [...items].sort((a, b) => b.p - a.p);
  if (sort === "nearest")   items = [...items].sort((a, b) => parseFloat(a.dist) - parseFloat(b.dist));

  const dropItems      = items.filter(i => i.layer === "drop");
  const shelfItems     = items.filter(i => i.layer === "shelf");

  // UNIFIED LIVE POOL: during Live Drop, all claimable items mix into one grid.
  // Shuffle deterministically by ID to avoid clumping by type.
  // Live unified pool — saved-from-peek items get sort priority (appear first)
  const liveUnifiedPool = isLive && filter === "all"
    ? [...dropItems, ...shelfItems].sort((a, b) => {
        const aPeek = a.fromPeek && savedPreview.has(a.id) ? 1 : 0;
        const bPeek = b.fromPeek && savedPreview.has(b.id) ? 1 : 0;
        if (aPeek !== bPeek) return bPeek - aPeek; // peek items first
        return (a.id * 7 % 13) - (b.id * 7 % 13);
      })
    : [];

  return (
    <>
      {state === "between" && <AnticipationBand onRemindMe={onRemindMe} reminded={reminded} queuedCount={queuedSellerCount}/>}
      {state === "live" && <WelcomeBand/>}

      <FilterRail filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} cat={cat} setCat={setCat} hood={hood} setHood={setHood} cond={cond} setCond={setCond} sort={sort} setSort={setSort} panelOpen={panelOpen} setPanelOpen={setPanelOpen} state={state} hoods={hoods}/>

      {/* Preview strip — only when Between Drops */}
      {state === "between" && filter === "all" && (
        <PreviewStrip savedPreview={savedPreview} togglePreview={togglePreview} onPreviewItem={onPreviewItem} onSeeAllPreviews={onSeeAllPreviews} sneakPeekSource={sneakPeekSource} currentUserId={currentUserId}/>
      )}

{/* LIVE DROP unified pool: drop + shelf items mixed together.
          Shelf items inherit Live Drop styling (no amber badge). */}
      {isLive && filter === "all" && liveUnifiedPool.length > 0 && (
        <>
          {(() => {
            const peekLiveCount = liveUnifiedPool.filter(i => i.fromPeek && savedPreview.has(i.id)).length;
            const subtitle = peekLiveCount > 0
              ? (peekLiveCount === 1
                  ? "1 item from your Sneak Peek is live and shown first. " + liveUnifiedPool.length + (liveUnifiedPool.length === 1 ? " item" : " items") + " total."
                  : peekLiveCount + " items from your Sneak Peek are live and shown first. " + liveUnifiedPool.length + (liveUnifiedPool.length === 1 ? " item" : " items") + " total.")
              : liveUnifiedPool.length + " item" + (liveUnifiedPool.length === 1 ? "" : "s") + " up for grabs. The window closes " + dropCloseDay() + " " + dropCloseHour() + " — claim before it closes.";
            return <SectionHeader eyebrow="Live Drop" eyebrowBg={C.green} title="Your neighbours right now" subtitle={subtitle} pulse={true}/>;
          })()}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
            {liveUnifiedPool.map((item, i) => (
              <ItemCard key={item.id} item={item} saved={savedIds.has(item.id)} onToggleSave={onToggleSave} onOpen={() => onSelect(toDetailItem(item))} onClaimNow={() => onClaimNow(toDetailItem(item))} index={i} liveMode={true} fromPeek={item.fromPeek && savedPreview.has(item.id)} claimedByMe={claimedIds.has(item.id)} purchasedByMe={purchasedIds.has(item.id)} offerPending={offeredIds.has(item.id)} myClaim={claimsByItem.get(item.id) || null} onOpenClaimThread={onOpenClaimThread} answerReady={answeredIds.has(item.id)} isOwn={isOwnItem(item)} onSwitchRole={onSwitchRole}/>
            ))}
          </div>
        </>
      )}

      {/* BETWEEN DROPS — unified "Available now" pool: Shelf + Dedicated items mixed together.
          Each type keeps its own badge (amber for Shelf, type colour for Dedicated). */}
      {!isLive && filter === "all" && shelfItems.length > 0 && (() => {
        const betweenPool = [...shelfItems].sort((a, b) => (a.id * 7 % 13) - (b.id * 7 % 13));
        return (
          <>
            <SectionHeader eyebrow="Available now" eyebrowBg={C.green} title="Don't wait for Saturday" titleStyle={REFRESHED_HEADING} subtitle={betweenPool.length + (betweenPool.length === 1 ? " item" : " items") + " you can grab today — Shelf items available for pickup anytime."} pulse={true}/>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
              {betweenPool.map((item, i) => (
                <ItemCard key={item.id} item={item} saved={savedIds.has(item.id)} onToggleSave={onToggleSave} onOpen={() => onSelect(toDetailItem(item))} onClaimNow={() => onClaimNow(toDetailItem(item))} index={i} fromPeek={item.fromPeek && savedPreview.has(item.id)} claimedByMe={claimedIds.has(item.id)} purchasedByMe={purchasedIds.has(item.id)} offerPending={offeredIds.has(item.id)} myClaim={claimsByItem.get(item.id) || null} onOpenClaimThread={onOpenClaimThread} answerReady={answeredIds.has(item.id)} isOwn={isOwnItem(item)} onSwitchRole={onSwitchRole}/>
              ))}
            </div>
          </>
        );
      })()}

      {/* BETWEEN DROPS, Shelf filter — Shelf items only */}
      {!isLive && filter === "shelf" && shelfItems.length > 0 && (
        <>
          <SectionHeader eyebrow="Available now" eyebrowBg={C.green} title="Don't wait for Saturday" titleStyle={REFRESHED_HEADING} subtitle={shelfItems.length + (shelfItems.length === 1 ? " item" : " items") + " ready to grab right now. Message the seller to arrange pickup."} pulse={true}/>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
            {shelfItems.map((item, i) => (
              <ItemCard key={item.id} item={item} saved={savedIds.has(item.id)} onToggleSave={onToggleSave} onOpen={() => onSelect(toDetailItem(item))} onClaimNow={() => onClaimNow(toDetailItem(item))} index={i} fromPeek={item.fromPeek && savedPreview.has(item.id)} claimedByMe={claimedIds.has(item.id)} purchasedByMe={purchasedIds.has(item.id)} offerPending={offeredIds.has(item.id)} myClaim={claimsByItem.get(item.id) || null} onOpenClaimThread={onOpenClaimThread} answerReady={answeredIds.has(item.id)} isOwn={isOwnItem(item)} onSwitchRole={onSwitchRole}/>
            ))}
          </div>
        </>
      )}

      {/* "No results" empty state — only shows when filters/search yield nothing.
          Skips the case where the unified pool is empty because the seller list
          itself is empty (that's covered by the standard between/live sections). */}
      {items.length === 0 && (
        <EmptyState
          illustration={<EmptySearchIllustration/>}
          title="No items match your filters"
          message={search ? "Try a broader search or clear the active filters." : "Try a different category, or clear filters to see everything."}
          cta="Clear filters"
          onCtaClick={() => { setSearch(""); setCat("All"); setHood("All"); setCond("All"); setFilter("all"); setSort("newest"); }}
          accent={C.green}
        />
      )}

      {/* Sell-with-AI CTA — the hero promotional surface, shown in both states */}
      {SHOW_SELL_WITH_AI_CTA && <SellWithAICta onSwitchRole={onSwitchRole}/>}

      {/* Quiet reminder row — only during Between Drops. No panel, no border, no gradient.
          The last thing on Discover; BottomReveal slides it up into place as the end of
          the page comes into view, signaling Saturday without competing for attention. */}
      {state === "between" && filter === "all" && (
        <BottomReveal>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <span style={{ position: "relative", display: "inline-flex", width: 8, height: 8 }}>
                <span style={{ position: "absolute", inset: 0, borderRadius: "50%", background: C.amber, opacity: 0.35, animation: "pulseAmber 2.2s ease-in-out infinite" }}/>
                <span style={{ position: "relative", width: 8, height: 8, borderRadius: "50%", background: C.amber }}/>
              </span>
              <span style={{ fontFamily: F.body, fontSize: 13, fontWeight: 500, color: C.mink }}>
                {dropOpenDay()}'s Drop opens in <b style={{ color: C.ink, fontWeight: 800 }}>{dropOpenCountdown || "..."}</b>
              </span>
            </span>
            <span style={{ color: C.smoke, fontSize: 12 }}>·</span>
            <button onClick={onRemindMe} aria-haspopup="dialog" style={{
              display: "inline-flex", alignItems: "center", gap: 5,
              padding: 0, border: "none", background: "none",
              fontFamily: F.head, fontSize: 13, fontWeight: 700,
              color: reminded ? C.amberDeep : C.amber,
              cursor: "pointer",
              textDecoration: "underline",
              textUnderlineOffset: 4,
              textDecorationColor: reminded ? C.amberDeep + "50" : C.amber + "50",
            }}>
              {reminded ? <><Check size={13}/> Reminders enabled</> : <><Bell size={13}/> Remind me Saturday</>}
            </button>
          </div>
        </BottomReveal>
      )}
    </>
  );
}

/* ============================================================
   SETTINGS — native-styled, mirrors the seller pattern but Profile-only.
   No subscription tab (buyers don't have a paid plan).
   ============================================================ */

/* The form helpers (BSF_*) are shared with the seller dashboard:
   components/settings/SettingsFields.tsx, imported at the top under these
   names. */

/* Header — the shared PageHeader, same as the seller's Settings and History. */
function BuyerSettingsHeader() {
  const { isMobile } = useViewport();
  return (
    <div className="fade-in" style={{ maxWidth: 1160, margin: "0 auto 14px" }}>
      <PageHeader icon={SettingsIcon} isMobile={isMobile} title="Profile" subtitle="Edit your name and manage your sign-in password."/>
    </div>
  );
}

/* Profile + password content. Two cards side-by-side. */
function BuyerProfileContent({ user, onSuccess }) {
  const { isMobile: __isMobile } = useViewport();
  const { refreshUser } = useAuth();

  // Profile info state
  const [firstName, setFirstName] = useState(user?.firstName || "");
  const [lastName, setLastName] = useState(user?.lastName || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSavedAt, setProfileSavedAt] = useState(null);

  // Password state
  const hasPassword = user?.hasPassword !== false;
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  // Each field reveals on its own — clicking one eye must not unmask the
  // other. Current password stays masked: it's an existing secret, not
  // something being composed here.
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSavedAt, setPwSavedAt] = useState(null);

  useEffect(() => {
    setFirstName(user?.firstName || "");
    setLastName(user?.lastName || "");
  }, [user?.firstName, user?.lastName]);

  const profileDirty =
    firstName.trim() !== (user?.firstName || "") ||
    lastName.trim() !== (user?.lastName || "");

  async function submitProfile(e) {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      setProfileError("First and last name are both required.");
      return;
    }
    setSavingProfile(true); setProfileError("");
    try {
      await apiRequest("/api/auth/me/profile", {
        method: "PATCH",
        body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim() }),
      });
      await refreshUser();
      setProfileSavedAt(Date.now());
      setTimeout(() => setProfileSavedAt(null), 2400);
      onSuccess && onSuccess("Profile updated successfully.");
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function submitPassword(e) {
    e.preventDefault();
    if (newPw.length < 8) { setPwError("Password must be at least 8 characters."); return; }
    if (newPw !== confirmPw) { setPwError("New password and confirmation do not match."); return; }
    if (hasPassword && !currentPw) { setPwError("Enter your current password."); return; }
    setSavingPw(true); setPwError("");
    try {
      const path = hasPassword ? "/api/auth/me/change-password" : "/api/auth/me/set-password";
      const body = hasPassword
        ? { currentPassword: currentPw, newPassword: newPw }
        : { newPassword: newPw };
      const data = await apiRequest(path, { method: "POST", body: JSON.stringify(body) });
      if (data && data.refreshToken) {
        localStorage.setItem("dy_refresh_token", data.refreshToken);
      }
      await refreshUser();
      setCurrentPw(""); setNewPw(""); setConfirmPw("");
      setPwSavedAt(Date.now());
      setTimeout(() => setPwSavedAt(null), 2400);
      onSuccess && onSuccess(hasPassword ? "Password updated successfully." : "Password set successfully.");
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setSavingPw(false);
    }
  }

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : "—";
  const roleLabel = user?.role
    ? (user.role.charAt(0) + user.role.slice(1).toLowerCase())
    : "—";

  return (
    <div style={{ maxWidth: 1160, margin: "0 auto", display: "grid", gridTemplateColumns: __isMobile ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", gap: 20 }}>
      {/* Profile picture — full width above the two cards. The preview's
          initials use the header's Drop colour so they match. */}
      <div style={{ gridColumn: "1 / -1" }}>
        <ProfilePictureSection initialsBg={computeDropState() === "live" ? C.green : C.amberDeep} onSuccess={onSuccess}/>
      </div>
      {/* Profile information */}
      <form onSubmit={submitProfile} style={{ background: C.paper, border: "1px solid " + C.fawn, borderRadius: 16, padding: 24, display: "flex", flexDirection: "column", gap: 18 }}>
        <h2 style={{ fontFamily: F.head, fontSize: 16, fontWeight: 800, color: C.ink, letterSpacing: "-0.01em" }}>Profile information</h2>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14 }}>
          <BSF_Field label="First name">
            <BSF_Input value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="First name" autoComplete="given-name" disabled={savingProfile}/>
          </BSF_Field>
          <BSF_Field label="Last name">
            <BSF_Input value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Last name" autoComplete="family-name" disabled={savingProfile}/>
          </BSF_Field>
        </div>

        <BSF_Field label="Email" helper="To change your email, contact info@dropyard.app.">
          <BSF_Input type="email" value={user?.email || ""} readOnly disabled style={{ background: C.sand, color: C.mink }}/>
        </BSF_Field>

        <div style={{ background: C.sand, border: "1px solid " + C.fawn, borderRadius: 12, padding: "12px 14px", display: "flex", flexWrap: "wrap", columnGap: 28, rowGap: 12 }}>
          <div>
            <p style={{ fontFamily: F.head, fontSize: 10, fontWeight: 800, color: C.ash, letterSpacing: "0.14em", textTransform: "uppercase" }}>Member since</p>
            <p style={{ fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.ink, marginTop: 2 }}>{memberSince}</p>
          </div>
          <div>
            <p style={{ fontFamily: F.head, fontSize: 10, fontWeight: 800, color: C.ash, letterSpacing: "0.14em", textTransform: "uppercase" }}>Role</p>
            <p style={{ fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.ink, marginTop: 2 }}>{roleLabel}</p>
          </div>
          <div>
            <p style={{ fontFamily: F.head, fontSize: 10, fontWeight: 800, color: C.ash, letterSpacing: "0.14em", textTransform: "uppercase" }}>Neighbourhood</p>
            <p style={{ fontFamily: F.head, fontSize: 13, fontWeight: 700, color: C.ink, marginTop: 2 }}>{user?.neighborhood || user?.zone || "—"}</p>
          </div>
        </div>

        {profileError && <BSF_ErrorBanner message={profileError}/>}

        <BSF_SaveRow
          savedLabel={profileSavedAt ? "Changes saved" : null}
          hint="Save when you're ready."
          blockedHint="Edit your name to save changes."
          disabled={!profileDirty || savingProfile}
          loading={savingProfile}
          label="Save changes"
        />
      </form>

      {/* Password */}
      <form onSubmit={submitPassword} style={{ background: C.paper, border: "1px solid " + C.fawn, borderRadius: 16, padding: 24, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <h2 style={{ fontFamily: F.head, fontSize: 16, fontWeight: 800, color: C.ink, letterSpacing: "-0.01em", flex: 1 }}>
            {hasPassword ? "Change password" : "Set a password"}
          </h2>
          {!hasPassword && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "3px 10px", borderRadius: 999, background: C.amberMist, color: C.amberDeep, fontFamily: F.head, fontSize: 10, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase" }}>
              <ShieldCheck size={10}/> Google only
            </span>
          )}
        </div>

        {hasPassword && (
          <BSF_Field label="Current password">
            <BSF_Input type="password" value={currentPw} onChange={e => setCurrentPw(e.target.value)} autoComplete="current-password" disabled={savingPw}/>
          </BSF_Field>
        )}

        <BSF_Field label="New password">
          <BSF_PasswordInput show={showNewPw} onToggleShow={() => setShowNewPw(v => !v)} value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" disabled={savingPw}/>
        </BSF_Field>

        <BSF_Field label="Confirm new password">
          <BSF_PasswordInput show={showConfirmPw} onToggleShow={() => setShowConfirmPw(v => !v)} value={confirmPw} onChange={e => setConfirmPw(e.target.value)} placeholder="Re-enter new password" autoComplete="new-password" disabled={savingPw}/>
        </BSF_Field>

        {pwError && <BSF_ErrorBanner message={pwError}/>}

        <BSF_SaveRow
          savedLabel={pwSavedAt ? (hasPassword ? "Password updated" : "Password set") : null}
          hint={hasPassword ? "Other devices will be signed out." : "Adds a password so you can sign in with email too."}
          blockedHint={hasPassword ? "Fill in all three fields to update." : "Fill in both fields to set a password."}
          disabled={savingPw || !newPw || !confirmPw || (hasPassword && !currentPw)}
          loading={savingPw}
          label={hasPassword ? "Update password" : "Set password"}
        />
      </form>

      {/* Address: the buyer's area (postal code, neighbourhood), or for an
          account that also sells, the pickup address too. Full width. */}
      <div style={{ gridColumn: "1 / -1" }}>
        <AddressSection user={user} seller={!!user?.sellerOnboardingDone} heading onSuccess={onSuccess} frameStyle={{ background: C.paper, border: "1px solid " + C.fawn, borderRadius: 16, padding: 24 }}/>
      </div>
    </div>
  );
}

function SettingsPage({ user }) {
  const { isMobile: __isMobile } = useViewport();
  const [toast, setToast] = useState(null);
  return (
    <div>
      <BSF_SuccessBanner message={toast} onClose={() => setToast(null)}/>
      <BuyerSettingsHeader/>
      <BuyerProfileContent user={user} onSuccess={setToast}/>
      {/* Notifications: Email / Text / Push per event (shared with the seller side).
          ?section=notifications (alert emails' footer) scrolls here; the
          margin clears the sticky header. */}
      <div id="notifications" style={{ marginTop: 20, scrollMarginTop: 88 }}><NotificationSettings side="buyer" onSuccess={setToast}/></div>
      <div style={{ marginTop: 20 }}><BlockedMembersSection onSuccess={setToast}/></div>
      <div style={{ marginTop: 20 }}><DeleteAccountSection/></div>
    </div>
  );
}

/* ============================================================
   MAIN APP
   ============================================================ */
// Top-level buyer tabs that are safe to restore from the URL on refresh.
// Anything driven by transient state (an open item, a modal) is deliberately
// absent — restoring those would land on a screen with no data behind it.
// "settings" too, so the public header's account menu can link straight to
// it (/buyer?mode=buyer&tab=settings), as it can to the seller's.
const BUYER_TABS = new Set(["discover", "saved", "claims", "messages", "history", "settings"]);

export default function DropYardBuyerDashboard({
  onSwitchRole = () => alert("In the full product, this switches to the seller dashboard."),
  user = null,
  onSignout = null,
  accessToken = null,
  // BUG-085 — item id from /buyer?item=<id>, set by the public share page's
  // CTA so a recipient lands on the exact listing instead of generic Discover.
  initialItemId = null,
  // Called once the deep link has been consumed, so the parent can strip the
  // query param and stop it re-firing on later renders.
  onInitialItemConsumed = null,
} = {}) {
  const { isMobile } = useViewport();

  // BUG-087 — the active tab lives in the URL (?tab=) so a refresh, a bookmark,
  // or browser Back doesn't dump the user back on Discover. Safe to read
  // `window` in the initializer: app/buyer/page.tsx gates the dashboards behind
  // a `mounted` flag, so this never runs during SSR.
  // Only top-level destinations are persisted — see the seller dashboard for
  // the equivalent list and why transient views are excluded.
  const [page, setPage] = useState(() => {
    if (typeof window === "undefined") return "discover";
    const params = new URLSearchParams(window.location.search);
    // A link naming a conversation lands in Messages whatever its tab says.
    if (params.get("conversation")) return "messages";
    const t = params.get("tab");
    return t && BUYER_TABS.has(t) ? t : "discover";
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (page === "discover") url.searchParams.delete("tab");
    else url.searchParams.set("tab", page);
    // replaceState, not pushState: tab changes shouldn't stack up history
    // entries that the Back button has to chew through one at a time.
    window.history.replaceState(null, "", url.pathname + url.search);
  }, [page]);
  // ?tab=settings&section=notifications, the footer link of every alert
  // email: bring the Notifications panel into view once it renders
  // (lib/hashScroll scrollWhenReady), then drop `section` from the URL so a
  // refresh or a later tab change doesn't scroll again. Read once at mount.
  const [openSection] = useState(() =>
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("section") : null);
  useEffect(() => {
    if (!openSection) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("section");
    window.history.replaceState(null, "", url.pathname + url.search);
  }, [openSection]);
  useEffect(() => {
    if (openSection === "notifications" && page === "settings") return scrollWhenReady("#notifications");
    // Only on arrival: leaving Settings and coming back starts at the top.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSection]);

  // BUG-057 — Sign-out confirmation. All "Sign out" entry points (UserMenu,
  // ItemDetail, MobileBottomNav etc.) go through onSignoutRequest which opens
  // this modal; only the modal's primary button actually calls onSignout.
  const [signoutOpen, setSignoutOpen] = useState(false);
  const onSignoutRequest = useCallback(() => setSignoutOpen(true), []);
  const confirmSignout = useCallback(() => {
    setSignoutOpen(false);
    if (typeof onSignout === "function") onSignout();
  }, [onSignout]);

  // ─── Live items from /api/items ───
  // Falls back to the static `allItems` demo array in unauthed preview mode so
  // /preview/buyer-dashboard keeps telling the design story. In wired mode, an
  // empty array + loading flag drives the DiscoverSkeleton.
  const [liveItems, setLiveItems] = useState(null);
  const [itemsLoading, setItemsLoading] = useState(!!accessToken);
  // Refetched whenever a claim changes (this buyer's action anywhere, a
  // seller's, a returning tab: lib/claimSync), so an item's status (LIVE →
  // CLAIMED → SOLD) and its claim badge never wait for a reload.
  const itemsClaimsVersion = useClaimsVersion();
  // And when the Drop opens or closes (bumped below, where the Drop schedule
  // is read): the feed is the live pool then, and the Sneak Peek empties.
  const [dropFlipTick, setDropFlipTick] = useState(0);
  // The skeleton is for the first load only; a background refetch keeps the
  // grid on screen.
  const itemsLoadedRef = useRef(false);
  useEffect(() => {
    if (!accessToken) { setLiveItems(null); setItemsLoading(false); itemsLoadedRef.current = false; return; }
    let cancelled = false;
    if (!itemsLoadedRef.current) setItemsLoading(true);
    // Discover has no pagination — it renders one grid of everything that's
    // claimable — so the feed has to be drained, not sampled. This called
    // GET /api/items with no params, which the backend serves as page 1 of
    // 20; with 28 live items the 8 oldest simply did not exist as far as any
    // buyer was concerned, while their sellers saw "Live in Drop" on them.
    // 100 is the backend's per-page cap; the loop covers the rest and stops
    // at 1000 items so a runaway catalogue can't hang the dashboard.
    const PAGE_SIZE = 100;
    const MAX_PAGES = 10;
    const fetchAllItems = async () => {
      const first = await apiRequest(`/api/items?limit=${PAGE_SIZE}`, { token: accessToken });
      const items = Array.isArray(first?.items) ? [...first.items] : [];
      const total = typeof first?.total === "number" ? first.total : items.length;
      const pages = Math.min(Math.ceil(total / PAGE_SIZE), MAX_PAGES);
      for (let p = 2; p <= pages; p++) {
        if (cancelled) break;
        const next = await apiRequest(`/api/items?limit=${PAGE_SIZE}&page=${p}`, { token: accessToken });
        if (Array.isArray(next?.items)) items.push(...next.items);
      }
      return { items };
    };
    fetchAllItems()
      .then(data => {
        if (cancelled) return;
        const list = Array.isArray(data?.items) ? data.items : [];
        // A seller's own listings stay IN the buyer feed. They used to be
        // filtered out here (BUG-050), which meant the one person who most
        // wanted to see how their item reads to a buyer couldn't — and left
        // them unable to tell a live listing from one that never published.
        // What they can't do is transact with themselves, and that's handled
        // where the actions are: ItemCard renders a "Your listing" card with
        // no claim CTA, ItemDetail swaps in the Seller-view switch, and the
        // backend refuses a self-claim either way.
        setLiveItems(list.map(adaptBuyerItem).filter(Boolean));
      })
      .catch(() => { if (!cancelled) setLiveItems([]); })
      .finally(() => { if (!cancelled) { setItemsLoading(false); itemsLoadedRef.current = true; } });
    return () => { cancelled = true; };
  }, [accessToken, itemsClaimsVersion, dropFlipTick]);
  const itemsForUI = Array.isArray(liveItems) ? liveItems : allItems;

  // Sneak peek — items queued for the upcoming Drop. Same fetch pattern as
  // liveItems above, but hits the dedicated /api/items/sneak-peek route so
  // it doesn't have to wait for PREVIEW phase. In standalone preview mode
  // (no accessToken) we fall back to the hardcoded `sneakPeekItems` demo
  // data so /preview/buyer-dashboard still has visible cards.
  const [sneakPeekFromApi, setSneakPeekFromApi] = useState(null);
  useEffect(() => {
    if (!accessToken) { setSneakPeekFromApi(null); return; }
    let cancelled = false;
    apiRequest("/api/items/sneak-peek", { token: accessToken })
      .then(data => {
        if (cancelled) return;
        const list = Array.isArray(data?.items) ? data.items : [];
        // Own queued items are shown here too, same reasoning as the main
        // feed above. Nothing on a Sneak Peek card transacts — it saves and
        // it previews — so a seller seeing their own item lined up for
        // Saturday is simply the truth about Saturday.
        //
        // Built on `adaptBuyerItem` rather than a hand-rolled subset. The old
        // adapter kept eight fields and threw the rest of the payload away —
        // including `photos`, which is why a Sneak Peek detail page showed a
        // single image however many the seller uploaded. It also made these
        // items structurally different from feed items, so a saved one could
        // not be rendered by ItemCard on the Saved page. Now they are ordinary
        // buyer items (status "preview", since they're DRAFT) with the two
        // peek-only extras layered on top.
        const adapted = list.map((api, i) => {
          const base = adaptBuyerItem(api);
          if (!base) return null;
          return {
            ...base,
            id:       base.id ?? ("api-peek-" + i),
            // Queued items aren't finally priced yet — the peek UI says
            // "around $X" and reads this rather than `p`.
            estPrice: api.originalPrice ?? api.price ?? 0,
            hood:     api.seller?.neighborhood || "Nearby",
            // /sneak-peek doesn't select the seller's coords, so there's no
            // distanceLabel to fall back from. Say "Nearby" rather than let
            // the adapter print a neighbourhood name under "Distance".
            dist:     api.distanceLabel || "Nearby",
          };
        }).filter(Boolean);
        setSneakPeekFromApi(adapted);
      })
      .catch(() => { if (!cancelled) setSneakPeekFromApi([]); });
    return () => { cancelled = true; };
    // itemsClaimsVersion: a block or unblock (lib/blocks.ts) changes whose
    // queued items you see, as it does the feed above.
  }, [accessToken, dropFlipTick, itemsClaimsVersion]);
  // For authed users, only show real API data — even if it's empty. The
  // hardcoded `sneakPeekItems` array is reserved for /preview/buyer-dashboard
  // (where there's no token) so real users never see fake content.
  const sneakPeekForUI = accessToken
    ? (Array.isArray(sneakPeekFromApi) ? sneakPeekFromApi : [])
    : sneakPeekItems;
  const [viewingItem, setViewingItem] = useState(null);
  // { id, name } of the seller profile on screen: keyed by user id (two
  // neighbours can share a display name).
  const [viewingSeller, setViewingSeller] = useState(null);
  // The item detail a seller profile was opened FROM, so Back returns there
  // instead of dropping the buyer out to Discover. "View profile" has to
  // clear `viewingItem` (it outranks the profile — see BUG-080), which
  // otherwise loses the only record of where the buyer came from.
  // Null when the profile was reached some other way.
  const [sellerBackItem, setSellerBackItem] = useState(null);

  // BUG-085 — consume the ?item=<id> deep link set by the public share page.
  // Fetched individually rather than looked up in the feed: the feed only
  // carries LIVE items for the current phase, so a shared item is frequently
  // absent from it. A bad or removed id just leaves the buyer on
  // Discover — a shared link outliving its item is normal, not an error.
  // NO cancelled-flag here, deliberately. This effect used to set one in a
  // cleanup, and under React StrictMode (on by default in dev) that made the
  // deep link a no-op for anyone ALREADY signed in: the double-invoke ran the
  // effect, cleaned it up — flipping `cancelled` — then bailed on the second
  // pass at the ref check, so the one in-flight response was discarded and the
  // item never opened. It worked signed-out only because the token arrives
  // after mount, and that later re-run isn't double-invoked.
  // `consumedItemRef` is what guarantees a single fetch per id, so the flag
  // was redundant as well as harmful; a resolve after unmount is a no-op.
  const consumedItemRef = useRef(null);
  // Open a listing by id (the ?item= link, and bell entries such as "Seller
  // replied to your question"). A removed or invalid id stays where it is.
  const openItemById = useCallback((itemId) => {
    if (!itemId || !accessToken) return Promise.resolve();
    return apiRequest(`/api/items/${encodeURIComponent(itemId)}`, { token: accessToken })
      .then((r) => {
        if (!r?.item) return;
        const ui = adaptBuyerItem(r.item);
        if (!ui) return;
        setPage("discover");
        setViewingItem(toDetailItem(ui));
      })
      .catch(() => { /* removed / invalid id — stay put */ });
  }, [accessToken]);
  useEffect(() => {
    if (!initialItemId || !accessToken) return;
    if (consumedItemRef.current === initialItemId) return; // once per id
    consumedItemRef.current = initialItemId;
    openItemById(initialItemId)
      .finally(() => { if (onInitialItemConsumed) onInitialItemConsumed(); });
  }, [initialItemId, accessToken, onInitialItemConsumed, openItemById]);
  // Watchlist — demo set populates /preview/buyer-dashboard so the cards
  // look interactive; real users start with an empty Set and hydrate from
  // /api/watchlist so the topbar Saved badge doesn't briefly show "6" of
  // fake demo items before the fetch lands.
  const [savedIds, setSavedIds] = useState(() => accessToken ? new Set() : new Set([1, 6, 13, 9, 4, 20]));
  // Full watchlist items in adapted UI shape. SavedPage renders directly
  // from this — NOT from `itemsForUI` filtered by savedIds. The old approach
  // hid saved items that were SOLD or owned by the user (after BUG-050's
  // self-filter removed them from the buyer feed), making the Saved badge
  // count diverge from what was actually shown on the Saved page.
  const [savedItems, setSavedItems] = useState([]);
  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    apiRequest("/api/watchlist", { token: accessToken })
      .then((data) => {
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setSavedIds(new Set(items.map((i) => i.id)));
        setSavedItems(items.map(adaptBuyerItem).filter(Boolean));
      })
      .catch(() => {
        // Real-user network blip — keep the empty set rather than fake data.
        if (!cancelled) { setSavedIds(new Set()); setSavedItems([]); }
      });
    return () => { cancelled = true; };
    // Refetches with the Discover feed (the shared claims version) so SOLD
    // items the buyer had saved get refreshed with current state too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, itemsClaimsVersion]);
  // The header's Saved badge: saved items still available (live, on the
  // Shelf or queued), by lib/savedCount.ts, the phone app's rule too. Sold,
  // taken down, removed and reserved items stay on the Saved page but aren't
  // counted, and drop out when the watchlist refetches (the claims sync
  // above). An item just saved from somewhere `savedItems` doesn't hold yet
  // counts: only an available item can be saved. The token-less preview
  // counts its demo set.
  const savedCount = useMemo(() => {
    if (!accessToken) return savedIds.size;
    const known = new Map(savedItems.map((it) => [it.id, it]));
    let n = 0;
    for (const id of savedIds) {
      const it = known.get(id);
      if (!it || !it.raw || isSavedAvailable(it.raw)) n++;
    }
    return n;
  }, [accessToken, savedIds, savedItems]);
  // Sneak Peek "save for Saturday" — demo-only state now. For a signed-in
  // buyer the peek heart writes to the real watchlist (see `peekSaved` /
  // `peekToggle` below); this Set exists purely so /preview/buyer-dashboard,
  // which has no token and no server, still demonstrates the interaction.
  const [savedPreview, setSavedPreview] = useState(() => accessToken ? new Set() : new Set([101, 104]));
  const [viewingPreview, setViewingPreview] = useState(null); // sneak peek item being previewed
  const [showSneakList, setShowSneakList] = useState(false); // full sneak peek list page
  // Drop reminders. The server's answer (GET/PUT/DELETE /api/drop-reminders)
  // is the only state: both "Remind me" controls read `reminded` from it, so
  // a change made through either one shows on the other at once, and a
  // refresh or a new sign-in restores it. This used to be a local flag that
  // only flipped the labels and showed a toast — nothing was saved or sent.
  const [reminderView, setReminderView] = useState(null);
  const [reminderOpen, setReminderOpen] = useState(false);
  const reminded = !!reminderView?.reminder?.enabled;
  useEffect(() => {
    if (!accessToken) { setReminderView(null); return; }
    let cancelled = false;
    apiRequest("/api/drop-reminders", { token: accessToken })
      .then((data) => { if (!cancelled) setReminderView(data); })
      .catch(() => { /* buttons stay at "Remind me"; the modal retries on open */ });
    return () => { cancelled = true; };
  }, [accessToken]);
  const [toast, setToast] = useState(null);
  // Drop state ("live" | "between") comes from the same schedule the homepage
  // and the Discover hero use (useDropSchedule): the backend's Drop record
  // (liveStart / closedStart, corrected for this device's clock skew),
  // evaluated on the shared one-second clock. So the whole dashboard — the
  // header's bell, Switch pill and active tab included — flips at the second
  // the Drop opens or closes, together with the hero. It used to re-check the
  // browser clock every 60 seconds, so the theme could lag the hero by up to
  // a minute. Until the record arrives (or if it can't be read) the local
  // Saturday 8 AM–Sunday 7 PM Toronto calculation stands in.
  //
  // `?simulate=<ISO>` (dev builds only) uses the local calculation on a
  // simulated clock that runs, so the switch can be watched happen.
  const dropSchedule = useDropSchedule();
  // The page's clock when claims are read (?simulate= in development): what
  // makes a saved pickup "today" on the Claims tab.
  const claimsNowRef = useRef(dropSchedule.now);
  claimsNowRef.current = dropSchedule.now;
  const dropState = dropSchedule.status === "LIVE" ? "live" : "between";
  // The same clock for every card's and item page's badge (DropClockContext).
  const dropClockMs = dropSchedule.now.getTime();
  const dropClockValue = useMemo(() => ({ nowMs: dropClockMs, dropIsLive: dropState === "live" }), [dropClockMs, dropState]);
  // The Drop opened or closed while the page was open: fetch the feed and
  // the Sneak Peek again (the backend promotes queued items as it serves
  // them), so the grid matches the badges without a reload.
  const lastDropStateRef = useRef(dropState);
  useEffect(() => {
    if (lastDropStateRef.current === dropState) return;
    lastDropStateRef.current = dropState;
    setDropFlipTick((t) => t + 1);
  }, [dropState]);
  // A Sneak Peek item open when its Drop opens becomes the claimable item
  // page there and then (lib/dropPlacement.ts), and the Sneak Peek list,
  // which only lists queued items, gives way to the live feed.
  // Only API items: the demo Sneak Peek carries no placement to go by.
  const previewOpened = !!viewingPreview?.dropPlacement && placementAt(viewingPreview, dropClockMs, dropState === "live") !== "queued";
  useEffect(() => {
    if (!previewOpened) return;
    setViewingItem(toDetailItem(viewingPreview));
    setViewingPreview(null);
  }, [previewOpened, viewingPreview]);
  useEffect(() => {
    if (dropState === "live") setShowSneakList(false);
  }, [dropState]);
  const [claimItem, setClaimItem] = useState(null); // direct-from-card claim modal target

  // Demo claims reserved for /preview/buyer-dashboard (no accessToken). Real
  // users start with an empty list and populate from /api/claims/mine; this
  // avoids showing fake "Kids Bicycle / Solid Oak Table / Cuisinart Coffee
  // Maker" stat counts in the Claims tab before the fetch finishes \u2014 and
  // permanently if the network fails.
  const DEMO_CLAIMS = [
    { id:"bc1", itemId: 1,  e:"\u{1F6B2}", t:"Kids Bicycle - 16 inch",    price:30,  seller:"Tom R.",  status:"pickup-overdue",   date:"Today",     time:"10:00 AM", channel:"drop",     isPastDue:true, autoCancelsIn:"1h 47m", paymentMethod:"cash"      },
    { id:"bc2", itemId: 13, e:"\u{1FAB5}", t:"Solid Oak Dining Table",    price:350, seller:"Jane D.", status:"pickup-scheduled", date:"Sat, Apr 25", time:"2:00 PM", channel:"drop",     paymentMethod:"etransfer" },
    { id:"bc3", itemId: 9,  e:"\u2615",     t:"Cuisinart Coffee Maker",     price:15,  seller:"Sarah L.", status:"offer-pending",    date:null,         time:null,      channel:"drop", counterAmount:20,  paymentMethod:"either"    },
  ];
  const [claims, setClaims] = useState(accessToken ? [] : DEMO_CLAIMS);
  // itemId → the thread of my claim in play on it (lib/claimThreads.ts).
  const [claimThreads, setClaimThreads] = useState(() => new Map());

  // \u2500\u2500\u2500 Buyer's claims from /api/claims/mine \u2500\u2500\u2500
  // Active claims drive ClaimsPage; PICKED_UP rows drive HistoryPage (separate
  // fetch below). Adapter maps backend status -> UI status the existing
  // rendering already speaks ("pickup-scheduled", "offer-pending", etc.).
  // Follows the shared claims version (lib/claimSync): a counter sent from
  // the Messages banner, a withdrawal on an item page, the seller accepting,
  // all refetch this list at once; the poll runs while a claim is open.
  const [completedClaimsTotal, setCompletedClaimsTotal] = useState(null);
  // Nav badges count open claims only — a receipt-confirmed one is done.
  const activeClaimsCount = claims.filter((c) => c.status !== "completed").length;
  const claimsVersion = useClaimsVersion({ active: claims.length > 0 });
  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    apiRequest("/api/claims/mine", { token: accessToken, dedupe: true })
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.claims) ? data.claims : [];
        // BUG-055 — new lifecycle statuses. Active claims (shown on Claims
        // tab) are PROPOSED + ACCEPTED + WAITLISTED. Terminal statuses
        // (PICKED_UP for History tab; DECLINED/CANCELLED/EXPIRED hidden) drop
        // out here.
        const active = list
          .filter((c) => c.status === "PROPOSED" || c.status === "ACCEPTED" || c.status === "WAITLISTED")
          .map((c) => adaptBuyerClaim(c, claimsNowRef.current)).filter(Boolean);
        setClaims(active);
        // Every status, not just the active ones: a picked-up item keeps
        // its envelope (lib/claimThreads.ts).
        setClaimThreads(claimThreadsByItem(list));
        setCompletedClaimsTotal(list.filter((c) => c.status === "PICKED_UP").length);
      })
      .catch(() => {
        // On a real-user network blip, prefer an empty list over fake data \u2014
        // the stat counts on ClaimsPage will read 0/0/0 instead of 1/1/1,
        // which is honest. The next claims refresh (or remount) retries.
        if (!cancelled) setClaims([]);
      });
    return () => { cancelled = true; };
  }, [accessToken, claimsVersion]);

  // ─── Conversation inbox ───
  // The list, and the message:new / conversation:read / claim listeners that
  // keep it live, belong to NotificationsProvider (context/
  // NotificationsContext), which serves both sides of the account so a
  // message for the seller side still counts while this dashboard is open.
  // This is the buyer slice of it, adapted for MessagesPage; setConvList
  // writes back, so a thread read or archived here moves the badges at once.
  // Demo data seeds /preview/buyer-dashboard (no provider, no accessToken).
  const [convList, setConvList] = useRoleConversations("buyer", adaptBuyerConversation, accessToken ? [] : DEMO_BUYER_CONVERSATIONS);
  const inbox = useNotifications();

  // Imperative inbox refresh, for anything that needs the list current RIGHT
  // NOW rather than whenever the next socket event lands. Keeps the previous
  // list on a transient failure.
  const refreshInbox = inbox?.refreshConversations;
  const refreshConvList = useCallback(
    () => (refreshInbox ? refreshInbox() : Promise.resolve()),
    [refreshInbox],
  );

  // ─── Don't make the inbox depend on the socket being alive ───
  // The conversation list used to refresh ONLY on socket pushes (message:new /
  // claim:new) or a full page load. So whenever the websocket was down — dev
  // server restart, laptop waking up, a network blip, a handshake that failed
  // on an expired token — sending an offer and tapping "View in Messages"
  // landed on an empty inbox that stayed empty until the user hit refresh.
  //
  // Two cheap safety nets below. Both are no-ops when realtime is healthy
  // (the list is already current, so the refetch just re-renders the same
  // rows), and both remove the manual refresh when it isn't.

  // 1. Entering the Messages tab always pulls a fresh list. This covers every
  //    route in: the "View in Messages" CTA on the offer-sent screen, the top
  //    bar, the mobile bottom nav, and the Claims-tab "Message seller" button.
  useEffect(() => {
    if (page !== "messages") return;
    refreshConvList();
  }, [page, refreshConvList]);

  // 2. On socket reconnect, and 3. straight after a claim/offer the buyer
  //    makes: both are handled by the shared claims version now
  //    (lib/claimSync). apiRequest signals the POST's success, and the items
  //    feed, the Claims tab and the inbox (NotificationsProvider) all
  //    refetch from it, socket or no socket.
  const handleClaimCreated = useCallback(() => {}, []);

  // Count of conversations with at least one unread message. Drives the
  // notification badge on TopBar + MobileBottomNav.
  const messagesUnreadCount = useMemo(
    () => convList.filter((c) => (c.unreadCount || 0) > 0).length,
    [convList],
  );

  // "Offer accepted!" used to be a toast of its own here, keyed on a CLAIM
  // message that only the retired in-chat offer routes ever posted. It's now
  // one of the shared toasts (components/notifications/NotificationToasts,
  // a buyer's CLAIM_ACCEPTED), shown once whichever dashboard is open.

  // Derive sets of itemIds that the current buyer has either claimed (active)
  // or already picked up. Threads into ItemCard so cards show the right overlay
  // ("YOU CLAIMED THIS" / "PICKED UP") whenever the same item appears in
  // Discover or Saved.
  // This buyer's open claim per item, read through myClaimState — the one
  // thing both the cards and the item page go by. `claims` refetches on the
  // claim:new / claim:updated socket events, so a seller's accept, counter
  // or decline reaches both without a reload.
  const myClaimByItem = useMemo(() => {
    const byItem = new Map();
    for (const c of claims) if (c.itemId != null && myClaimState(c)) byItem.set(c.itemId, c);
    return byItem;
  }, [claims]);
  // Accepted claims: the card's "Item claimed" / "Pickup pending" state.
  const claimedIds = useMemo(() => {
    const live = new Set();
    for (const [itemId, c] of myClaimByItem) if (myClaimState(c) === "accepted") live.add(itemId);
    return live;
  }, [myClaimByItem]);
  // Claims the seller hasn't settled (mine waiting, or their counter): the
  // "Claim pending" / "Seller countered" badge. Such a claim doesn't hold the
  // item; it stays listed and claimable for every other neighbour.
  const offeredIds = useMemo(() => {
    const pending = new Set();
    for (const [itemId, c] of myClaimByItem) if (myClaimState(c) !== "accepted") pending.add(itemId);
    return pending;
  }, [myClaimByItem]);
  const purchasedIds = useMemo(() => {
    const done = new Set();
    for (const c of claims) {
      if (c.itemId != null && (c.status === "picked-up" || c.status === "completed")) done.add(c.itemId);
    }
    return done;
  }, [claims]);

  // ─── Questions this buyer asked, and which answers are still unread ──────
  // The seller's reply lands on the public item page. Nothing pointed the
  // buyer back at it, so the only way to find out was to reopen the listing
  // and read the thread again. These drive an envelope badge on the item's
  // card, which is where the buyer actually is.
  const [myQuestions, setMyQuestions] = useState([]);
  const [questionsTick, setQuestionsTick] = useState(0);
  const [seenAnswers, setSeenAnswers] = useState({});
  useSocketEvent("question:answered", () => setQuestionsTick((t) => t + 1));
  // localStorage isn't available during SSR, so seed after mount.
  useEffect(() => { setSeenAnswers(readSeenAnswers()); }, []);
  useEffect(() => {
    if (!accessToken) { setMyQuestions([]); return; }
    let cancelled = false;
    apiRequest("/api/questions/mine", { token: accessToken })
      .then((data) => {
        if (cancelled) return;
        setMyQuestions(Array.isArray(data?.questions) ? data.questions : []);
      })
      .catch(() => { if (!cancelled) setMyQuestions([]); });
    return () => { cancelled = true; };
  }, [accessToken, questionsTick]);

  const answeredIds = useMemo(() => {
    const waiting = new Set();
    for (const q of myQuestions) {
      if (!q.answer || !q.itemId) continue;
      if (seenAnswers[q.id] === answerStamp(q)) continue;
      waiting.add(q.itemId);
    }
    return waiting;
  }, [myQuestions, seenAnswers]);

  // Opening the item is reading the answer — that's where the Q&A renders.
  // Driven off `viewingItem` at the root rather than a callback threaded into
  // ItemDetail, because every route into the detail view (card, deep link,
  // watchlist, seller profile) goes through this one piece of state.
  const markAnswersSeen = useCallback((itemId) => {
    if (!itemId) return;
    setSeenAnswers((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const q of myQuestions) {
        if (q.itemId !== itemId || !q.answer) continue;
        const stamp = answerStamp(q);
        if (next[q.id] !== stamp) { next[q.id] = stamp; changed = true; }
      }
      if (!changed) return prev;
      writeSeenAnswers(next);
      return next;
    });
  }, [myQuestions]);
  useEffect(() => {
    if (viewingItem?.id) markAnswersSeen(viewingItem.id);
  }, [viewingItem?.id, markAnswersSeen]);

  // Optimistic toggle: flip the local Set immediately so the heart animates,
  // then POST/DELETE in the background. Roll back on failure. Skip the network
  // call entirely for demo-only ids (numbers from the static `allItems` array)
  // since those don't exist on the server. Also keeps `savedItems` (the
  // SavedPage source) in sync so the page reflects toggles instantly.
  // Everything the user can save from, in one pool: the Discover feed plus
  // the Sneak Peek strip. Peek items are queued (DRAFT) so they never appear
  // in /api/items, and leaving them out meant a peek save flipped the heart
  // but put nothing on the Saved page until the next watchlist refetch.
  const savableItem = (id) => {
    const feed = Array.isArray(itemsForUI) ? itemsForUI : [];
    const peek = Array.isArray(sneakPeekForUI) ? sneakPeekForUI : [];
    return feed.find(it => it.id === id) || peek.find(it => it.id === id);
  };
  const toggleSave = async (id) => {
    const wasSaved = savedIds.has(id);
    setSavedIds(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    // Keep savedItems aligned. Unsave → remove. Save → look up the full
    // item and append (so SavedPage shows it instantly without waiting for
    // a watchlist refetch).
    if (wasSaved) {
      setSavedItems(prev => prev.filter(it => it.id !== id));
    } else {
      const found = savableItem(id);
      if (found) setSavedItems(prev => prev.some(it => it.id === id) ? prev : [found, ...prev]);
    }
    if (!accessToken) return;
    if (typeof id === "number") return; // demo items
    try {
      await apiRequest("/api/watchlist/" + encodeURIComponent(id), {
        method: wasSaved ? "DELETE" : "POST",
        token:  accessToken,
      });
    } catch {
      // Rollback both savedIds and savedItems on failure.
      setSavedIds(prev => { const n = new Set(prev); if (wasSaved) n.add(id); else n.delete(id); return n; });
      if (wasSaved) {
        const found = savableItem(id);
        if (found) setSavedItems(prev => prev.some(it => it.id === id) ? prev : [found, ...prev]);
      } else {
        setSavedItems(prev => prev.filter(it => it.id !== id));
      }
    }
  };
  const togglePreview = (i) => setSavedPreview(prev => { const n = new Set(prev); if (n.has(i)) n.delete(i); else n.add(i); return n; });

  // The Sneak Peek heart used to flip `savedPreview`, a Set that lived only
  // in this component: the save never reached /api/watchlist, so it was
  // missing from the Saved tab and gone on the next page load — the amber
  // ring on the card with it. A queued item is an ordinary watchlist row
  // (the backend takes any item id, whatever its status), so for a signed-in
  // buyer the peek heart is now the same save as everywhere else, and the
  // Saved tab lists it with its "Sneak Peek / Opens Saturday" card. The
  // local Set stays behind for the token-less preview route.
  const peekSaved  = accessToken ? savedIds   : savedPreview;
  const peekToggle = accessToken ? toggleSave : togglePreview;
  const handleRemindMe = () => {
    setReminderOpen(true);
    // Fresh copy on open, in case it changed in another tab or device.
    if (accessToken) apiRequest("/api/drop-reminders", { token: accessToken }).then(setReminderView).catch(() => {});
  };

  const handleClaimComplete = async (item, slot, realClaim = null) => {
    const parts = slot ? slot.split(" ") : [];
    const day = parts.slice(0, -1).join(" ") || "TBD";
    const time = parts[parts.length - 1] || "TBD";
    // Use the real backend claim id when ClaimModal has already POSTed.
    // Demo flows synthesize a "bc-" id that adaptBuyerClaim recognises.
    const insertId = realClaim?.id || ("bc-" + Date.now());
    // BUG-055 — adapt the real backend claim so price/status/buyerConfirmedReceipt
    // map correctly. Falls back to the optimistic shape for demo flows.
    const insertedClaim = realClaim
      ? (adaptBuyerClaim(realClaim, claimsNowRef.current) || {})
      : { id: insertId, itemId: item.id, e: item.img, t: item.title, price: item.price, seller: item.seller.name, status: "offer-pending", date: day, time: time, channel: item.layer };
    // Upsert, not prepend. ClaimModal does two things after its POST returns
    // 201: the shared claims version moves (refetching /api/claims/mine,
    // already containing the new claim) and onConfirm is called,
    // which lands here. A blind prepend then added a second copy under the
    // same backend id — React's "two children with the same key" — until the
    // next refetch happened to replace the array. The socket's claim:new
    // bumps the same tick, so the race had two ways to fire.
    setClaims(prev => [insertedClaim, ...prev.filter(c => c.id !== insertedClaim.id)]);
    // Discover refetches on its own: the claim's POST already moved the
    // shared claims version (lib/claimSync).
  };

  // Cross-view linking — `highlightId` flashes a row in Claims or History when
  // you land on it from another page (e.g. tapping "Open thread" from a claim
  // makes Messages auto-select that thread; returning later highlights the
  // originating row so you don't lose context). `openThread` names the
  // thread MessagesPage should open (see below).
  const [highlightId, setHighlightId] = useState(null);
  // What MessagesPage should open: { conversationId } | { itemId, title } |
  // { title }. Seeded from a ?conversation=<id> link.
  const [openThread, setOpenThread] = useState(conversationFromUrl);
  // A request only means something on Messages: leaving it drops one that
  // hasn't opened yet (MessagesPage drops it itself once it has). Adjusted
  // during render, React's pattern for state that follows other state.
  const [openThreadPage, setOpenThreadPage] = useState(page);
  if (openThreadPage !== page) {
    setOpenThreadPage(page);
    if (openThreadPage === "messages" && openThread) setOpenThread(null);
  }
  // The conversation that belongs to one of my claims (the card's counter
  // CTA and the item page's "View in Messages").
  const openClaimThread = (claim) => {
    if (!claim) return;
    const conversationId = claim.raw?.conversationId || null;
    setViewingItem(null); setViewingSeller(null); setSellerBackItem(null);
    setOpenThread(conversationId ? { conversationId } : { itemId: claim.itemId, title: claim.t });
    setPage("messages");
  };
  // The cards' envelope and the item page's Messages link (ClaimThreadsContext):
  // which items have a claim thread, its unread state from the inbox already
  // loaded, and opening it in-app.
  const openThreadById = useCallback((conversationId) => {
    if (!conversationId) return;
    setViewingItem(null); setViewingSeller(null); setSellerBackItem(null);
    setOpenThread({ conversationId });
    setPage("messages");
  }, []);
  const claimThreadsValue = useMemo(() => {
    const unreadById = new Map(convList.map((c) => [c.id, (c.unreadCount || 0) > 0]));
    return {
      threadFor: (itemId) => {
        const t = claimThreads.get(itemId);
        return t ? { conversationId: t.conversationId, unread: unreadById.get(t.conversationId) === true } : null;
      },
      open: openThreadById,
    };
  }, [claimThreads, convList, openThreadById]);
  const openMessageThread = (itemTitle, alsoHighlightClaimId = null) => {
    setOpenThread({ title: itemTitle });
    if (alsoHighlightClaimId) setHighlightId(alsoHighlightClaimId);
    setPage("messages");
  };

  // Accept / decline a counter offer from inside MessagesPage. Both look the
  // claim up by the item title that's encoded in the conversation (real
  // backend would use itemId once the offer flow is wired end-to-end).
  const handleAcceptCounterByItemTitle = (itemTitle, counterAmount) => {
    setClaims(prev => prev.map(c => (c.t === itemTitle && c.status === "offer-pending")
      ? { ...c, status: "pickup-scheduled", price: counterAmount || c.counterAmount || c.price, counterAmount: null, date: c.date || "TBD", time: c.time || "TBD" }
      : c));
  };
  const handleDeclineCounterByItemTitle = (itemTitle) => {
    setClaims(prev => prev.filter(c => !(c.t === itemTitle && c.status === "offer-pending")));
  };

  const resetNav = () => { setViewingItem(null); setViewingSeller(null); setSellerBackItem(null); setViewingPreview(null); setShowSneakList(false); };

  // A bell entry or toast for this side (NotificationsProvider.navigate):
  // open the thread, listing or tab it names. The other side's are handled by
  // a mode switch, and that dashboard reads them from the URL as it mounts.
  const registerNavHandler = inbox?.registerNavHandler;
  useEffect(() => {
    if (!registerNavHandler) return;
    return registerNavHandler((target) => {
      setViewingItem(null); setViewingSeller(null); setSellerBackItem(null); setViewingPreview(null); setShowSneakList(false);
      if (target.conversationId) {
        setOpenThread({ conversationId: target.conversationId });
        setPage("messages");
      } else if (target.itemId) {
        openItemById(target.itemId);
      } else if (target.tab && BUYER_TABS.has(target.tab)) {
        setPage(target.tab);
      }
    });
  }, [registerNavHandler, openItemById]);

  return (
    <ClaimThreadsContext.Provider value={claimThreadsValue}>
    <DropClockContext.Provider value={dropClockValue}>
      <GlobalStyle/>
      <div style={{ minHeight: "100vh", background: C.page, color: C.ink, position: "relative" }}>
        <HillsBackdrop/>
        {reminderOpen && <DropReminderModal view={reminderView} accessToken={accessToken} onClose={() => setReminderOpen(false)} onSaved={setReminderView}/>}
        <TopBar page={page} setPage={setPage} savedCount={savedCount} claimsCount={activeClaimsCount} messagesUnread={messagesUnreadCount} otherUnread={inbox?.unread.seller || 0} onSwitchRole={onSwitchRole} onReset={resetNav} user={user} onSignout={onSignoutRequest} dropState={dropState}/>

        {/* position + z-index are load-bearing: HillsBackdrop is fixed with
            z-index 0, and a positioned element paints above unpositioned
            content no matter how low its z-index. Without this the hills
            would sit on top of the page. */}
        <div style={{ position: "relative", zIndex: 1, maxWidth: 1280, margin: "0 auto", padding: isMobile ? "16px 16px calc(76px + env(safe-area-inset-bottom, 0))" : "24px 32px 64px" }}>
          {/* BUG-080 — nav stack: Discover → seller profile → item detail.
              `viewingItem` now OUTRANKS `viewingSeller`, so tapping a card
              on a seller's profile opens the item (previously the profile kept
              rendering and the click looked dead). `viewingSeller` is left
              set underneath, so Back from the item returns to the profile
              rather than all the way out to Discover.
              The reverse direction — "View profile" from an item — clears
              `viewingItem` explicitly, otherwise the item would outrank the
              profile it's trying to open. */}
          {viewingSeller && !viewingItem && (
            <RegularSellerProfile key={viewingSeller.id} sellerId={viewingSeller.id} sellerName={viewingSeller.name} onBack={() => { setViewingSeller(null); if (sellerBackItem) { setViewingItem(sellerBackItem); setSellerBackItem(null); } }} onSelect={setViewingItem} onClaimNow={setClaimItem} savedIds={savedIds} onToggleSave={toggleSave} state={dropState} currentUserId={user?.id || null} onSwitchRole={onSwitchRole} accessToken={accessToken} onBlocked={() => { setViewingSeller(null); setSellerBackItem(null); setViewingItem(null); }}/>
          )}
          {viewingItem && (
            <ItemDetail item={viewingItem} onBack={() => setViewingItem(null)} onClaimComplete={handleClaimComplete} onGoToClaims={() => { setViewingItem(null); setViewingSeller(null); setSellerBackItem(null); setPage("claims"); }}  onViewSeller={(seller) => { if (!seller?.id) return; setSellerBackItem(viewingItem); setViewingItem(null); setViewingSeller({ id: seller.id, name: seller.name }); }} savedIds={savedIds} onToggleSave={toggleSave} accessToken={accessToken} onGoToMessages={(item) => { setViewingItem(null); setViewingSeller(null); setSellerBackItem(null); if (item?.id) setOpenThread({ itemId: item.id, title: item.title }); setPage("messages"); }} onClaimCreated={handleClaimCreated} currentUserId={user?.id || null} onSwitchRole={onSwitchRole} myClaim={myClaimByItem.get(viewingItem.id) || null} onOpenClaimThread={openClaimThread} onBlocked={() => { setViewingItem(null); setViewingSeller(null); setSellerBackItem(null); }}/>
          )}

          {!viewingItem && !viewingSeller && (
            <>
              {page === "discover" && viewingPreview && (
                <PreviewItemDetail item={viewingPreview} onBack={() => setViewingPreview(null)} savedPreview={peekSaved} togglePreview={peekToggle} currentUserId={user?.id || null}/>
              )}
              {page === "discover" && !viewingPreview && showSneakList && (
                <SneakPeekListPage savedPreview={peekSaved} togglePreview={peekToggle} onPreviewItem={setViewingPreview} onBack={() => setShowSneakList(false)} sneakPeekSource={sneakPeekForUI} currentUserId={user?.id || null}/>
              )}
              {page === "discover" && !viewingPreview && !showSneakList && <DiscoverPage savedIds={savedIds} onToggleSave={toggleSave} onSelect={setViewingItem} onClaimNow={setClaimItem} state={dropState} reminded={reminded} onRemindMe={handleRemindMe} savedPreview={peekSaved} togglePreview={peekToggle} onSwitchRole={onSwitchRole} onPreviewItem={setViewingPreview} onSeeAllPreviews={() => setShowSneakList(true)} claimedIds={claimedIds} purchasedIds={purchasedIds} offeredIds={offeredIds} claimsByItem={myClaimByItem} onOpenClaimThread={openClaimThread} itemsSource={itemsForUI} itemsLoading={itemsLoading} sneakPeekSource={sneakPeekForUI} currentUserId={user?.id || null} answeredIds={answeredIds}/>}
              {page === "saved"    && <SavedPage savedIds={savedIds} savedItems={accessToken ? savedItems : null} onSelect={setViewingItem} onClaimNow={setClaimItem} onToggleSave={toggleSave} onBrowse={() => setPage("discover")} onBack={() => setPage("discover")} claimedIds={claimedIds} purchasedIds={purchasedIds} offeredIds={offeredIds} claimsByItem={myClaimByItem} onOpenClaimThread={openClaimThread} itemsSource={itemsForUI} state={dropState} currentUserId={user?.id || null} onSwitchRole={onSwitchRole} answeredIds={answeredIds}/>}
              {page === "claims"   && <ClaimsPage claims={claims} setClaims={setClaims} onBrowse={() => setPage("discover")} onBack={() => setPage("discover")} onGoToMessages={() => setPage("messages")} onOpenThread={(itemTitle) => openMessageThread(itemTitle)} highlightId={highlightId} onClearHighlight={() => setHighlightId(null)} accessToken={accessToken} completedTotal={completedClaimsTotal} onClaimsChanged={requestClaimsRefresh}/>}
              {page === "messages" && <MessagesPage user={user} accessToken={accessToken} claims={claims} onAcceptCounter={handleAcceptCounterByItemTitle} onDeclineCounter={handleDeclineCounterByItemTitle} openThread={openThread} onConsumeOpenThread={() => setOpenThread(null)} onBack={() => setPage("discover")} onOpenDiscover={() => setPage("discover")} convList={convList} onConvListChange={setConvList}/>}
              {page === "history"  && <HistoryPage highlightId={highlightId} onClearHighlight={() => setHighlightId(null)} onOpenThread={(itemTitle) => openMessageThread(itemTitle)} accessToken={accessToken} onBack={() => setPage("discover")}/>}
              {page === "settings" && <SettingsPage user={user}/>}
            </>
          )}
        </div>

        <Toast message={toast} onClose={() => setToast(null)}/>

        {/* Direct-from-card claim — bypasses item detail. The own-listing
            check is the last stop before the modal: cards no longer offer a
            claim on your own item, but this path is reachable from the seller
            profile and a stale feed too, and the backend's 400 would arrive
            only after the buyer picked a slot. */}
        {claimItem && !(user?.id && claimItem.seller?.id === user.id) && (
          <ClaimModal
            item={claimItem}
            onClose={() => setClaimItem(null)}
            onConfirm={(slot, price, realClaim, opts) => { handleClaimComplete({ ...claimItem, price }, slot, realClaim); setClaimItem(null); if (opts && opts.viewClaims) setPage("claims"); }}
            accessToken={accessToken}
            onGoToMessages={(item) => { setClaimItem(null); if (item?.id) setOpenThread({ itemId: item.id, title: item.title }); setPage("messages"); }}
            onClaimCreated={handleClaimCreated}
          />
        )}

        {/* Always render the mobile bottom nav — `MobileBottomNav` itself uses
            a CSS media query to hide on desktop. This avoids the SSR/client
            hydration mismatch that comes from gating on `isMobile` (which is
            false on SSR because `useViewport` defaults width=1280, then flips
            to true on mobile clients after hydration — causing the nav to
            "appear after scroll" on real mobile devices). */}
        <MobileBottomNav
          page={page}
          setPage={(p) => { resetNav(); setPage(p); }}
          savedCount={savedCount}
          claimsCount={activeClaimsCount}
          unreadCount={messagesUnreadCount}
          dropState={dropState}
        />
      </div>

      {/* BUG-057 — Sign-out confirmation modal. Rendered at the dashboard
          root so it covers every entry point (UserMenu, item detail, etc.). */}
      {signoutOpen && (
        <ModalPortal>
        <div onClick={() => setSignoutOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(11,47,32,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: Z.modal, padding: 16 }}>
          <ModalA11y label="Sign out" onClose={() => setSignoutOpen(false)}/>
          <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="signout-title" className={DIALOG_PANEL} style={{ background: C.paper, borderRadius: 20, padding: 24, width: "100%", maxWidth: 380, boxShadow: "0 20px 60px rgba(11,47,32,0.25)" }}>
            <h3 id="signout-title" style={{ fontFamily: F.head, fontSize: 18, fontWeight: 900, color: C.ink, marginBottom: 6 }}>Sign out?</h3>
            <p style={{ fontFamily: F.body, fontSize: 13, color: C.mink, lineHeight: 1.5, marginBottom: 18 }}>You&rsquo;ll need to sign back in to see your claims, messages, and saved items.</p>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button onClick={() => setSignoutOpen(false)} autoFocus style={{ padding: "10px 16px", borderRadius: 999, border: "1.5px solid " + C.fawn, background: C.paper, color: C.mink, fontFamily: F.head, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Cancel</button>
              <button onClick={confirmSignout} className="cta-primary" style={{ padding: "10px 18px", borderRadius: 999, border: "none", background: C.claret, color: "#fff", fontFamily: F.head, fontSize: 13, fontWeight: 800, cursor: "pointer", boxShadow: "0 2px 0 " + (C.claretDeep || "#9f1239") }}>Sign out</button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </DropClockContext.Provider>
    </ClaimThreadsContext.Provider>
  );
}
