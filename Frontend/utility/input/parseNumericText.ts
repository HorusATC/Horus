export type NumericRule =
  | {
      kind: "integer";
      min: number;
      max: number;
      step?: number;
      foldMaxToMin?: boolean;
    }
  | { kind: "decimal"; min: number; max: number };

export type ParseNumericFailReason =
  | "empty"
  | "syntax"
  | "not-integer"
  | "below-min"
  | "above-max"
  | "off-step";

export type ParseNumericTextResult =
  | { ok: true; value: number }
  | { ok: false; reason: ParseNumericFailReason };

const INTEGER_PATTERN = /^[+-]?\d+$/;
const DECIMAL_PATTERN = /^[+-]?\d+(\.\d+)?$/;

export function parseNumericText(
  text: string,
  rule: NumericRule
): ParseNumericTextResult {
  const trimmed = text.trim();
  if (trimmed === "") {
    return { ok: false, reason: "empty" };
  }

  if (rule.kind === "integer") {
    if (!INTEGER_PATTERN.test(trimmed)) {
      if (DECIMAL_PATTERN.test(trimmed)) {
        return { ok: false, reason: "not-integer" };
      }
      return { ok: false, reason: "syntax" };
    }
  } else if (!DECIMAL_PATTERN.test(trimmed)) {
    return { ok: false, reason: "syntax" };
  }

  let value = Number(trimmed);
  if (!Number.isFinite(value)) {
    return { ok: false, reason: "above-max" };
  }
  if (Object.is(value, -0)) {
    value = 0;
  }
  if (rule.kind === "integer" && !Number.isInteger(value)) {
    return { ok: false, reason: "not-integer" };
  }
  if (value < rule.min) {
    return { ok: false, reason: "below-min" };
  }
  if (value > rule.max) {
    return { ok: false, reason: "above-max" };
  }
  if (rule.kind === "integer" && rule.step != null && value % rule.step !== 0) {
    return { ok: false, reason: "off-step" };
  }
  if (
    rule.kind === "integer" &&
    rule.foldMaxToMin === true &&
    value === rule.max
  ) {
    value = rule.min;
  }
  return { ok: true, value };
}
