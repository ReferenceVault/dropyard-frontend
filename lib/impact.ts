// The environmental estimates the seller pages show. Always labelled as
// estimates: DropYard doesn't weigh items or measure emissions.

/** CO₂ avoided per item that found a new home, in kg: the seller History's
 *  figure, used by the seller Overview's AFTER snapshot too. */
export const CO2_KG_PER_ITEM = 2.5;

/** Estimated kg of CO₂ avoided by `items` items finding a new home, rounded. */
export function co2KgEstimate(items: number): number {
  return Math.round(Math.max(0, items) * CO2_KG_PER_ITEM);
}
