"use client";

// The envelope that takes the heart's place on an item card while the buyer
// has a claim in play on it (lib/claimThreads.ts): opens that claim's Messages
// thread. Same disc, size and colours as the share button beside it
// (SHARE_BUTTON_LOOKS). A small dot when the thread has unread messages, from
// the inbox the page already has (no request of its own).
//
// A real link (the dashboard's ?conversation= deep link), so it works in a new
// tab too; `onOpen` handles a plain click in-app instead.

import type { MouseEvent } from "react";
import { Mail } from "lucide-react";
import { SHARE_BUTTON_LOOKS } from "@/components/share/ItemShareButton";
import { buyerThreadHref } from "@/lib/claimThreads";

/** The dot: the dashboards' unread red, ringed so it reads on the pale disc. */
const DOT = "#CC3B2A";

export function MessageSellerButton({ conversationId, unread = false, onOpen, look = "card", className = "" }: {
  conversationId: string;
  unread?: boolean;
  onOpen?: (conversationId: string) => void;
  look?: keyof typeof SHARE_BUTTON_LOOKS;
  className?: string;
}) {
  const label = unread ? "Message seller, new messages" : "Message seller";
  function click(e: MouseEvent<HTMLAnchorElement>) {
    // Never the card's own click (it opens the item).
    e.stopPropagation();
    if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onOpen(conversationId);
  }
  return (
    <a
      href={buyerThreadHref(conversationId)}
      onClick={click}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); }}
      aria-label={label}
      title="Message seller"
      data-message-seller=""
      className={`dy-focus relative flex shrink-0 items-center justify-center rounded-full transition-colors ${SHARE_BUTTON_LOOKS[look]} ${className}`}
    >
      <Mail className="h-[46%] w-[46%]" strokeWidth={2} aria-hidden />
      {unread && (
        <span
          aria-hidden
          data-unread-dot=""
          className="absolute right-[6%] top-[6%] h-2.5 w-2.5 rounded-full ring-2 ring-white"
          style={{ background: DOT }}
        />
      )}
    </a>
  );
}
