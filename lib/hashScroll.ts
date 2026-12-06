"use client";

// Links to a section of a page ("/for-sellers#sell-drop", "/#the-drop").
//
// Arriving from another page: Next's own scroll to the #fragment runs before a
// page that renders inside Suspense (the homepage reads its search params) or
// after data has its sections in place, so it often finds nothing and leaves
// the visitor at the top. HashScroll (mounted once, in the root layout) waits
// for the element after each navigation and brings it into view, and follows it
// for a moment while the content above it settles (images, loaded lists).
// It gives up as soon as the visitor scrolls, types or touches the page.
//
// Already on the page: a link to the URL you're on does nothing in Next (and
// clicking it again after scrolling away does nothing either), so
// handleSamePageClick scrolls there itself.
//
// Inside a page: scrollWhenReady("#id") does the same for a section a page
// opens itself, e.g. /buyer?tab=settings&section=notifications (the alert
// emails' footer link) bringing the buyer's Notifications panel into view.
//
// Smooth or not comes from globals.css (scroll-behavior: smooth only when the
// visitor hasn't asked for reduced motion), so nothing here sets a behavior.
// The sticky header is cleared by each target's scroll-margin-top.

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";

const WAIT_MS = 4000;   // for the element to appear
const FOLLOW_MS = 1500; // re-aim while the layout above it settles

function targetOf(hash: string): HTMLElement | null {
  if (!hash || hash === "#") return null;
  let id = hash.slice(1);
  try { id = decodeURIComponent(id); } catch { /* keep it raw */ }
  return document.getElementById(id);
}

/** Scroll to the element and move focus there (without a second scroll). */
function bringIntoView(el: HTMLElement) {
  el.scrollIntoView({ block: "start" });
  if (el.tabIndex >= 0 || el.hasAttribute("tabindex")) el.focus({ preventScroll: true });
}

/** Wait for `hash`'s element, scroll to it, keep it in place briefly. Returns a cleanup. */
export function scrollWhenReady(hash: string): () => void {
  let stopped = false;
  let frame = 0;
  let observer: ResizeObserver | null = null;
  let followTimer = 0;
  const started = performance.now();
  const stop = () => {
    stopped = true;
    if (frame) cancelAnimationFrame(frame);
    observer?.disconnect();
    clearTimeout(followTimer);
    for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) window.removeEventListener(t, stop, true);
  };
  // The visitor takes over: never fight them for the scroll position.
  for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) window.addEventListener(t, stop, { capture: true, passive: true });

  const look = () => {
    frame = 0;
    if (stopped) return;
    const el = targetOf(hash);
    if (!el) {
      if (performance.now() - started < WAIT_MS) frame = requestAnimationFrame(look);
      else stop();
      return;
    }
    bringIntoView(el);
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => { if (!stopped && el.isConnected) el.scrollIntoView({ block: "start" }); });
      observer.observe(document.body);
    }
    followTimer = window.setTimeout(stop, FOLLOW_MS);
  };
  frame = requestAnimationFrame(look);
  return stop;
}

/** After each navigation (and on first load), scroll to the URL's #fragment. */
export function HashScroll() {
  const pathname = usePathname();
  useEffect(() => {
    if (!window.location.hash) return;
    return scrollWhenReady(window.location.hash);
  }, [pathname]);
  return null;
}

/**
 * onClick for a link that may point at the page you're on. Handles it (and
 * returns true) only when the link's path and query are the current page's:
 * with a #fragment whose element is there, it scrolls to that element; with no
 * fragment, back to the top of the page (Next leaves you where you are, so the
 * click looked dead). Otherwise the link navigates as usual. Modified clicks
 * (new tab and so on) are left alone.
 */
export function handleSamePageClick(e: MouseEvent<HTMLAnchorElement>, href: string): boolean {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const url = new URL(href, window.location.href);
  const here = window.location;
  if (url.origin !== here.origin || url.pathname !== here.pathname || url.search !== here.search) return false;
  if (!url.hash) {
    e.preventDefault();
    if (here.hash) window.history.pushState(window.history.state, "", here.pathname + here.search);
    window.scrollTo({ top: 0 });
    return true;
  }
  const el = targetOf(url.hash);
  if (!el) return false;
  e.preventDefault();
  if (here.hash !== url.hash) window.history.pushState(window.history.state, "", url.hash);
  bringIntoView(el);
  return true;
}
