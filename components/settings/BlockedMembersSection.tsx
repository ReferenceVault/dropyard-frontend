"use client";

// Settings › Blocked members, on both dashboards (and the app's Settings ›
// Blocked members): everyone I blocked, newest first, with Unblock (a short
// confirm first). Unblocking brings back their listings, profile and our
// conversation; claims that ended stay ended. Reloads when the list changes
// anywhere (lib/blocks.ts onBlocksChanged).

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { Ban } from "lucide-react";
import { UserAvatar } from "@/components/UserAvatar";
import { MC, MF } from "@/components/messages/theme";
import { listBlockedMembers, onBlocksChanged, unblockMember, type BlockedMember } from "@/lib/blocks";

const card: CSSProperties = { padding: "20px 22px", borderRadius: 18, border: "1px solid " + MC.fawn, background: MC.paper };
const muted: CSSProperties = { fontFamily: MF.body, fontSize: 13, color: MC.mink, lineHeight: 1.5 };
const btn = (kind: "quiet" | "primary", disabled = false): CSSProperties => ({
  minHeight: 40, padding: "8px 16px", borderRadius: 999, fontFamily: MF.head, fontSize: 13, fontWeight: 800, whiteSpace: "nowrap",
  cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.7 : 1,
  border: kind === "quiet" ? "1px solid " + MC.fawn : "none", background: kind === "primary" ? MC.green : MC.paper, color: kind === "primary" ? "#fff" : MC.ink,
});
const SR_ONLY: CSSProperties = { position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0 };
const MONTH = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric" });

/**
 * heading: show the section's own title. Off where the page already titles
 * the section (seller Settings): it stays for screen readers, out of sight,
 * so the title doesn't appear twice.
 */
export default function BlockedMembersSection({ onSuccess, heading = true }: { onSuccess?: (msg: string) => void; heading?: boolean }) {
  const [list, setList] = useState<BlockedMember[] | null>(null);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await listBlockedMembers());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load your blocked members.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => onBlocksChanged(() => { void load(); }), [load]);

  async function unblock(m: BlockedMember) {
    setBusy(m.userId);
    setError("");
    try {
      await unblockMember(m.userId);
      setAsking(null);
      onSuccess?.(`${m.name} is unblocked.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't unblock. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section id="blocked" aria-labelledby="blocked-members-heading" style={{ ...card, scrollMarginTop: 88 }}>
      <h2 id="blocked-members-heading" style={heading ? { display: "flex", alignItems: "center", gap: 8, fontFamily: MF.head, fontSize: 15, fontWeight: 800, color: MC.ink } : SR_ONLY}>
        <Ban size={16} color={MC.mink} aria-hidden="true" /> Blocked members
      </h2>
      <p style={{ ...muted, marginTop: heading ? 4 : 0 }}>
        You and the people here don&rsquo;t see each other&rsquo;s listings, profiles or conversations, and can&rsquo;t message, claim, offer, ask or save each other&rsquo;s listings. They aren&rsquo;t told.
      </p>
      {error && <p role="alert" style={{ ...muted, color: MC.claret, fontWeight: 700, marginTop: 10 }}>{error}</p>}
      {list === null && !error ? (
        <p style={{ ...muted, marginTop: 14 }} aria-busy="true">Loading…</p>
      ) : list && list.length === 0 ? (
        <p style={{ ...muted, marginTop: 14 }}>You haven&rsquo;t blocked anyone.</p>
      ) : (
        <ul style={{ listStyle: "none", margin: "14px 0 0", padding: 0 }}>
          {(list ?? []).map((m, i) => (
            <li key={m.userId} style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "12px 0", borderTop: i ? "1px solid " + MC.fawn : "none" }}>
              <UserAvatar avatar={m.avatar} name={m.name} size={40} decorative />
              <div style={{ flex: "1 1 140px", minWidth: 0 }}>
                <p style={{ fontFamily: MF.head, fontSize: 14, fontWeight: 800, color: MC.ink }}>{m.name}</p>
                <p style={{ ...muted, fontSize: 12 }}>Blocked {MONTH.format(new Date(m.blockedAt))}</p>
              </div>
              {asking === m.userId ? (
                <div role="group" aria-label={`Unblock ${m.name}?`} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ ...muted, fontSize: 12 }}>Unblock {m.name}? They aren&rsquo;t told.</span>
                  <button type="button" onClick={() => unblock(m)} disabled={busy === m.userId} style={btn("primary", busy === m.userId)}>{busy === m.userId ? "Unblocking…" : "Unblock"}</button>
                  <button type="button" onClick={() => setAsking(null)} disabled={busy === m.userId} style={btn("quiet")}>Cancel</button>
                </div>
              ) : (
                <button type="button" onClick={() => setAsking(m.userId)} aria-label={`Unblock ${m.name}`} style={btn("quiet")}>Unblock</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
