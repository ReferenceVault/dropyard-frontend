"use client";

// Settings → Notifications, for both dashboards (side="buyer" | "seller").
//
//   Where we send alerts: the sign-in email, and a mobile number for text
//   alerts (+1, a code, then Verified with Change / Remove). Text alerts are
//   off until the server has them on (flags.sms): the number is hidden and
//   the Text column says so.
//   A grid: "Notify me about" × Email / Text / Push (stacked rows on phones).
//   Text switches stay locked until a number is verified.
//   A text message preview: the exact words for the selected row, from the
//   server's own builders (GET /api/notification-settings → previews).
//
// The bell (in-app) always gets everything and isn't a switch. Choices are
// saved with PATCH /api/auth/me/preferences, the same as the phone app.
// Colours and type: the dashboards' tokens (components/messages/theme.ts).

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, Lock, Mail, MessageSquare, Smartphone } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { MC, MF } from "@/components/messages/theme";
import { ErrorBanner, Toggle } from "@/components/settings/SettingsFields";

type Channel = "email" | "sms" | "push";
type Side = "buyer" | "seller";

interface Settings {
  flags: { sms: boolean; email: boolean; smsDriver: string | null };
  email: { address: string; verified: boolean };
  phone: null | {
    display: string;
    verified: boolean;
    consentAt: string | null;
    optedOut: boolean;
    pending: null | { expiresAt: string; resendAvailableAt: string; attemptsLeft: number };
  };
  events: { key: string; sides: Side[]; channels: Channel[]; comingSoon: boolean }[];
  prefs: Record<string, Partial<Record<Channel, boolean>>>;
  previews: Record<string, string>;
}

interface Row { key: string; label: string; desc: string }
interface Group { title: string | null; rows: Row[] }

// The mockups' rows and groups.
const GROUPS: Record<Side, Group[]> = {
  buyer: [
    { title: "Claims", rows: [
      { key: "claimAccepted", label: "Claim accepted", desc: "A seller accepted your claim" },
      { key: "claimDeclined", label: "Claim declined", desc: "A seller declined your claim" },
    ] },
    { title: "Offers", rows: [
      { key: "offerAccepted", label: "Offer accepted", desc: "A seller accepted your offer" },
      { key: "counterOffer", label: "Counter-offer received", desc: "A seller countered your offer" },
      { key: "offerDeclined", label: "Offer declined", desc: "A seller declined your offer" },
      { key: "offerExpiring", label: "Offer expiring", desc: "2 hours before a counter-offer runs out" },
    ] },
    { title: "Questions", rows: [
      { key: "questionAnswered", label: "Question answered", desc: "A seller answered your question" },
    ] },
    { title: "Pickup and the Drop", rows: [
      { key: "pickup", label: "Pickup reminders", desc: "The evening before and an hour before" },
      { key: "savedInDrop", label: "Saved item in the Drop", desc: "When the Drop opens with something you saved" },
      { key: "dropOpen", label: "The Drop is open", desc: "Every Saturday at 8 AM ET" },
    ] },
  ],
  seller: [
    { title: null, rows: [
      { key: "itemClaimed", label: "Item claimed", desc: "A buyer claimed one of your listings" },
      { key: "offerReceived", label: "Offer received", desc: "A buyer made or countered an offer" },
      { key: "questionAsked", label: "Question asked", desc: "A buyer asked about one of your listings" },
      { key: "pickup", label: "Pickup reminders", desc: "The evening before and an hour before" },
      { key: "weekly", label: "Weekly summary", desc: "Sunday recap of views and claims" },
    ] },
  ],
};

const CHANNELS: { id: Channel; label: string }[] = [
  { id: "email", label: "Email" },
  { id: "sms", label: "Text" },
  { id: "push", label: "Push" },
];

const head: CSSProperties = { fontFamily: MF.head, fontSize: 10, fontWeight: 800, color: MC.mink, letterSpacing: "0.12em", textTransform: "uppercase" };
const card: CSSProperties = { padding: "20px 22px", borderRadius: 18, border: "1px solid " + MC.fawn, background: MC.paper };
const sectionTitle: CSSProperties = { fontFamily: MF.head, fontSize: 15, fontWeight: 800, color: MC.ink, letterSpacing: "-0.01em" };
const muted: CSSProperties = { fontFamily: MF.body, fontSize: 12, color: MC.mink, lineHeight: 1.45 };
const btn = (primary: boolean, disabled = false): CSSProperties => ({
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 40, padding: "8px 16px", borderRadius: 999,
  border: primary ? "none" : "1px solid " + MC.fawn, background: primary ? (disabled ? MC.fawn : MC.green) : MC.paper,
  color: primary ? (disabled ? "#4F634C" : "#fff") : MC.ink, fontFamily: MF.head, fontSize: 13, fontWeight: 800,
  cursor: disabled ? "not-allowed" : "pointer", whiteSpace: "nowrap",
});

function Badge({ children, tone = "green" }: { children: ReactNode; tone?: "green" | "amber" | "grey" }) {
  const t = tone === "green" ? { bg: MC.greenMist, fg: MC.greenDeep } : tone === "amber" ? { bg: MC.amberMist, fg: MC.amberDeep } : { bg: MC.greyMist, fg: MC.mink };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 9px", borderRadius: 999, background: t.bg, color: t.fg, fontFamily: MF.head, fontSize: 11, fontWeight: 800, whiteSpace: "nowrap" }}>
      {tone === "green" && <Check size={11} strokeWidth={3} aria-hidden="true" />}
      {children}
    </span>
  );
}

function useNarrow(px = 640): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${px - 1}px)`);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [px]);
  return narrow;
}

function secondsUntil(iso: string | null | undefined, now: number): number {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1000));
}

export default function NotificationSettings({ side, onSuccess }: { side: Side; onSuccess?: (msg: string) => void }) {
  const narrow = useNarrow();
  const [s, setS] = useState<Settings | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const groups = GROUPS[side];
  const [selected, setSelected] = useState(groups[0].rows[0].key);

  const load = useCallback(async () => {
    try {
      const data = await apiRequest<Settings>("/api/notification-settings");
      setS(data);
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Couldn't load your notification settings.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const eventDef = useMemo(() => new Map((s?.events ?? []).map((e) => [e.key, e])), [s]);
  const smsOn = !!s?.flags.sms;
  const textsReady = smsOn && !!s?.phone?.verified && !s?.phone?.optedOut;
  const lockReason = !smsOn ? "Text alerts are coming soon" : s?.phone?.optedOut ? "You replied STOP to our texts. Text START to turn them back on." : "Verify a mobile number to turn on text alerts";

  async function toggle(key: string, ch: Channel) {
    if (!s) return;
    const was = !!s.prefs[key]?.[ch];
    const next = { ...s, prefs: { ...s.prefs, [key]: { ...s.prefs[key], [ch]: !was } } };
    setS(next);
    setBusy(`${key}.${ch}`);
    setError("");
    try {
      await apiRequest("/api/auth/me/preferences", { method: "PATCH", body: JSON.stringify({ notificationPrefs: { [key]: { [ch]: !was } } }) });
      onSuccess?.("Notification settings saved.");
    } catch (err) {
      setS(s);
      setError(err instanceof Error ? err.message : "Couldn't save that. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  if (loadError) return <div style={card}><ErrorBanner message={loadError} /></div>;
  if (!s) return <div style={card} aria-busy="true"><p style={muted}>Loading notification settings…</p></div>;

  const cell = (row: Row, ch: Channel) => {
    const def = eventDef.get(row.key);
    if (!def) return null;
    if (!def.channels.includes(ch)) return <span style={{ ...muted, fontSize: 11 }}>Not by text</span>;
    const locked = def.comingSoon || (ch === "sms" && !textsReady);
    const label = `${row.label}, ${ch === "sms" ? "text" : ch}${locked ? ` (${def.comingSoon ? "coming soon" : lockReason})` : ""}`;
    return (
      <span title={locked && !def.comingSoon ? lockReason : undefined} onFocus={() => setSelected(row.key)} style={{ display: "inline-flex" }}>
        <Toggle
          on={!!s.prefs[row.key]?.[ch] && !(ch === "sms" && !textsReady) && !def.comingSoon}
          onClick={() => toggle(row.key, ch)}
          label={label}
          busy={busy === `${row.key}.${ch}`}
          disabled={locked}
        />
      </span>
    );
  };

  const preview = s.previews[selected];
  const selectedRow = groups.flatMap((g) => g.rows).find((r) => r.key === selected);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Where we send alerts */}
      <section aria-labelledby={`ns-where-${side}`} style={card}>
        <h2 id={`ns-where-${side}`} style={sectionTitle}>Where we send alerts</h2>
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 10, background: MC.greenMist, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Mail size={16} color={MC.greenDeep} /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ ...head, marginBottom: 2 }}>Email</p>
              <p style={{ fontFamily: MF.body, fontSize: 14, fontWeight: 600, color: MC.ink, overflowWrap: "anywhere" }}>{s.email.address}</p>
            </div>
            {s.email.verified ? <Badge>Verified</Badge> : <Badge tone="amber">Not verified</Badge>}
          </div>
          <PhoneSection s={s} side={side} reload={load} onSuccess={onSuccess} />
        </div>
      </section>

      {/* The grid */}
      <section aria-labelledby={`ns-grid-${side}`} style={card}>
        <h2 id={`ns-grid-${side}`} style={sectionTitle}>Notify me about</h2>
        <p style={{ ...muted, marginTop: 4 }}>
          Everything also shows in your notifications here (the bell). Push goes to the DropYard app on your phone.
          {!s.flags.email && " Email alerts are on their way: your choices are saved for when they start."}
        </p>
        {!narrow && (
          <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "1fr 72px 72px 72px", gap: 8, padding: "16px 0 10px", borderBottom: "1px solid " + MC.fawn }}>
            <span />
            {CHANNELS.map((c) => (
              <span key={c.id} style={{ ...head, textAlign: "center" }}>
                {c.label}
                {c.id === "sms" && !smsOn && <span style={{ display: "block", fontSize: 9, letterSpacing: "0.06em", marginTop: 2 }}>Soon</span>}
              </span>
            ))}
          </div>
        )}
        {groups.map((g) => (
          <div key={g.title ?? "all"} role="group" aria-label={g.title ?? undefined}>
            {g.title && <p style={{ ...head, color: MC.greenDeep, padding: "14px 0 2px" }}>{g.title}</p>}
            {g.rows.map((r) => {
              const def = eventDef.get(r.key);
              const active = selected === r.key;
              const labelBlock = (
                <button type="button" onClick={() => setSelected(r.key)} aria-pressed={active}
                  style={{ textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer", minWidth: 0 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontFamily: MF.head, fontSize: 13, fontWeight: 700, color: MC.ink }}>{r.label}</span>
                    {def?.comingSoon && <Badge tone="grey">Coming soon</Badge>}
                  </span>
                  <span style={{ display: "block", ...muted, fontSize: 11, marginTop: 2 }}>{r.desc}</span>
                </button>
              );
              return narrow ? (
                <div key={r.key} style={{ padding: "12px 10px", margin: "0 -10px", borderRadius: 12, background: active ? MC.greenWash : "transparent", borderBottom: "1px solid " + MC.fawn }}>
                  {labelBlock}
                  <div style={{ display: "flex", gap: 14, marginTop: 10, flexWrap: "wrap" }}>
                    {CHANNELS.map((c) => (
                      <span key={c.id} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <span aria-hidden="true" style={{ ...head, letterSpacing: "0.06em" }}>{c.label}</span>
                        {cell(r, c.id)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div key={r.key} style={{ display: "grid", gridTemplateColumns: "1fr 72px 72px 72px", gap: 8, alignItems: "center", padding: "11px 10px", margin: "0 -10px", borderRadius: 12, background: active ? MC.greenWash : "transparent" }}>
                  {labelBlock}
                  {CHANNELS.map((c) => <div key={c.id} style={{ display: "flex", justifyContent: "center", textAlign: "center" }}>{cell(r, c.id)}</div>)}
                </div>
              );
            })}
          </div>
        ))}
        {error && <div style={{ marginTop: 12 }}><ErrorBanner message={error} /></div>}
      </section>

      {/* Text message preview */}
      <section aria-labelledby={`ns-preview-${side}`} style={{ ...card, background: MC.sand }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <MessageSquare size={15} color={MC.greenDeep} aria-hidden="true" />
          <h2 id={`ns-preview-${side}`} style={sectionTitle}>Text message preview</h2>
        </div>
        <p style={{ ...muted, marginTop: 4 }}>{selectedRow ? selectedRow.label : ""}{!smsOn && " · text alerts are coming soon"}</p>
        <div aria-live="polite" style={{ marginTop: 12 }}>
          {preview ? (
            <>
              <div style={{ maxWidth: 420, padding: "12px 14px", borderRadius: 16, borderBottomLeftRadius: 4, background: MC.bubbleIn, border: "1px solid " + MC.fawn, fontFamily: MF.body, fontSize: 14, lineHeight: 1.45, color: MC.ink, overflowWrap: "anywhere" }}>
                {preview}
              </div>
              <p style={{ ...muted, fontSize: 11, marginTop: 6 }}>{preview.length} of 160 characters. Names and items here are examples.</p>
            </>
          ) : (
            <p style={muted}>{eventDef.get(selected)?.channels.includes("sms") === false ? "This one isn't sent by text." : "No text for this one."}</p>
          )}
        </div>
      </section>
    </div>
  );
}

// ─── The mobile number ───────────────────────────────────────────────────

function PhoneSection({ s, side, reload, onSuccess }: { s: Settings; side: Side; reload: () => Promise<void>; onSuccess?: (msg: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [number, setNumber] = useState("");
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const codeRef = useRef<HTMLInputElement>(null);
  const id = (x: string) => `ns-${side}-${x}`;

  const pending = s.phone && !s.phone.verified ? s.phone.pending : null;
  const resendIn = secondsUntil(pending?.resendAvailableAt, now);
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [pending]);

  const icon = (
    <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 10, background: MC.greenMist, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <Smartphone size={16} color={MC.greenDeep} />
    </span>
  );
  const note = <p style={{ ...muted, fontSize: 11 }}>Reply STOP to any DropYard text to opt out. Message and data rates may apply.</p>;

  // Texts off on the server: no number to collect yet.
  if (!s.flags.sms) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {icon}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ ...head, marginBottom: 2 }}>Mobile number (for text alerts)</p>
          <p style={{ ...muted, display: "flex", alignItems: "center", gap: 6 }}><Lock size={12} aria-hidden="true" /> Text alerts coming soon</p>
        </div>
      </div>
    );
  }

  async function run(label: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(label);
    setError("");
    try {
      await fn();
      await reload();
      if (ok) onSuccess?.(ok);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      return false;
    } finally {
      setBusy(null);
      setNow(Date.now());
    }
  }

  const sendCode = async (phone: string) => {
    const done = await run("send", () => apiRequest("/api/notification-settings/phone", { method: "POST", body: JSON.stringify({ phone, consent: true }) }));
    if (done) { setEditing(false); setCode(""); setTimeout(() => codeRef.current?.focus(), 50); }
  };

  const showForm = editing || !s.phone;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {icon}
        <div style={{ flex: 1, minWidth: 160 }}>
          <p style={{ ...head, marginBottom: 2 }}>Mobile number (for text alerts)</p>
          {s.phone && !editing
            ? <p style={{ fontFamily: MF.body, fontSize: 14, fontWeight: 600, color: MC.ink }}>+1 {s.phone.display}</p>
            : <p style={muted}>Get time-sensitive alerts by text.</p>}
        </div>
        {s.phone?.verified && !editing && (s.phone.optedOut ? <Badge tone="amber">Texts off (STOP)</Badge> : <Badge>Verified</Badge>)}
        {s.phone && !editing && (
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" style={btn(false)} onClick={() => { setEditing(true); setNumber(""); setConsent(false); setError(""); }}>Change</button>
            <button type="button" style={btn(false, busy === "remove")} disabled={busy === "remove"}
              onClick={() => run("remove", () => apiRequest("/api/notification-settings/phone", { method: "DELETE" }), "Mobile number removed.")}>Remove</button>
          </div>
        )}
      </div>

      {s.phone?.optedOut && !editing && (
        <p style={{ ...muted, color: MC.amberDeep }}>You replied STOP, so we don&apos;t text this number. Text START to DropYard to turn texts back on.</p>
      )}

      {showForm && (
        <form onSubmit={(e) => { e.preventDefault(); if (consent && number.trim()) void sendCode(number); }}
          style={{ display: "flex", flexDirection: "column", gap: 10, paddingLeft: 46 }}>
          <label htmlFor={id("number")} style={{ ...head }}>Mobile number</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "stretch", border: "1px solid " + MC.smoke, borderRadius: 12, overflow: "hidden", background: MC.paper, flex: "1 1 200px", maxWidth: 280 }}>
              <span aria-hidden="true" style={{ display: "flex", alignItems: "center", padding: "0 10px", background: MC.greyMist, fontFamily: MF.head, fontSize: 14, fontWeight: 700, color: MC.ink }}>+1</span>
              <input id={id("number")} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="613 555 0123" value={number}
                onChange={(e) => { setNumber(e.target.value); setError(""); }}
                aria-describedby={id("number-help")}
                style={{ flex: 1, minWidth: 0, border: "none", outline: "none", padding: "10px 12px", fontFamily: MF.body, fontSize: 14, color: MC.ink }} />
            </div>
            <button type="submit" style={btn(true, !consent || !number.trim() || busy === "send")} disabled={!consent || !number.trim() || busy === "send"}>
              {busy === "send" ? "Sending…" : "Send code"}
            </button>
            {editing && <button type="button" style={btn(false)} onClick={() => { setEditing(false); setError(""); }}>Cancel</button>}
          </div>
          <p id={id("number-help")} style={{ ...muted, fontSize: 11 }}>Canadian mobile numbers only.</p>
          <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontFamily: MF.body, fontSize: 12, color: MC.ink, lineHeight: 1.45, cursor: "pointer" }}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 2, width: 16, height: 16, accentColor: MC.green, flexShrink: 0 }} />
            <span>I agree to receive text alerts from DropYard at this number, for the alerts I turn on below. I can reply STOP at any time.</span>
          </label>
          {note}
        </form>
      )}

      {pending && !editing && (
        <form onSubmit={(e) => { e.preventDefault(); if (/^\d{6}$/.test(code)) void run("verify", () => apiRequest("/api/notification-settings/phone/verify", { method: "POST", body: JSON.stringify({ code }) }), "Mobile number verified."); }}
          style={{ display: "flex", flexDirection: "column", gap: 8, paddingLeft: 46 }}>
          <label htmlFor={id("code")} style={head}>6-digit code</label>
          <p style={{ ...muted, fontSize: 11, marginTop: -4 }}>We texted it to +1 {s.phone?.display}. It works for 10 minutes.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input ref={codeRef} id={id("code")} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code}
              onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
              style={{ width: 130, border: "1px solid " + MC.smoke, borderRadius: 12, padding: "10px 12px", fontFamily: MF.head, fontSize: 18, letterSpacing: "0.3em", color: MC.ink }} />
            <button type="submit" style={btn(true, code.length !== 6 || busy === "verify")} disabled={code.length !== 6 || busy === "verify"}>{busy === "verify" ? "Checking…" : "Verify"}</button>
            <button type="button" style={btn(false, resendIn > 0 || busy === "send")} disabled={resendIn > 0 || busy === "send"}
              onClick={() => run("send", () => apiRequest("/api/notification-settings/phone", { method: "POST", body: JSON.stringify({ phone: s.phone!.display, consent: true }) }))}>
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
            </button>
          </div>
          {note}
        </form>
      )}

      {s.phone?.verified && !editing && !s.phone.optedOut && <div style={{ paddingLeft: 46 }}>{note}</div>}
      {error && <div style={{ paddingLeft: 46 }} role="alert"><ErrorBanner message={error} /></div>}
    </div>
  );
}
