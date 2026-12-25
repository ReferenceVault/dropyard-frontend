"use client";

// Settings → Address, on both dashboards. Shows where the account lives and
// changes it with the same questions, in the same order, as signup:
//   postal code   → in our area at all? (lib/barrhaven, checked as you type;
//                   the backend checks again and refuses anything outside)
//   neighbourhood → which part of Barrhaven, from the fixed list
//   pickup address (sellers only) → private; only ever shown to a buyer
//                   whose claim was accepted, in their chat
// Saved by PUT /api/auth/me/address. A seller with accepted pickups still to
// come is told first how many buyers will get the new address (in their chat,
// with a notification), and confirms.

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { ChevronDown, MapPin, Pencil } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { MC, MF } from "@/components/messages/theme";
import {
  BARRHAVEN_NEIGHBOURHOODS,
  findNeighbourhood,
  formatPostalCode,
  groupedNeighbourhoodOptions,
  neighbourhoodsForFsa,
  serviceAreaForPostalCode,
} from "@/lib/barrhaven";
import { ErrorBanner, Field, Input, DISABLED_TEXT, useFieldIds } from "./SettingsFields";
import { ServiceAreaNote } from "./ServiceAreaNote";
import { neighbourhoodLabel } from "@/lib/neighbourhoodLabel";

export interface AddressUser {
  postalCode?: string | null;
  neighborhood?: string | null;
  zone?: string | null;
  defaultPickupAddress?: string | null;
  sellerOnboardingDone?: boolean;
}

type Props = {
  user: AddressUser | null | undefined;
  /** Sellers also have a pickup address; buyers only an area. */
  seller: boolean;
  onSuccess?: (message: string) => void;
  /** The dashboard's card frame (each Settings page has its own). */
  frameStyle?: CSSProperties;
  /** Show the "Address" heading inside the card (the buyer page's cards have one). */
  heading?: boolean;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const selectStyle = (enabled: boolean, filled: boolean): CSSProperties => ({
  width: "100%", padding: "10px 38px 10px 14px", borderRadius: 10,
  border: "1.5px solid " + MC.fawn, background: enabled ? MC.paper : MC.sand,
  fontFamily: MF.body, fontSize: 14, fontWeight: 500, color: enabled && filled ? MC.ink : MC.ash,
  outline: "none", appearance: "none", cursor: enabled ? "pointer" : "not-allowed", boxSizing: "border-box",
});

const button = (kind: "primary" | "quiet" | "outline", disabled = false): CSSProperties => ({
  minHeight: 44, padding: "0 18px", borderRadius: 12, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
  fontFamily: MF.head, fontSize: 14, fontWeight: 800, cursor: disabled ? "not-allowed" : "pointer",
  border: kind === "primary" ? "none" : "1.5px solid " + (kind === "outline" ? MC.green : MC.fawn),
  background: kind === "primary" ? (disabled ? MC.fawn : MC.green) : MC.paper,
  color: kind === "primary" ? (disabled ? DISABLED_TEXT : "#FFFFFF") : kind === "outline" ? MC.greenDeep : MC.ink,
});

export default function AddressSection({ user, seller, onSuccess, frameStyle, heading = false }: Props) {
  const { refreshUser } = useAuth();
  const savedHood = findNeighbourhood(user?.neighborhood);
  const [editing, setEditing] = useState(false);
  const [postalCode, setPostalCode] = useState("");
  const [neighborhoodId, setNeighborhoodId] = useState("");
  const [street, setStreet] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // Pending pickups that will be told, once a seller presses Save.
  const [confirmCount, setConfirmCount] = useState<number | null>(null);
  const changeRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const noteId = useId();

  const area = serviceAreaForPostalCode(postalCode);
  const optionGroups = useMemo(() => groupedNeighbourhoodOptions(area.fsa), [area.fsa]);
  const selected = BARRHAVEN_NEIGHBOURHOODS.find((n) => n.id === neighborhoodId) ?? null;

  function startEditing() {
    setPostalCode(formatPostalCode(user?.postalCode ?? ""));
    setNeighborhoodId(savedHood?.id ?? "");
    setStreet(user?.defaultPickupAddress ?? "");
    setError("");
    setConfirmCount(null);
    hoodTouched.current = Boolean(savedHood);
    setEditing(true);
  }
  function stopEditing() {
    setEditing(false);
    setConfirmCount(null);
    setError("");
  }
  // Focus follows the form: into it on open, back to "Change address" on close.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing && !wasEditing.current) formRef.current?.querySelector("input")?.focus();
    if (!editing && wasEditing.current) changeRef.current?.focus();
    wasEditing.current = editing;
  }, [editing]);
  useEffect(() => { if (confirmCount !== null) confirmRef.current?.focus(); }, [confirmCount]);

  // One FSA, one neighbourhood (K2G → Davidson Heights): pick it, as signup
  // does, unless one was chosen already.
  const hoodTouched = useRef(false);
  useEffect(() => {
    if (!editing || hoodTouched.current || !area.inServiceArea) return;
    const candidates = neighbourhoodsForFsa(area.fsa);
    if (candidates.length === 1) setNeighborhoodId(candidates[0].id);
  }, [editing, area.fsa, area.inServiceArea]);

  // Name the place we don't serve yet, as signup does. Debounced; silent on failure.
  const [outsidePlace, setOutsidePlace] = useState("");
  useEffect(() => {
    if (area.status !== "outside" || !area.fsa) { setOutsidePlace(""); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const data = await apiRequest<{ place?: string }>(`/api/geo/postal?code=${encodeURIComponent(area.fsa!)}`);
        if (!cancelled && data?.place) setOutsidePlace(data.place);
      } catch {
        if (!cancelled) setOutsidePlace("");
      }
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [area.status, area.fsa]);

  const streetChanged = seller && street.trim() !== (user?.defaultPickupAddress ?? "").trim();
  const dirty = postalCode.replace(/\s/g, "") !== (user?.postalCode ?? "").replace(/\s/g, "").toUpperCase()
    || neighborhoodId !== (savedHood?.id ?? "")
    || streetChanged;

  // Same checks as signup, in the same order.
  function problem(): string {
    if (!area.inServiceArea) return area.status === "outside" ? "That postal code is outside Barrhaven." : "Enter your Barrhaven postal code.";
    if (seller && !selected) return "Choose your neighbourhood.";
    if (seller && street.trim().length < 5) return "Enter a pickup address.";
    return "";
  }

  async function save() {
    setSaving(true); setError("");
    try {
      const res = await apiRequest<{ pickupsInformed?: number; listingsUpdated?: number }>("/api/auth/me/address", {
        method: "PUT",
        body: JSON.stringify({
          postalCode: postalCode.trim(),
          neighborhood: selected?.name ?? "",
          ...(seller ? { defaultPickupAddress: street.trim() } : {}),
        }),
      });
      await refreshUser();
      const told = res?.pickupsInformed ?? 0;
      setEditing(false);
      setConfirmCount(null);
      onSuccess?.(told > 0
        ? `Address updated. ${plural(told, "buyer", "buyers")} with a pickup coming up got the new address.`
        : "Address updated.");
    } catch (err) {
      setConfirmCount(null);
      setError(err instanceof Error ? err.message : "Could not save your address.");
    } finally {
      setSaving(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const p = problem();
    if (p) { setError(p); return; }
    setError("");
    // Before a seller's pickup address changes: who will be told?
    if (streetChanged) {
      setSaving(true);
      let count = 0;
      try {
        count = (await apiRequest<{ count?: number }>("/api/auth/me/address/pending-pickups"))?.count ?? 0;
      } catch {
        count = 0; // the save itself still tells them; the question just can't say how many
      } finally {
        setSaving(false);
      }
      if (count > 0) { setConfirmCount(count); return; }
    }
    await save();
  }

  // The summary shows "Barrhaven" for the catch-all; the picker keeps the full name.
  const hood = neighbourhoodLabel(savedHood?.name ?? user?.neighborhood);
  const rows: Array<[string, string]> = [
    ...(seller ? [["Pickup address", user?.defaultPickupAddress?.trim() || "Not set"] as [string, string]] : []),
    ["Postal code", user?.postalCode ? formatPostalCode(user.postalCode) : "Not set"],
    ["Neighbourhood", hood || "Not set"],
  ];

  return (
    <section aria-labelledby={headingId} style={{ display: "flex", flexDirection: "column", gap: 16, ...frameStyle }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <h2 id={headingId} style={heading
            ? { fontFamily: MF.head, fontSize: 16, fontWeight: 800, color: MC.ink, letterSpacing: "-0.01em" }
            : { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>
            Address
          </h2>
          <p style={{ fontFamily: MF.body, fontSize: 13, color: MC.mink, lineHeight: 1.5, marginTop: heading ? 4 : 0 }}>
            {seller
              ? "Where you live and where buyers collect. Buyers only ever see your neighbourhood; the pickup address goes only to a buyer whose claim you accepted."
              : "Your part of Barrhaven. It's how we work out how far away each item is."}
          </p>
        </div>
      </div>

      {!editing && (
        <>
          <dl style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10, padding: "14px 16px", borderRadius: 12, background: MC.sand, border: "1px solid " + MC.fawn }}>
            {rows.map(([label, value]) => (
              <div key={label} style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
                <dt style={{ flex: "0 0 132px", fontFamily: MF.head, fontSize: 10, fontWeight: 800, color: MC.ash, letterSpacing: "0.14em", textTransform: "uppercase" }}>{label}</dt>
                <dd style={{ flex: "1 1 160px", minWidth: 0, fontFamily: MF.head, fontSize: 14, fontWeight: 700, color: value === "Not set" ? MC.ash : MC.ink, overflowWrap: "anywhere" }}>{value}</dd>
              </div>
            ))}
          </dl>
          <div>
            <button ref={changeRef} type="button" onClick={startEditing} style={button("outline")}>
              <Pencil size={15} aria-hidden/> Change address
            </button>
          </div>
        </>
      )}

      {editing && (
        <form ref={formRef} onSubmit={submit} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Field label="Postal code">
            <Input
              value={postalCode}
              onChange={(e) => setPostalCode(formatPostalCode(e.target.value))}
              placeholder="K2J 4A8"
              maxLength={7}
              inputMode="text" autoComplete="postal-code" autoCapitalize="characters"
              aria-describedby={noteId}
              disabled={saving}
              style={{ letterSpacing: "0.08em" }}
            />
            <ServiceAreaNote area={area} place={outsidePlace} id={noteId}/>
          </Field>

          <NeighbourhoodField
            value={neighborhoodId}
            onChange={(v) => { hoodTouched.current = v.length > 0; setNeighborhoodId(v); }}
            enabled={area.inServiceArea && !saving}
            groups={optionGroups}
            optional={!seller}
            helper={selected ? selected.landmark : "Barrhaven is one Drop, but buyers sort by how close you are. Pick the part you actually live in."}
          />

          {seller && (
            <Field label="Pickup address" helper="Private. You get to share your pickup address with the buyer.">
              <Input
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                placeholder="123 Longfields Dr, Barrhaven"
                autoComplete="street-address"
                maxLength={200}
                disabled={!area.inServiceArea || saving}
                style={{ background: area.inServiceArea ? MC.paper : MC.sand }}
              />
            </Field>
          )}

          {error && <ErrorBanner message={error}/>}

          {confirmCount !== null ? (
            <div role="alertdialog" aria-modal="false" aria-labelledby={headingId + "-confirm"} style={{ padding: "14px 16px", borderRadius: 12, background: MC.amberMist, border: "1px solid #FFE4C4", display: "flex", flexDirection: "column", gap: 12 }}>
              <p id={headingId + "-confirm"} style={{ fontFamily: MF.body, fontSize: 14, color: MC.ink, lineHeight: 1.5 }}>
                <strong style={{ fontFamily: MF.head, fontWeight: 800 }}>
                  {plural(confirmCount, "buyer has", "buyers have")} a pickup coming up.
                </strong>{" "}
                {confirmCount === 1 ? "They'll" : "They'll each"} get the new pickup address in your chat, and a notification that it changed.
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button ref={confirmRef} type="button" onClick={save} disabled={saving} style={button("primary", saving)}>
                  {saving ? "Saving..." : "Update and tell " + (confirmCount === 1 ? "them" : "them all")}
                </button>
                <button type="button" onClick={() => setConfirmCount(null)} disabled={saving} style={button("quiet", saving)}>Keep editing</button>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button type="submit" disabled={saving || !dirty} style={button("primary", saving || !dirty)}>
                <MapPin size={15} aria-hidden/> {saving ? "Saving..." : "Save address"}
              </button>
              <button type="button" onClick={stopEditing} disabled={saving} style={button("quiet", saving)}>Cancel</button>
              {!dirty && !saving && <span style={{ fontFamily: MF.body, fontSize: 12, color: MC.ash }}>Change something to save.</span>}
            </div>
          )}
        </form>
      )}
    </section>
  );
}

function NeighbourhoodField({ value, onChange, enabled, groups, optional, helper }: {
  value: string;
  onChange: (v: string) => void;
  enabled: boolean;
  groups: ReturnType<typeof groupedNeighbourhoodOptions>;
  optional: boolean;
  helper: string;
}) {
  return (
    <Field label={optional ? "Neighbourhood (optional)" : "Neighbourhood"} helper={helper}>
      <SelectWithIds value={value} onChange={onChange} enabled={enabled} groups={groups}/>
    </Field>
  );
}

// A <select> takes the Field's label and helper ids itself (useFieldIds).
function SelectWithIds({ value, onChange, enabled, groups }: {
  value: string;
  onChange: (v: string) => void;
  enabled: boolean;
  groups: ReturnType<typeof groupedNeighbourhoodOptions>;
}) {
  const ids = useFieldIds();
  return (
    <div style={{ position: "relative" }}>
      <select
        id={ids?.id}
        aria-describedby={ids?.helperId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={!enabled}
        style={selectStyle(enabled, !!value)}
      >
        <option value="">{enabled ? "Choose your neighbourhood…" : "Enter a Barrhaven postal code first"}</option>
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </optgroup>
        ))}
      </select>
      <ChevronDown size={16} aria-hidden style={{ position: "absolute", right: 13, top: "50%", transform: "translateY(-50%)", color: MC.ash, pointerEvents: "none" }}/>
    </div>
  );
}
