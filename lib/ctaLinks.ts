// Where "browse" and "sell" calls to action go, by who's looking. One answer
// for the header and the marketing pages (How it works), so they can't drift.
//
// Browse:
//   signed out → /buyer, which sends them to sign in first (there's no public
//                browse page; the dashboard is the browse page);
//   signed in  → the buyer dashboard's Discover, also for someone last working
//                on the seller side (as "Switch to Buyer" does). Not saved as
//                their preferred side: following one link doesn't change
//                which side later visits open on.
// Sell:
//   signed out → seller sign-up (/join opens on Sign up; after it the
//                dashboard opens seller onboarding);
//   signed in, not a seller yet → the seller dashboard with its onboarding
//                dialog open (?onboard=1);
//   a seller   → the seller dashboard.

type Who = { role?: string | null; sellerOnboardingDone?: boolean | null } | null | undefined;

export const BROWSE_SIGNED_OUT_HREF = "/buyer";
export const BROWSE_HREF = "/buyer?mode=buyer&tab=discover";
export const SELLER_SIGNUP_HREF = "/join?mode=signup&as=seller";
export const SELLER_DASHBOARD_HREF = "/buyer?mode=seller";
export const SELLER_ONBOARDING_HREF = "/buyer?mode=seller&onboard=1";

// The dashboard, on whichever side they last used: a bare /buyer reopens the
// remembered mode (localStorage "dropyard:mode", app/buyer/page.tsx); a
// SELLER-only account always gets the seller side.
export const DASHBOARD_HREF = "/buyer";

/**
 * Account settings. Buyer-only accounts: the buyer Settings (profile picture,
 * name, email, password, delete account). Everyone who sells: the seller
 * Settings, which opens on the same Account section and also holds the selling
 * preferences. Shared by the account menu and the footer.
 */
export function settingsHref(user: Who): string {
  return user?.role === "BUYER" ? "/buyer?mode=buyer&tab=settings" : "/buyer?mode=seller&tab=settings";
}

/** The same rule as the seller dashboard's needsSellerOnboarding. */
export function isSeller(user: Who): boolean {
  return !!user && user.role !== "BUYER" && !!user.sellerOnboardingDone;
}

export function browseHref(user: Who): string {
  return user ? BROWSE_HREF : BROWSE_SIGNED_OUT_HREF;
}

export function sellerHref(user: Who): string {
  if (!user) return SELLER_SIGNUP_HREF;
  return isSeller(user) ? SELLER_DASHBOARD_HREF : SELLER_ONBOARDING_HREF;
}
