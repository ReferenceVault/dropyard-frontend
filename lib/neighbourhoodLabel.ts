// A neighbourhood as people should read it (the phone app's
// lib/format.ts neighbourhoodLabel does the same).
//
// The catch-all choice "Barrhaven (elsewhere)" (lib/barrhaven.ts, id
// barrhaven-other: anywhere in Barrhaven not listed) reads as plain
// "Barrhaven". Real neighbourhood names stay as they are. Null when there's
// none, so each place picks its own wording ("No neighbourhood yet", "—",
// nothing). Pickers and filters keep the real option names, where
// "(elsewhere)" tells the choices apart.
//
//   "Barrhaven (elsewhere)" → "Barrhaven"
//   "Stonebridge"           → "Stonebridge"
//   "" / null / undefined   → null

const ELSEWHERE = /\s*\(elsewhere\)\s*$/i;

export function neighbourhoodLabel(name?: string | null): string | null {
  const t = name?.trim();
  if (!t) return null;
  return t.replace(ELSEWHERE, "") || null;
}

/** The API's "In <neighbourhood>" fallback distance label, cleaned the same way. */
export function cleanPlaceLabel(label?: string | null): string | null {
  const t = label?.trim();
  if (!t) return null;
  return t.replace(ELSEWHERE, "") || null;
}
