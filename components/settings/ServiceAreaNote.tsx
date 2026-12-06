"use client";

// Live verdict under a postal-code field: seller onboarding and Settings →
// Address. Four states, because "we don't serve you yet" and "that isn't a
// postal code" need different answers: one is a product boundary, the other
// a typo. Moved here from the seller dashboard so both forms say it the same
// way.

import { AlertCircle, Check, MapPin } from "lucide-react";
import { MC, MF } from "@/components/messages/theme";
import { SUPPORT_EMAIL, type ServiceAreaResult } from "@/lib/barrhaven";

/** The amber note's border (the dashboards' amberSoft). */
const AMBER_SOFT = "#FFE4C4";

export function ServiceAreaNote({ area, place, id }: { area: ServiceAreaResult; place?: string; id?: string }) {
  if (area.status === "partial") {
    return (
      <p id={id} style={{ fontFamily: MF.body, fontSize: 11, color: MC.mink, marginTop: 5 }}>
        We&rsquo;re live in Barrhaven — K2J, plus the K2G and K2R edges.
      </p>
    );
  }

  if (area.status === "invalid") {
    return (
      <p id={id} style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: MF.body, fontSize: 11, color: MC.claret, marginTop: 6 }}>
        <AlertCircle size={13} aria-hidden/> That doesn&rsquo;t look like a postal code. Try K2J 4A8.
      </p>
    );
  }

  if (area.status === "outside") {
    return (
      <div id={id} style={{ marginTop: 8, padding: "11px 13px", borderRadius: 12, background: MC.amberMist, border: "1px solid " + AMBER_SOFT }}>
        <p style={{ display: "flex", alignItems: "flex-start", gap: 7, fontFamily: MF.head, fontSize: 13, fontWeight: 800, color: MC.amberDeep, marginBottom: 4 }}>
          <MapPin size={14} style={{ marginTop: 1, flexShrink: 0 }} aria-hidden/>
          DropYard isn&rsquo;t in {place || area.fsa} yet
        </p>
        <p style={{ fontFamily: MF.body, fontSize: 12, color: MC.mink, lineHeight: 1.5 }}>
          We&rsquo;re Barrhaven-only while the first Drops find their feet. Email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}?subject=DropYard%20in%20${encodeURIComponent(place || area.fsa || "my area")}`} style={{ color: MC.green, fontWeight: 700 }}>
            {SUPPORT_EMAIL}
          </a>{" "}
          and tell us where you are — it genuinely decides where we go next.
        </p>
      </div>
    );
  }

  return (
    <p id={id} style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: MF.body, fontSize: 11, color: MC.greenDeep, marginTop: 6, fontWeight: 600 }}>
      <Check size={13} strokeWidth={3} aria-hidden/>
      {area.status === "core"
        ? `${area.fsa} — you're in the Barrhaven Drop.`
        : `${area.fsa} — Barrhaven edge, you're in.`}
    </p>
  );
}
