import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { ogCard, ogOpensText, ogPrice, ogTitle, ogVersion, type OgItem } from "@/lib/ogImage";

/**
 * GET /item/<id>/og?v=<version>: the item's share image (Open Graph), the
 * picture WhatsApp, iMessage, Facebook and Slack show under a shared link.
 * 1200×630 JPEG, well under WhatsApp's limit (it skips big or slow images:
 * the page used to point at the raw S3 photo, often 3 MB+).
 *   photo    the first photo (cover-cropped), the title (two lines at most),
 *            the price ("Free" in the brand red) and the DropYard mark
 *   queued   a branded card: "Sneak Peek · Opens Sat 8:00 AM ET"
 *   gone     sold or taken down: a branded card, "No longer available"
 *   nophoto  a branded card with the title and the price
 * Not found or removed: the generic DropYard card. Never the seller's name,
 * address or postal code.
 *
 * Public: no session (the API's GET /api/items/:id is optionalAuth), nothing
 * in proxy.ts or robots stands in the crawlers' way. Cached: with ?v= (the
 * item page's metadata adds it, lib/ogImage.ts ogVersion: photo, title,
 * price, status) the URL changes whenever the image would, so it is cached
 * for a day in browsers and a week in shared caches; without it, briefly.
 */

export const runtime = "nodejs";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const W = 1200, H = 630;
const C = {
  forest: "#0F360B", green: "#33802B", pale: "#F3F8F3", line: "#D4DDD3", muted: "#5F755C",
  red: "#CC3B2A", orange: "#F99605", orangeDeep: "#A35C00", cream: "#FFF6E8", white: "#FFFFFF",
};

type Sharp = typeof import("sharp");
let sharpLoad: Promise<Sharp | null> | null = null;
/** sharp (a dependency): shrinks the photo and makes the JPEG. Should it ever fail to load, the image is a PNG and the photo isn't shrunk first. */
function getSharp(): Promise<Sharp | null> {
  sharpLoad ??= import("sharp").then((m) => (m.default ?? m) as Sharp).catch(() => null);
  return sharpLoad;
}

type Font = { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" };
let fontLoad: Promise<Font[]> | null = null;
/**
 * Instrument Sans (the site's face), from the repo (assets/fonts, SIL Open
 * Font License, OFL.txt there): TrueType, which the renderer reads. Read once
 * per server, never downloaded. [] → next/og's own Noto Sans.
 */
function getFonts(): Promise<Font[]> {
  fontLoad ??= Promise.all(([400, 700] as const).map(async (weight): Promise<Font> => {
    const buf = await readFile(path.join(process.cwd(), "assets", "fonts", `InstrumentSans-${weight}.ttf`));
    return { name: "Instrument Sans", data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, weight, style: "normal" };
  })).catch(() => { fontLoad = null; return []; });
  return fontLoad;
}

let logoLoad: Promise<string | null> | null = null;
/** The wordmark (public/logo-wordmark.png, 1520×376), as a data URL. */
function getLogo(): Promise<string | null> {
  logoLoad ??= readFile(path.join(process.cwd(), "public", "logo-wordmark.png"))
    .then(async (buf) => {
      const sharp = await getSharp();
      const small = sharp ? await sharp(buf).resize({ width: 520 }).png().toBuffer() : buf;
      return "data:image/png;base64," + small.toString("base64");
    })
    .catch(() => null);
  return logoLoad;
}

async function fetchItem(id: string): Promise<OgItem | null> {
  try {
    const res = await fetch(`${API_BASE}/api/items/${encodeURIComponent(id)}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    return ((await res.json())?.item as OgItem) ?? null;
  } catch {
    return null;
  }
}

/** When the next Drop opens (a queued item opens then). */
async function fetchOpensAt(): Promise<string | null> {
  try {
    const d = await fetch(`${API_BASE}/api/drop/current`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(3000) }).then((r) => r.json());
    const now = Date.now();
    const times = [d?.drop?.liveStart, d?.nextDrop?.liveStart].filter((t): t is string => typeof t === "string" && Date.parse(t) > now);
    return times.sort()[0] ?? null;
  } catch {
    return null;
  }
}

/** The first photo, cover-cropped to the card's photo square and shrunk, as a data URL. */
async function photoData(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const sharp = await getSharp();
    if (!sharp) return url;
    try {
      // failOn "none": phones save the odd slightly damaged file (a PNG with a
      // bad chunk) that viewers show fine; read it the same way.
      const out = await sharp(buf, { failOn: "none" }).rotate().resize(H, H, { fit: "cover", position: "attention" }).jpeg({ quality: 82 }).toBuffer();
      return "data:image/jpeg;base64," + out.toString("base64");
    } catch {
      // Still unreadable here: let the renderer try the photo itself.
      return url;
    }
  } catch {
    return null;
  }
}

function Logo({ src, width }: { src: string | null; width: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- next/og renders plain <img>
  return src ? <img src={src} width={width} height={Math.round(width * 376 / 1520)} alt="" /> : <div style={{ fontSize: 40, fontWeight: 700, color: C.forest }}>DropYard</div>;
}

function Pill({ text, tone }: { text: string; tone: "orange" | "grey" }) {
  const s = tone === "orange" ? { background: C.cream, color: C.orangeDeep, border: `2px solid ${C.orange}` } : { background: C.white, color: C.muted, border: `2px solid ${C.line}` };
  return <div style={{ display: "flex", alignSelf: "flex-start", padding: "10px 22px", borderRadius: 999, fontSize: 28, fontWeight: 700, ...s }}>{text}</div>;
}

function Title({ text, size }: { text: string; size: number }) {
  return <div style={{ display: "block", fontSize: size, fontWeight: 700, lineHeight: 1.15, color: C.forest, lineClamp: 2, overflow: "hidden" }}>{text}</div>;
}

function Price({ price, size }: { price: number; size: number }) {
  return <div style={{ display: "flex", fontSize: size, fontWeight: 700, color: price === 0 ? C.red : C.green, lineHeight: 1 }}>{ogPrice(price)}</div>;
}

const footer = <div style={{ display: "flex", fontSize: 24, color: C.muted }}>Local finds from your neighbours · dropyard.app</div>;

function PhotoCard({ item, photo, logo }: { item: OgItem; photo: string; logo: string | null }) {
  return (
    <div style={{ display: "flex", width: W, height: H, background: C.pale }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- next/og renders plain <img> */}
      <img src={photo} width={H} height={H} alt="" style={{ objectFit: "cover" }} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: W - H, padding: "48px 48px 40px", borderLeft: `6px solid ${C.green}` }}>
        <Logo src={logo} width={230} />
        <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          <Title text={ogTitle(item.title, 58)} size={50} />
          <Price price={item.price} size={76} />
        </div>
        {footer}
      </div>
    </div>
  );
}

function BrandCard({ title, price, pill, logo }: { title: string | null; price: number | null; pill: { text: string; tone: "orange" | "grey" } | null; logo: string | null }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: W, height: H, padding: "56px 72px 48px", background: C.pale, borderTop: `14px solid ${C.green}` }}>
      <Logo src={logo} width={300} />
      <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
        {pill ? <Pill text={pill.text} tone={pill.tone} /> : null}
        {title ? <Title text={ogTitle(title, 80)} size={64} /> : <div style={{ display: "flex", fontSize: 64, fontWeight: 700, color: C.forest }}>From one home to another</div>}
        {price !== null ? <Price price={price} size={72} /> : null}
      </div>
      {footer}
    </div>
  );
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [item, fonts, logo, sharp] = await Promise.all([fetchItem(id), getFonts(), getLogo(), getSharp()]);
  const card = item ? ogCard(item) : null;

  let body;
  if (!item || !card) {
    body = <BrandCard title={null} price={null} pill={null} logo={logo} />;
  } else if (card === "gone") {
    body = <BrandCard title={item.title} price={null} pill={{ text: "No longer available", tone: "grey" }} logo={logo} />;
  } else if (card === "queued") {
    const opens = ogOpensText(await fetchOpensAt());
    body = <BrandCard title={item.title} price={item.price} pill={{ text: opens ? `Sneak Peek · ${opens}` : "Sneak Peek", tone: "orange" }} logo={logo} />;
  } else {
    const photo = card === "photo" ? await photoData(item.photos!.find(Boolean)!) : null;
    body = photo ? <PhotoCard item={item} photo={photo} logo={logo} /> : <BrandCard title={item.title} price={item.price} pill={null} logo={logo} />;
  }

  const png = await new ImageResponse(body, { width: W, height: H, ...(fonts.length ? { fonts } : {}) }).arrayBuffer();
  const versioned = !!item && new URL(req.url).searchParams.get("v") === ogVersion(item);
  const headers = {
    "Cache-Control": versioned
      ? "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400"
      : "public, max-age=300, s-maxage=600, stale-while-revalidate=600",
  };
  if (sharp) {
    const jpg = await sharp(Buffer.from(png)).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    return new Response(new Uint8Array(jpg), { headers: { ...headers, "Content-Type": "image/jpeg", "Content-Length": String(jpg.length) } });
  }
  return new Response(png, { headers: { ...headers, "Content-Type": "image/png" } });
}
