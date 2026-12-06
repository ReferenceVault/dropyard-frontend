"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { browseHref, DASHBOARD_HREF, settingsHref } from "@/lib/ctaLinks";
import { handleSamePageClick } from "@/lib/hashScroll";

// The footer's links prefetch on intent (hover, keyboard focus, a finger
// landing on one), not all at once when the footer scrolls into view. Its 15
// links each made about three requests the moment it appeared, and on the
// live site (HTTP/1.1, six connections, about 400 ms a request) a click right
// then queued behind them: "For Buyers" took 4 to 6 seconds to respond.
// A link to the page you're on scrolls there itself (lib/hashScroll): to its
// section ("The Shelf" on /for-sellers), or to the top.
function FooterLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  const router = useRouter();
  const warm = () => { try { router.prefetch(href); } catch { /* best effort */ } };
  return (
    <Link href={href} prefetch={false} onMouseEnter={warm} onFocus={warm} onTouchStart={warm} onClick={(e) => handleSamePageClick(e, href)} className={className}>
      {children}
    </Link>
  );
}

type FooterColumn = {
  title: string;
  links: { href: string; label: string }[];
  /** Who's looking isn't known yet: keep the column's space, show nothing. */
  pending?: boolean;
};

type Viewer = { role?: string | null } | null;

// The last column depends on who's looking:
//   signed out → "Join Free": Sign up, Log in;
//   signed in  → "Your account": My dashboard (the side they last used, as a
//                bare /buyer opens it) and Settings (buyer or seller Settings,
//                as the account menu's; lib/ctaLinks).
// Help center stays in it either way.
// Until the session is known (before hydration, or while it's being checked)
// the column is laid out but hidden, so neither set of links flashes up.
function accountColumn(known: boolean, user: Viewer): FooterColumn {
  const help = { href: "/help-center", label: "Help center" };
  if (user) return { title: "Your account", links: [{ href: DASHBOARD_HREF, label: "My dashboard" }, { href: settingsHref(user), label: "Settings" }, help] };
  return {
    title: "Join Free",
    links: [{ href: "/join?mode=signup", label: "Sign up" }, { href: "/join?mode=signin", label: "Log in" }, help],
    pending: !known,
  };
}

// Browse follows the visitor (lib/ctaLinks): signed out, /buyer (which asks
// them to sign in); signed in, Discover, even for a seller last on the seller
// side. "Weekly Drop" and "The Shelf" are the two cards of For Sellers' "Two
// ways to sell" (ids in app/for-sellers/page.tsx), for every visitor.
function columns(known: boolean, user: Viewer): FooterColumn[] {
  return [
    {
      title: "Discover",
      links: [
        { href: browseHref(user), label: "Browse" },
        { href: "/#the-drop", label: "The Drop" },
        { href: "/how-it-works", label: "How it Works" },
        { href: "/for-buyers", label: "For Buyers" },
        { href: "/for-sellers", label: "For Sellers" },
      ],
    },
    {
      title: "For Sellers",
      links: [
        { href: "/for-sellers#sell-drop", label: "Weekly Drop" },
        { href: "/for-sellers#sell-shelf", label: "The Shelf" },
      ],
    },
    {
      title: "Company",
      links: [
        { href: "/about", label: "About us" },
        { href: "/contact", label: "Contact us" },
        { href: "/community-guidelines", label: "Community Guidelines" },
      ],
    },
    accountColumn(known, user),
  ];
}

const LEGAL_LINKS = [
  { href: "/terms-of-service", label: "Terms & Conditions" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/faq", label: "FAQs" },
];

const subscribeToNothing = () => () => {};

const linkClass ="dy-focus rounded underline-offset-4 transition-colors hover:text-dy-forest hover:underline";

export function GlobalFooter() {
  const { user: sessionUser, loading } = useAuth();
  // As in GlobalHeader: the session can be known before this hydrates, and a
  // first client render that differs from the server's HTML keeps the
  // server's href (React doesn't patch attributes on hydration). Signed out
  // until hydrated, then the real visitor; the account column stays hidden
  // until then.
  const hydrated = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  const user = hydrated ? sessionUser : null;
  const COLUMNS = columns(hydrated && !loading, user);
  return (
    // Pale-green band with a hairline on top, so the footer reads as its own
    // section rather than a continuation of a white page above it. Same token
    // and weight as the copyright divider below.
    <footer className="border-t border-dy-line bg-dy-pale font-dy text-[clamp(15px,1.15vw,22px)] text-dy-muted">
      <div className="dy-wrap pb-8 pt-[clamp(48px,6vw,115px)]">
        <div className="grid gap-x-[clamp(32px,5.2vw,100px)] gap-y-10 sm:grid-cols-2 lg:grid-cols-[1fr_repeat(4,auto)]">
          <div className="sm:col-span-2 lg:col-span-1">
            <Link href="/" className="dy-focus block w-[clamp(200px,19.5vw,376px)] rounded">
              <Image src="/logo-wordmark.png" alt="DropYard home" width={1520} height={376} className="h-auto w-full" />
              {/* Lines up with the wordmark, which starts 35% across the artwork. */}
              <span className="mt-1 block whitespace-nowrap pl-[35%] text-[clamp(11px,1vw,20px)] italic text-black">From one home to another</span>
            </Link>
            <p className="mt-4">A more sustainable neighbourhood.</p>
          </div>
          {COLUMNS.map((col, i) => col.pending ? (
            // Same text, so the same size, but invisible and not links.
            <div key={i} aria-hidden className="invisible" data-footer-account="pending">
              <p className="font-semibold">{col.title}</p>
              <ul className="mt-5 space-y-[clamp(10px,1.1vw,22px)]">
                {col.links.map((l) => <li key={l.label}><span>{l.label}</span></li>)}
              </ul>
            </div>
          ) : (
            <div key={i}>
              <h2 className="font-semibold text-dy-forest">{col.title}</h2>
              <ul className="mt-5 space-y-[clamp(10px,1.1vw,22px)]">
                {col.links.map((l) => (
                  <li key={l.label}><FooterLink href={l.href} className={linkClass}>{l.label}</FooterLink></li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-[clamp(36px,3vw,58px)] flex flex-col gap-4 border-t border-dy-line pt-7 md:flex-row md:items-center md:justify-between">
          <p>© 2026 DropYard. All rights reserved.</p>
          <div className="flex flex-wrap gap-x-[clamp(20px,4vw,80px)] gap-y-2">
            {LEGAL_LINKS.map((l) => (
              <FooterLink key={l.href} href={l.href} className={linkClass}>{l.label}</FooterLink>
            ))}
          </div>
        </div>

        {/* BUG-070 — Required CC BY 4.0 attribution for the Geonames postal
            code dataset used to compute neighbor distance. */}
        <p className="mt-5 text-[12px]">
          Postal code data: <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer" className="dy-focus underline hover:text-dy-forest">Geonames</a>, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="dy-focus underline hover:text-dy-forest">CC BY 4.0</a>.
        </p>
      </div>
    </footer>
  );
}
