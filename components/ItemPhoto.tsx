"use client";

// A listing photo at the size it's shown, not the original upload.
//
// Item photos are the seller's originals on S3 (one on the live site is
// 3.4 MB and took 10 s to arrive). Through next/image the Next server
// resizes and re-encodes each to the width the card needs (WebP/AVIF, a few
// dozen KB) and caches it; next.config.ts allows the S3 host and keeps the
// results 30 days (photo URLs never change: each upload gets a new name).
//
// A plain-http photo (the dev backend's local uploads) is passed through
// untouched: Next won't optimise images from a private network address.
//
// If the optimiser can't serve one (it refuses a host that resolves to a
// private address: a NAT64 network, an S3 interface endpoint; or it's down),
// the photo falls back once to the original, as before this component. Only
// if that fails too is it reported broken (onError).

import Image from "next/image";
import { useState, type CSSProperties } from "react";

export function ItemPhoto({ src, alt, sizes, className, style, onError, priority = false }: {
  src: string;
  alt: string;
  /** The rendered width, as an <img sizes> value, e.g. "(max-width: 1024px) 50vw, 25vw". */
  sizes: string;
  className?: string;
  style?: CSSProperties;
  onError?: () => void;
  priority?: boolean;
}) {
  const [original, setOriginal] = useState(false);
  const optimise = src.startsWith("https://") && !original;
  return (
    <Image
      key={optimise ? "optimised" : "original"}
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      className={className}
      style={style}
      onError={() => { if (optimise) setOriginal(true); else onError?.(); }}
      priority={priority}
      unoptimized={!optimise}
    />
  );
}
