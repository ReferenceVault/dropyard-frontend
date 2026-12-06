"use client";

// Immediate feedback for a click on any link to another page of the site.
//
// A client-side navigation waits for the next page's data before anything
// changes on screen. On the live site that wait was 1 to 6 seconds (HTTP/1.1,
// a slow first byte, and the footer's links all prefetching at once), so a
// click looked like it hadn't registered: "For Buyers in the footer is
// unresponsive". This bar appears on the click itself and goes when the new
// page is in place (the path or query changes), or after 15 s as a safety net.
//
// Pure feedback: it never changes where a link goes or how it navigates.

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const GIVE_UP_MS = 15_000;

function isPageLink(e: MouseEvent): HTMLAnchorElement | null {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || a.target && a.target !== "_self" || a.hasAttribute("download")) return null;
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  // Same page (a hash on it, or itself): no navigation to wait for.
  if (url.pathname === window.location.pathname && url.search === window.location.search) return null;
  return a;
}

export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const [active, setActive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Capture phase: before the link's own handler, which may stop the event.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!isPageLink(e)) return;
      setActive(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setActive(false), GIVE_UP_MS);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The new page is in place: done. (Set from the router's own state, not
  // from an effect of this component, so a page that never changes the URL
  // still clears on the safety net.)
  const shown = useRef({ pathname, search });
  useEffect(() => {
    if (shown.current.pathname === pathname && shown.current.search === search) return;
    shown.current = { pathname, search };
    if (timer.current) clearTimeout(timer.current);
    const id = requestAnimationFrame(() => setActive(false));
    return () => cancelAnimationFrame(id);
  }, [pathname, search]);

  return (
    <div
      aria-hidden="true"
      data-nav-progress={active ? "on" : "off"}
      className={`dy-nav-progress ${active ? "is-active" : ""}`}
    />
  );
}
