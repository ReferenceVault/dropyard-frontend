"use client";

import { useRouter } from "next/navigation";
import HowItWorksLanding from "@/components/HowItWorksLanding";
import { useAuth } from "@/context/AuthContext";
import { browseHref, sellerHref } from "@/lib/ctaLinks";

export default function HowItWorksRoute() {
  const router = useRouter();
  const { user } = useAuth();
  // The page's buyer CTAs ("Browse as Buyer", "Browse Upcoming Drop") go where
  // the header's Browse goes, and its seller CTAs ("Become a Seller", "Start
  // Selling", "List on The Shelf") to sign-up, onboarding or the seller
  // dashboard, by who's looking (lib/ctaLinks.ts). Browse used to open the
  // /for-buyers marketing page, and the seller ones sign-in for everyone.
  const goBuyer  = () => router.push(browseHref(user));
  const goSeller = () => router.push(sellerHref(user));

  return <HowItWorksLanding {...({ onBuyerCta: goBuyer, onSellerCta: goSeller } as any)} />;
}
