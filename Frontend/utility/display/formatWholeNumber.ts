/**
 * Display-only whole numbers (ft, and Instruction memo kt/°) via Math.round.
 * Does not change API or simulation values — callers use this only for UI strings / input mirrors.
 */

export function toDisplayWholeNumber(value: number): number {
  return Math.round(value);
}

/** Non-finite → em dash so raw NaN/Infinity never appear in labels. */
export function formatDisplayWholeNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return "—";
  }
  return String(toDisplayWholeNumber(value));
}
