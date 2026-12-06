"use client";

// The sections For Buyers and For Sellers share, so the two pages look and
// read as one set. Each page supplies only its own copy and links; the
// copy itself is checked against the app on each page.
//
// Styling: the homepage's shared classes (dy-section, dy-wrap, dy-eyebrow,
// dy-h2, dy-body, dy-btn) and the site's palette: the greens for the hero and
// the Drop, the kraft board and its browns (.dy-kraft-band) for the Shelf and
// the closing band. Contrast, measured: white on the hero greens 7:1 or more,
// the gold accent word 4:1 or more (large text), kraft text 5.8:1 and 8.6:1,
// body text on white and pale 4.67:1 or more.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronRight, Clock, type LucideIcon } from "lucide-react";
import {
  DROP_ZONE_ABBR,
  dropCloseMoment,
  dropOpenDay,
  dropOpenHourLong,
  getDropCycleInfo,
  nextDropMoment,
} from "@/lib/dropCycle";

const pad = (n: number) => String(n).padStart(2, "0");

export type CtaLink = { label: string; href: string };

// ── Hero ────────────────────────────────────────────────────────────────────
// A status line that is true at the moment (the Drop is live, or when the next
// one opens), the page title, one line of copy, the main action, a sign-in
// link for signed-out visitors, and the real countdown.
export function MarketingHero({ id, lead, accent, text, primary, secondary }: {
  id: string;
  /** "For" */
  lead: string;
  /** "Buyers": in gold */
  accent: string;
  text: ReactNode;
  primary: CtaLink;
  secondary?: CtaLink | null;
}) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, []);
  const { live, totalSec } = useMemo(() => {
    if (!now) return { live: false, totalSec: 0 };
    const isLive = getDropCycleInfo(now).phase === "LIVE";
    const target = isLive ? dropCloseMoment(now) : nextDropMoment(now);
    return { live: isLive, totalSec: Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000)) };
  }, [now]);
  const cd = [
    { v: pad(Math.floor(totalSec / 3600)), label: "hrs" },
    { v: pad(Math.floor((totalSec % 3600) / 60)), label: "min" },
    { v: pad(totalSec % 60), label: "sec" },
  ];
  const nextDrop = `${dropOpenDay()} ${dropOpenHourLong()} ${DROP_ZONE_ABBR}`;

  return (
    <section aria-labelledby={id} className="relative overflow-hidden bg-gradient-to-br from-dy-forest to-dy-mid">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "radial-gradient(circle, #ffffff 1px, transparent 1px)", backgroundSize: "32px 32px" }} />
      <div className="dy-wrap relative py-[clamp(56px,6vw,112px)] text-center text-white">
        <p className="inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-[13px] font-semibold tracking-wide" aria-live="polite">
          <span aria-hidden className={`h-2 w-2 rounded-full ${live ? "bg-[#7CD36F] motion-safe:animate-pulse" : "bg-dy-orange"}`} />
          {live ? "The Drop is live now" : `Next Drop: ${nextDrop}`}
        </p>
        <h1 id={id} className="mt-6 text-[clamp(40px,5vw,88px)] font-semibold leading-[1.05] tracking-[-0.04em]">
          {lead} <span className="text-dy-gold">{accent}</span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-[clamp(17px,1.5vw,26px)] leading-snug text-white/90">{text}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={primary.href} className="dy-btn dy-focus bg-dy-orange text-dy-forest shadow-[0_12px_28px_-12px_rgba(249,150,5,0.7)] hover:-translate-y-0.5">
            {primary.label} <ChevronRight className="h-[1.1em] w-[1.1em]" aria-hidden />
          </Link>
          {secondary && (
            <Link href={secondary.href} className="dy-btn dy-focus border border-white/30 bg-white/10 text-white hover:bg-white/15">
              {secondary.label}
            </Link>
          )}
        </div>
        <div className="mt-8 inline-flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5" role="timer" aria-label={`${live ? "Drop ends in" : "Drop opens in"} ${Number(cd[0].v)} hours ${Number(cd[1].v)} minutes`}>
          <Clock className="h-4 w-4 text-white/80" aria-hidden />
          <span className="text-[13px] font-semibold uppercase tracking-[0.12em] text-white/80">{live ? "Drop ends in" : "Drop opens in"}</span>
          <span aria-hidden className="flex items-baseline gap-2">
            {cd.map((u) => (
              <span key={u.label} className="flex items-baseline gap-1">
                <span className="min-w-[2.4ch] rounded-md bg-white/15 px-1.5 py-0.5 text-center text-[17px] font-bold tabular-nums">{u.v}</span>
                <span className="text-[12px] font-semibold text-white/80">{u.label}</span>
              </span>
            ))}
          </span>
        </div>
      </div>
    </section>
  );
}

// ── Two ways (the Drop in green, the Shelf in kraft) ────────────────────────
export type WayCard = { badge: string; title: string; text: string; points: string[]; cta: CtaLink };

function CheckList({ points, dot }: { points: string[]; dot: string }) {
  return (
    <ul className="mt-6 space-y-3">
      {points.map((t) => (
        <li key={t} className="flex items-start gap-3 text-[clamp(15px,1.1vw,19px)]">
          <span aria-hidden className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${dot}`}><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
          {t}
        </li>
      ))}
    </ul>
  );
}

// Each card can carry a stable id so a link can land on it (the footer's
// "Weekly Drop" and "The Shelf" → /for-sellers#sell-drop, #sell-shelf). The
// scroll margin keeps the card clear of the fixed header (80px, 92px at xl);
// tabIndex -1 lets lib/hashScroll move focus to the card it scrolled to.
const CARD_ANCHOR = "scroll-mt-28 outline-none xl:scroll-mt-32";

export function TwoWaysSection({ id, eyebrow, heading, text, drop, shelf, cardIds }: {
  id: string;
  eyebrow: string;
  heading: ReactNode;
  text: string;
  drop: WayCard;
  shelf: WayCard;
  /** Ids for the two cards, for links into the section. */
  cardIds?: { drop: string; shelf: string };
}) {
  const anchor = (cardId?: string) => (cardId ? { id: cardId, tabIndex: -1 } : {});
  return (
    <section aria-labelledby={id} className="dy-section bg-white">
      <div className="dy-wrap">
        <div className="mx-auto max-w-3xl text-center">
          <p className="dy-eyebrow">{eyebrow}</p>
          <h2 id={id} className="dy-h2 mt-4">{heading}</h2>
          <p className="dy-body mt-4">{text}</p>
        </div>
        <div className="mx-auto mt-[clamp(32px,4vw,64px)] grid max-w-6xl gap-6 lg:grid-cols-2 lg:gap-8">
          <article {...anchor(cardIds?.drop)} aria-label={drop.title} className={`${CARD_ANCHOR} flex flex-col rounded-3xl bg-gradient-to-br from-dy-forest to-dy-mid p-[clamp(24px,2.6vw,44px)] text-white shadow-[0_24px_60px_-28px_rgba(15,54,11,0.55)]`}>
            <span className="self-start rounded-full bg-white/15 px-3 py-1 text-[13px] font-semibold tracking-wide">{drop.badge}</span>
            <h3 className="mt-5 text-[clamp(26px,2.2vw,40px)] font-bold tracking-tight">{drop.title}</h3>
            <p className="mt-2 text-[clamp(16px,1.2vw,21px)] leading-snug text-white/90">{drop.text}</p>
            <CheckList points={drop.points} dot="bg-white/15" />
            <Link href={drop.cta.href} className="dy-btn dy-focus mt-8 self-stretch bg-white text-dy-forest shadow-[0_10px_22px_-14px_rgba(0,0,0,0.6)] hover:bg-dy-pale sm:self-start">
              {drop.cta.label} &rarr;
            </Link>
          </article>
          <article {...anchor(cardIds?.shelf)} aria-label={shelf.title} className={`${CARD_ANCHOR} dy-kraft-band flex flex-col rounded-3xl p-[clamp(24px,2.6vw,44px)] text-[#3B2410] shadow-[0_24px_60px_-28px_rgba(90,55,15,0.5)]`}>
            <span className="self-start rounded-full bg-[#3B2410] px-3 py-1 text-[13px] font-semibold tracking-wide text-[#FFE7C2]">{shelf.badge}</span>
            <h3 className="mt-5 text-[clamp(26px,2.2vw,40px)] font-bold tracking-tight">{shelf.title}</h3>
            <p className="mt-2 text-[clamp(16px,1.2vw,21px)] leading-snug">{shelf.text}</p>
            <CheckList points={shelf.points} dot="bg-[#3B2410] text-[#FFE7C2]" />
            <Link href={shelf.cta.href} className="dy-btn mt-8 self-stretch bg-[#3B2410] text-[#FFE7C2] shadow-[0_10px_22px_-14px_rgba(59,36,16,0.7)] hover:bg-[#4A2E0F] sm:self-start">
              {shelf.cta.label} &rarr;
            </Link>
          </article>
        </div>
      </div>
    </section>
  );
}

// ── Steps: one icon tile and one numbering style ────────────────────────────
export type Item = { title: string; text: string; Icon: LucideIcon };

export function StepsSection({ id, eyebrow, heading, text, steps }: { id: string; eyebrow: string; heading: string; text: string; steps: Item[] }) {
  return (
    <section aria-labelledby={id} className="dy-section bg-dy-pale">
      <div className="dy-wrap">
        <div className="mx-auto max-w-3xl text-center">
          <p className="dy-eyebrow">{eyebrow}</p>
          <h2 id={id} className="dy-h2 mt-4">{heading}</h2>
          <p className="dy-body mt-4">{text}</p>
        </div>
        <ol className="mx-auto mt-[clamp(32px,4vw,64px)] grid max-w-6xl gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(({ title, text: body, Icon }, i) => (
            <li key={title} className="relative flex flex-col rounded-2xl border border-dy-line bg-white p-6 shadow-[0_14px_34px_-24px_rgba(15,54,11,0.35)]">
              <div className="flex items-center justify-between">
                <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-xl bg-dy-pale text-dy-green-strong">
                  <Icon className="h-6 w-6" strokeWidth={2} />
                </span>
                <span className="text-[14px] font-bold tracking-[0.12em] text-dy-orange-strong">
                  <span className="sr-only">Step </span>{String(i + 1).padStart(2, "0")}
                </span>
              </div>
              <h3 className="mt-5 text-[clamp(19px,1.35vw,24px)] font-semibold tracking-tight text-dy-forest">{title}</h3>
              <p className="mt-2 text-[clamp(15px,1.05vw,18px)] leading-relaxed text-dy-muted">{body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ── Points: what makes DropYard different (no numbers, no testimonials) ─────
export function PointsSection({ id, eyebrow, heading, points }: { id: string; eyebrow: string; heading: string; points: Item[] }) {
  return (
    <section aria-labelledby={id} className="dy-section bg-white">
      <div className="dy-wrap">
        <div className="mx-auto max-w-3xl text-center">
          <p className="dy-eyebrow">{eyebrow}</p>
          <h2 id={id} className="dy-h2 mt-4">{heading}</h2>
        </div>
        <ul className="mx-auto mt-[clamp(32px,4vw,64px)] grid max-w-6xl gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {points.map(({ title, text, Icon }) => (
            <li key={title} className="flex flex-col">
              <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-xl bg-dy-pale text-dy-green-strong">
                <Icon className="h-6 w-6" strokeWidth={2} />
              </span>
              <h3 className="mt-5 text-[clamp(19px,1.35vw,24px)] font-semibold tracking-tight text-dy-forest">{title}</h3>
              <p className="mt-2 text-[clamp(15px,1.05vw,18px)] leading-relaxed text-dy-muted">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ── Closing band: the kraft, as How it works' closing section ───────────────
export function ClosingBand({ id, heading, text, primary, secondary }: { id: string; heading: string; text: string; primary: CtaLink; secondary?: CtaLink | null }) {
  return (
    <section aria-labelledby={id} className="dy-kraft-band dy-section text-center">
      <div className="dy-wrap">
        <h2 id={id} className="text-[clamp(30px,3vw,56px)] font-semibold leading-[1.1] tracking-[-0.03em] text-[#3B2410]">{heading}</h2>
        <p className="mx-auto mt-3 max-w-xl text-[clamp(16px,1.2vw,21px)] font-medium text-[#684822]">{text}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={primary.href} className="dy-btn bg-[#3B2410] text-[#FFE7C2] shadow-[0_8px_22px_-8px_rgba(59,36,16,0.55)] hover:-translate-y-0.5 hover:bg-[#4A2E0F]">
            {primary.label} <ChevronRight className="h-[1.1em] w-[1.1em]" aria-hidden />
          </Link>
          {secondary && (
            <Link href={secondary.href} className="dy-btn bg-dy-orange text-dy-forest shadow-[0_8px_22px_-8px_rgba(240,138,0,0.55)] hover:-translate-y-0.5">
              {secondary.label}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
