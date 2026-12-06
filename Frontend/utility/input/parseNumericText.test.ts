import {
  parseNumericText,
  type NumericRule,
  type ParseNumericFailReason,
  type ParseNumericTextResult,
} from "./parseNumericText";

const I: NumericRule = { kind: "integer", min: 0, max: 100 };
const D: NumericRule = { kind: "decimal", min: 0, max: 100 };
const S: NumericRule = { kind: "integer", min: 100, max: 45000, step: 100 };
const N: NumericRule = { kind: "integer", min: -10, max: 10 };
const H: NumericRule = {
  kind: "integer",
  min: 0,
  max: 360,
  foldMaxToMin: true,
};

const FAIL_REASONS: readonly ParseNumericFailReason[] = [
  "empty",
  "syntax",
  "not-integer",
  "below-min",
  "above-max",
  "off-step",
];

type RowExpectOk = { ok: true; value: number; objectIsZero?: boolean };
type RowExpectFail = { ok: false; reason: ParseNumericFailReason };
type RowExpect = RowExpectOk | RowExpectFail;

describe("parseNumericText", () => {
  it.each<[string, NumericRule, string, RowExpect]>([
    ["I empty string", I, "", { ok: false, reason: "empty" }],
    ["I whitespace only", I, "   ", { ok: false, reason: "empty" }],
    ["I lone minus", I, "-", { ok: false, reason: "syntax" }],
    ["I lone plus", I, "+", { ok: false, reason: "syntax" }],
    ["I letters", I, "abc", { ok: false, reason: "syntax" }],
    ["I scientific notation", I, "1e5", { ok: false, reason: "syntax" }],
    ["I hex prefix", I, "0x10", { ok: false, reason: "syntax" }],
    ["I thousands separator", I, "1,000", { ok: false, reason: "syntax" }],
    ["I fullwidth digits", I, "１２", { ok: false, reason: "syntax" }],
    ["I Infinity literal", I, "Infinity", { ok: false, reason: "syntax" }],
    ["I NaN literal", I, "NaN", { ok: false, reason: "syntax" }],
    ["I padded integer", I, " 12 ", { ok: true, value: 12 }],
    ["I tab-newline padded", I, "\t12\n", { ok: true, value: 12 }],
    ["I decimal fraction", I, "12.5", { ok: false, reason: "not-integer" }],
    ["I trailing .0", I, "12.0", { ok: false, reason: "not-integer" }],
    ["D decimal fraction", D, "12.5", { ok: true, value: 12.5 }],
    ["D leading dot only", D, ".5", { ok: false, reason: "syntax" }],
    ["D trailing dot only", D, "5.", { ok: false, reason: "syntax" }],
    ["D multiple dots", D, "1.2.3", { ok: false, reason: "syntax" }],
    ["I explicit plus", I, "+5", { ok: true, value: 5 }],
    ["I leading zeros", I, "007", { ok: true, value: 7 }],
    ["I zero", I, "0", { ok: true, value: 0 }],
    ["I below min", I, "-1", { ok: false, reason: "below-min" }],
    ["I at max", I, "100", { ok: true, value: 100 }],
    ["I above max", I, "101", { ok: false, reason: "above-max" }],
    [
      "I huge digit run above max",
      I,
      "9".repeat(400),
      { ok: false, reason: "above-max" },
    ],
    [
      "D high precision in range",
      D,
      "99.9999999",
      { ok: true, value: 99.9999999 },
    ],
    [
      "D slightly above max",
      D,
      "100.0000001",
      { ok: false, reason: "above-max" },
    ],
    [
      "N negative zero normalized",
      N,
      "-0",
      { ok: true, value: 0, objectIsZero: true },
    ],
    ["S on-step value", S, "3000", { ok: true, value: 3000 }],
    ["S off-step value", S, "3050", { ok: false, reason: "off-step" }],
    ["S at min", S, "100", { ok: true, value: 100 }],
    ["S below min not off-step", S, "0", { ok: false, reason: "below-min" }],
    [
      "S below min even when also off-step (range before step)",
      S,
      "50",
      { ok: false, reason: "below-min" },
    ],
    ["S at max", S, "45000", { ok: true, value: 45000 }],
    ["S above max", S, "45100", { ok: false, reason: "above-max" }],
    [
      "S above max even when also off-step (range before step)",
      S,
      "45150",
      { ok: false, reason: "above-max" },
    ],
    ["H min", H, "0", { ok: true, value: 0 }],
    ["H max folds to min", H, "360", { ok: true, value: 0 }],
    ["H above max", H, "361", { ok: false, reason: "above-max" }],
    ["H just below max", H, "359", { ok: true, value: 359 }],
  ])("%s", (_label, rule, text, expected) => {
    const result = parseNumericText(text, rule);
    if (expected.ok) {
      expect(result).toEqual({ ok: true, value: expected.value });
      if (expected.objectIsZero) {
        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(Object.is(result.value, 0)).toBe(true);
        }
      }
    } else {
      expect(result).toEqual({ ok: false, reason: expected.reason });
    }
  });

  const CORPUS: readonly string[] = [
    "",
    "   ",
    " \t ",
    "-",
    "+",
    "abc",
    "1e5",
    "0x10",
    "1,000",
    "１２",
    "Infinity",
    "NaN",
    "12",
    " 12 ",
    "\t12\n",
    "12.5",
    "12.0",
    ".5",
    "5.",
    "1.2.3",
    "+5",
    "007",
    "0",
    "-1",
    "-10",
    "-11",
    "10",
    "11",
    "100",
    "101",
    "50.5",
    "99.9999999",
    "100.0000001",
    "-0",
    "3000",
    "3050",
    "50",
    "99",
    "45000",
    "45100",
    "9",
    "200",
    "9999",
    "10000",
    "0.0",
    "100.0",
    "--1",
    "12a",
    "  ",
    "\n",
    " 0 ",
    " 100 ",
    " 99.5 ",
    "1.",
    ".1",
    "000",
    "+0",
    "9".repeat(50),
    "1e2",
    "2e10",
    "+100",
    "-100",
  ];

  const INVARIANT_RULES: readonly NumericRule[] = [I, D, S, N];

  it("invariant: ok implies finite in-range typed value", () => {
    for (const rule of INVARIANT_RULES) {
      for (const text of CORPUS) {
        const result = parseNumericText(text, rule);
        if (!result.ok) {
          continue;
        }
        expect(Number.isFinite(result.value)).toBe(true);
        expect(result.value).toBeGreaterThanOrEqual(rule.min);
        expect(result.value).toBeLessThanOrEqual(rule.max);
        if (rule.kind === "integer") {
          expect(Number.isInteger(result.value)).toBe(true);
          if (rule.step != null) {
            expect(result.value % rule.step).toBe(0);
          }
        }
        expect(Object.is(result.value, -0)).toBe(false);
      }
    }
  });

  it("invariant: failure uses a defined reason and never throws", () => {
    for (const rule of INVARIANT_RULES) {
      for (const text of CORPUS) {
        let result: ParseNumericTextResult | undefined;
        expect(() => {
          result = parseNumericText(text, rule);
        }).not.toThrow();
        const parsed = result;
        if (parsed == null) {
          throw new Error("expected parse result");
        }
        if (parsed.ok) {
          continue;
        }
        expect(FAIL_REASONS).toContain(parsed.reason);
      }
    }
  });

  it("invariant: surrounding whitespace does not change the result", () => {
    for (const rule of INVARIANT_RULES) {
      for (const text of CORPUS) {
        const base = parseNumericText(text, rule);
        const padded = parseNumericText(`  ${text}  `, rule);
        expect(padded).toEqual(base);
      }
    }
  });

  it("invariant: stringified ok values reparse to the same value", () => {
    const boundaries: Array<{ rule: NumericRule; text: string }> = [
      { rule: I, text: "0" },
      { rule: I, text: "100" },
      { rule: D, text: "0" },
      { rule: D, text: "100" },
      { rule: S, text: "100" },
      { rule: S, text: "45000" },
      { rule: N, text: "-10" },
      { rule: N, text: "10" },
    ];
    for (const { rule, text } of boundaries) {
      const first = parseNumericText(text, rule);
      expect(first.ok).toBe(true);
      if (!first.ok) {
        continue;
      }
      const second = parseNumericText(String(first.value), rule);
      expect(second).toEqual(first);
    }
  });

  it("ignores step on decimal kind even if present at runtime", () => {
    const rule = {
      kind: "decimal",
      min: 0,
      max: 100,
      step: 10,
    } as NumericRule;
    expect(parseNumericText("15", rule)).toEqual({ ok: true, value: 15 });
  });

  it("ignores foldMaxToMin on decimal kind even if present at runtime", () => {
    const rule = {
      kind: "decimal",
      min: 0,
      max: 100,
      foldMaxToMin: true,
    } as NumericRule;
    expect(parseNumericText("100", rule)).toEqual({ ok: true, value: 100 });
  });
});
