"use client";

// Block a member (lib/blocks.ts): the explanation and a confirm, then, when
// an accepted pickup between you is still to come, the question "Blocking
// cancels it". `preconfirmed` (Report and block) skips the first step and
// shows the report's thanks instead. The same steps and words as the app.

import { useEffect, useRef, useState } from "react";
import { Ban, CheckCircle, X } from "lucide-react";
import { ModalA11y } from "@/components/ModalA11y";
import { ModalPortal } from "@/components/ModalPortal";
import { Z, DIALOG_PANEL } from "@/lib/layers";
import { MC, MF } from "@/components/messages/theme";
import { BLOCK_EXPLAINER, PICKUP_WARNING, PickupPendingError, REPORT_THANKS, blockMember } from "@/lib/blocks";

type Step = "confirm" | "pickup" | "working" | "done";

const btn = (kind: "danger" | "quiet" | "primary", disabled = false) => ({
  minHeight: 44, padding: "10px 18px", borderRadius: 999, fontFamily: MF.head, fontSize: 14, fontWeight: 800,
  cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.7 : 1,
  border: kind === "quiet" ? "1.5px solid " + MC.fawn : "none",
  background: kind === "danger" ? MC.claret : kind === "primary" ? MC.green : MC.paper,
  color: kind === "quiet" ? MC.mink : "#fff",
} as const);

export function BlockDialog({ userId, name, token, preconfirmed = false, onBlocked, onClose }: {
  userId: string;
  /** "First L." */
  name: string;
  token?: string | null;
  /** Report and block: the report went through; block straight away. */
  preconfirmed?: boolean;
  /** Blocked: the caller leaves the screen (back to the feed or the inbox). */
  onBlocked: () => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>(preconfirmed ? "working" : "confirm");
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  async function run(confirm: boolean) {
    setStep("working");
    setError(null);
    try {
      await blockMember(userId, { confirm, token });
      setStep("done");
    } catch (err) {
      if (err instanceof PickupPendingError) { setStep("pickup"); return; }
      setError(err instanceof Error && err.message ? err.message : "Couldn't block. Try again.");
      setStep(confirm ? "pickup" : "confirm");
    }
  }

  // Report and block: no second question unless there's a pickup.
  useEffect(() => {
    if (preconfirmed && !started.current) { started.current = true; void run(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preconfirmed]);

  const busy = step === "working";
  const close = step === "done" ? onBlocked : onClose;
  const heading = step === "done" ? `${name} is blocked` : step === "pickup" ? PICKUP_WARNING : `Block ${name}?`;

  return (
    <ModalPortal>
      <div
        onClick={(e) => { if (e.target === e.currentTarget && !busy) close(); }}
        style={{ position: "fixed", inset: 0, zIndex: Z.modal, background: "rgba(15,54,11,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
      >
        <ModalA11y label={heading} onClose={busy ? null : close} />
        <div className={DIALOG_PANEL} style={{ width: "100%", maxWidth: 440, borderRadius: 18, background: MC.paper, boxShadow: "0 24px 60px rgba(15,54,11,0.25)", padding: "18px 20px 20px" }}>
          <header style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: "50%", background: step === "done" ? MC.greenMist : MC.claretMist, color: step === "done" ? MC.greenDeep : MC.claret, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              {step === "done" ? <CheckCircle size={17} /> : <Ban size={17} />}
            </span>
            <h2 style={{ flex: 1, minWidth: 0, fontFamily: MF.head, fontSize: 18, fontWeight: 900, color: MC.ink, lineHeight: 1.3 }}>{heading}</h2>
            <button type="button" onClick={close} disabled={busy} aria-label="Close" style={{ width: 36, height: 36, borderRadius: "50%", border: "none", background: MC.sand, color: MC.mink, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
              <X size={17} aria-hidden="true" />
            </button>
          </header>

          {preconfirmed && (
            <p role="status" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, fontFamily: MF.body, fontSize: 14, fontWeight: 700, color: MC.greenDeep }}>
              <CheckCircle size={16} aria-hidden="true" /> {REPORT_THANKS}
            </p>
          )}

          <p style={{ marginTop: 10, fontFamily: MF.body, fontSize: 14, lineHeight: 1.5, color: MC.mink }}>
            {step === "done" ? "You won’t see each other’s listings, profiles or conversations. They aren’t told."
              : step === "pickup" ? `Block ${name} and cancel the pickup? They’re told it was cancelled, not why.`
              : step === "working" ? "Blocking…"
              : BLOCK_EXPLAINER}
          </p>
          {error && <p role="alert" style={{ marginTop: 8, fontFamily: MF.body, fontSize: 13, fontWeight: 700, color: MC.claret }}>{error}</p>}

          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 16 }}>
            {step === "done" ? (
              <button type="button" onClick={onBlocked} style={btn("primary")}>Done</button>
            ) : step === "pickup" ? (
              <>
                <button type="button" onClick={onClose} disabled={busy} style={btn("quiet", busy)}>Keep the pickup</button>
                <button type="button" onClick={() => run(true)} disabled={busy} style={btn("danger", busy)}>Block and cancel</button>
              </>
            ) : (
              <>
                <button type="button" onClick={onClose} disabled={busy} style={btn("quiet", busy)}>Cancel</button>
                <button type="button" onClick={() => run(false)} disabled={busy} style={btn("danger", busy)}>{busy ? "Blocking…" : "Block"}</button>
              </>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
