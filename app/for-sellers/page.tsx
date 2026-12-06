"use client";

// For Sellers. The same short sequence as For Buyers, from the seller's side:
// hero, the two ways to sell, how selling works, what makes DropYard
// different, a closing call to action. Shared sections
// (components/MarketingSections.tsx); this file is the seller copy. Static:
// prerendered, no data fetching.
//
// Every line matches the app:
//   - Listing: photos, description, condition, price; "queue for the Drop"
//     (DRAFT + queuedAt, joins this week's Drop and goes live with it) or
//     "the Shelf" (LIVE at once). While a Drop is live, new listings go
//     straight into it (the listing form offers no Shelf then).
//   - Buyers see queued items from Thursday 00:00 (the sneak peek) and claim
//     Saturday 8:00 AM to Sunday 7:00 PM ET (lib/dropCycle); unsold Drop
//     items move to the Shelf after the close (rolloverClosedDrops). Shelf
//     listings don't expire.
//   - Questions on a listing are public (the seller answers); buyers can also
//     message a seller privately about an item they saved.
//   - A claim or offer waits 36 hours for the seller (PROPOSED_TTL_MS): accept,
//     counter or decline. Accepting one puts the item's other offers on a
//     waitlist; they come back if the sale falls through.
//   - Pickup: within 2 days of accepting unless the seller gives more time
//     (ACCEPTED_TTL_MS, /extend); the seller sends the pickup address in the
//     chat (never shown before acceptance); the buyer pays the seller
//     directly, by the methods the seller accepts; the seller marks it picked up.
//   - No fees anywhere: DropYard doesn't take payments.
// Removed, as not real: the stats (2,500+ items, $38K+, < 2 min, 92%), the AI
// Seller Agent (not built; its price and the scripted chat), WhatsApp
// notifications, and the "$0 to list / Sell within the weekend / Porch pickup
// only" chips.

import { Banknote, Lock, MapPin, MessageCircle, Package, Tag, Upload, UserCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { isSeller, sellerHref } from "@/lib/ctaLinks";
import { DROP_ZONE_ABBR, dropCloseDay, dropCloseHourLong, dropOpenDay, dropOpenHourLong } from "@/lib/dropCycle";
import { ClosingBand, MarketingHero, PointsSection, StepsSection, TwoWaysSection } from "@/components/MarketingSections";

export default function ForSellersPage() {
  const { user } = useAuth();
  // Signed out → seller sign-up (then onboarding); a buyer without a seller
  // profile → onboarding; a seller → the seller dashboard (lib/ctaLinks.ts).
  const href = sellerHref(user);
  const start = isSeller(user) ? "Open your seller dashboard" : "Start selling";
  const signIn = user ? null : { label: "Sign in", href: "/join?mode=signin&as=seller" };
  const opens = `${dropOpenDay()} ${dropOpenHourLong()}`;      // "Saturday 8:00 AM"
  const closes = `${dropCloseDay()} ${dropCloseHourLong()}`;   // "Sunday 7:00 PM"

  return (
    <div className="flex min-h-full flex-col font-dy">
      <MarketingHero
        id="for-sellers-heading"
        lead="For"
        accent="Sellers"
        text="Sell what you no longer need to neighbours in Barrhaven. Free to list, and buyers pick up from you."
        primary={{ label: start, href }}
        secondary={signIn}
      />

      <TwoWaysSection
        id="sell-ways-heading"
        // The footer's "Weekly Drop" and "The Shelf" land on these cards.
        cardIds={{ drop: "sell-drop", shelf: "sell-shelf" }}
        eyebrow="Two ways to sell"
        heading="List for the Drop or the Shelf"
        text="Queue items for the weekly Drop, or put them on the Shelf to sell any day."
        drop={{
          badge: `Every ${dropOpenDay()}`,
          title: "The Drop",
          // Not "for 35 hours": it's 34 or 36 on the two DST weekends.
          text: `Queue items during the week. They go live together at ${opens} ${DROP_ZONE_ABBR}.`,
          points: [
            `Queue items any time before ${opens} ${DROP_ZONE_ABBR}`,
            "Buyers get a sneak peek from Thursday",
            `Buyers claim from ${opens} to ${closes} ${DROP_ZONE_ABBR}`,
            "Anything unsold moves to the Shelf for you",
          ],
          cta: { label: "Sell in the Drop", href },
        }}
        shelf={{
          badge: "Open every day",
          title: "The Shelf",
          text: "List between Drops and buyers can claim it straight away.",
          points: [
            "Live as soon as you list it",
            "Stays up until it sells or you take it down",
            "Your unsold Drop items land here too",
            "During a live Drop, new listings join the Drop",
          ],
          cta: { label: "Sell on the Shelf", href },
        }}
      />

      <StepsSection
        id="selling-steps-heading"
        eyebrow="Step by step"
        heading="How selling works"
        text="From listing an item to handing it over, in four steps."
        steps={[
          { title: "List your item", Icon: Upload,
            text: "Add photos, a description, the condition and your price, then queue it for the Drop or put it on the Shelf." },
          { title: "Answer buyers", Icon: MessageCircle,
            text: "Answer questions on your listing (everyone sees the answer) and reply to buyers who message you." },
          { title: "Accept, counter or decline", Icon: Tag,
            text: "Buyers claim at your price or offer their own. You have 36 hours to accept, counter or decline." },
          { title: "Hand it over", Icon: MapPin,
            text: "Agree a time in your chat and send your pickup address. The buyer pays you at pickup; then mark it picked up." },
        ]}
      />

      <PointsSection
        id="seller-why-heading"
        eyebrow="Why DropYard"
        heading="What makes DropYard different"
        points={[
          { title: "No fees", Icon: Banknote,
            text: "Listing and selling are free. Buyers pay you directly at pickup, by cash or e-transfer, whichever you accept." },
          { title: "Your address stays private", Icon: Lock,
            text: "Only the buyer whose claim you accept gets your exact address. Everyone else sees your neighbourhood." },
          { title: "You choose the buyer", Icon: UserCheck,
            text: "Nothing sells until you accept. Other offers wait on a waitlist in case the sale falls through." },
          { title: "Unsold items keep selling", Icon: Package,
            text: "Anything unsold in the Drop moves to the Shelf on its own, where neighbours can still claim it." },
        ]}
      />

      <ClosingBand
        id="for-sellers-cta"
        heading="Ready to clear some space?"
        text="List your first item for the next Drop or the Shelf."
        primary={{ label: start, href }}
        secondary={signIn}
      />
    </div>
  );
}
