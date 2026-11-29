/**
 * Strict decimal-integer string parse for ATC instruction fields.
 * Rejects decimals, exponents, and hex — does not round or coerce.
 */

export const WHOLE_NUMBER_ERROR_MESSAGE = "Enter a whole number";

export const HEADING_RANGE_ERROR_MESSAGE = "Heading must be 0–360";

export const SPEED_NON_NEGATIVE_ERROR_MESSAGE = "Speed must be 0 or greater";

const WHOLE_NUMBER_PATTERN = /^[+-]?\d+$/;

export type ParseWholeNumberResult =
  | { ok: true; value: number }
  | { ok: false };

/**
 * Trim surrounding whitespace, then accept only an optional sign and decimal digits.
 * Empty (after trim) is 0 (memo skip / empty pilot field).
 */
export function parseWholeNumberString(raw: string): ParseWholeNumberResult {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { ok: true, value: 0 };
  }
  if (!WHOLE_NUMBER_PATTERN.test(trimmed)) {
    return { ok: false };
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) {
    return { ok: false };
  }
  return { ok: true, value };
}
