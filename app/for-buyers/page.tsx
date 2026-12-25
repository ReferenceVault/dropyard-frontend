"use client";

// For Buyers. A short page, in order: hero, the two ways to shop, how buying
// works, what makes DropYard different, a closing call to action. The
// sections are shared with For Sellers (components/MarketingSections.tsx);
// this file is the buyer copy. Static: prerendered, no data fetching.
//
// Every line matches the app:
//   - Drop: sneak peek from Thursday 00:00; claims Saturday 8:00 AM to
//     Sunday 7:00 PM ET (lib/dropCycle; 35 hours, 34 or 36 on DST weekends); unsold items move to the
//     Shelf after the close (rolloverClosedDrops).
//   - Shelf: claimable any day, also while a Drop is live (one buyer pool
//     then); same claims, offers and pickups.
//   - Ask = public Q&A on the listing. A private chat with the seller starts
//     with a claim or an offer (POST /api/conversations refuses without one).
//   - An unanswered claim or offer closes after 36 hours (PROPOSED_TTL_MS).
//   - After acceptance: time agreed in the chat, the seller sends the pickup
//     address there (never before), the buyer pays the seller at pickup.
//   - Barrhaven only (service area at sign-up); the exact address only to
//     the accepted buyer; no checkout and no fees; sellers rated by buyers
//     after pickups.

import { Banknote, Home, Lock, MapPin, MessageCircle, Search, Star, Tag } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { browseHref } from "@/lib/ctaLinks";
import { DROP_ZONE_ABBR, dropCloseDay, dropCloseHourLong, dropOpenDay, dropOpenHourLong } from "@/lib/dropCycle";
import { ClosingBand, MarketingHero, PointsSection, StepsSection, TwoWaysSection } from "@/components/MarketingSections";

export default function ForBuyersPage() {
  const { user } = useAuth();
  const href = browseHref(user);
  const opens = `${dropOpenDay()} ${dropOpenHourLong()}`;      // "Saturday 8:00 AM"
  const closes = `${dropCloseDay()} ${dropCloseHourLong()}`;   // "Sunday 7:00 PM"

  return (
    <div className="flex min-h-full flex-col font-dy">
      <MarketingHero
        id="for-buyers-heading"
        lead="For"
        accent="Buyers"
        text="Second-hand finds from your Barrhaven neighbours. Claim what you like and pick it up nearby."
        primary={{ label: "Start browsing", href }}
        secondary={user ? null : { label: "Sign in", href: "/join?mode=signin" }}
      />

      <TwoWaysSection
        id="shop-ways-heading"
        cardIds={{ drop: "shop-drop", shelf: "shop-shelf" }}
        eyebrow="Two ways to shop"
        heading={<>There&rsquo;s always something for you</>}
        text="The Drop is the weekly event. The Shelf is open every day."
        drop={{
          badge: `Every ${dropOpenDay()}`,
          title: "The Drop",
          // Not "for 35 hours": it's 34 or 36 on the two DST weekends.
          text: `A fresh batch of listings goes live together every ${opens} ${DROP_ZONE_ABBR}.`,
          points: [
            "Sneak peek at the listings from Thursday",
            `Claim from ${opens} to ${closes} ${DROP_ZONE_ABBR}`,
            "New listings from your neighbours every week",
            "Anything unsold moves to the Shelf",
          ],
          cta: { label: "Browse the Drop", href },
        }}
        shelf={{
          badge: "Open every day",
          title: "The Shelf",
          text: `Listings you can claim any day of the week. No countdown, no waiting for ${dropOpenDay()}.`,
          points: [
            "Claim any day, at any time",
            "Unsold Drop items land here after the close",
            "Still open while the Drop is live",
            "Same claims, offers and pickups as the Drop",
          ],
          cta: { label: "Browse the Shelf", href },
        }}
      />

      <StepsSection
        id="buying-steps-heading"
        eyebrow="Step by step"
        heading="How buying works"
        text="From finding something to picking it up, in four steps."
        steps={[
          { title: "Browse and save", Icon: Search,
            text: "See what your neighbours have listed, filter by neighbourhood, and save anything you like." },
          { title: "Ask a question", Icon: MessageCircle,
            text: "Ask a question on the listing (the answer is public). Once you claim or make an offer, you can chat privately with the seller." },
          { title: "Claim or offer", Icon: Tag,
            text: "Claim at the listed price or offer your own. The seller has 36 hours to accept, counter or decline." },
          { title: "Pick up and pay", Icon: MapPin,
            text: "Once they accept, agree a time in your chat and the seller sends the pickup address. Pay them at pickup." },
        ]}
      />

      <PointsSection
        id="buyer-why-heading"
        eyebrow="Why DropYard"
        heading="What makes DropYard different"
        points={[
          { title: "Barrhaven only", Icon: Home,
            text: "Every listing comes from a neighbour in Barrhaven, so a pickup is a short trip, never a shipment." },
          { title: "Addresses stay private", Icon: Lock,
            text: "A seller's exact address goes only to the buyer whose claim they accept. Everyone else sees the neighbourhood." },
          { title: "Pay the seller directly", Icon: Banknote,
            text: "No checkout and no fees. You pay at pickup, by cash or e-transfer, whichever the seller accepts." },
          { title: "Ratings from real pickups", Icon: Star,
            text: "Buyers rate sellers after a pickup, so you can see how their past sales went." },
        ]}
      />

      <ClosingBand
        id="for-buyers-cta"
        heading="Ready to find something?"
        text="See what’s in the Drop and on the Shelf."
        primary={{ label: "Start browsing", href }}
        secondary={user ? null : { label: "Create a free account", href: "/join?mode=signup" }}
      />
    </div>
  );
}
