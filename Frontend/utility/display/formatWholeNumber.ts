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

/**
 * Map an input buffer back to a numeric value without rewriting saves from display rounding.
 * If `text` is still the rounded display of `original`, keep `original`; otherwise parse `text`.
 */
export function resolveWholeNumberDisplayInput(
  text: string,
  original: number
): number | null {
  if (text === formatDisplayWholeNumber(original)) {
    return original;
  }
  const parsed = Number(text);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return parsed;
}
