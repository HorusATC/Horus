import {
  formatConflictPairLine,
  formatIntegerMatchingToFixed0,
  formatTcpaSecondsLabel,
  getOtherCallsignFromPair,
  isSeparationViolationAlert,
} from "./pairId";

/** Reference: pre-migration TCPA branch used Number.isFinite ? toFixed(0)+"s" : "—". */
function legacyTcpaLabel(timeToClosest: number): string {
  return Number.isFinite(timeToClosest) ? `${timeToClosest.toFixed(0)}s` : "—";
}

/** Incorrect r0/r1 helper — fails just-below-.5 and large odds. */
function floorAbsPlusHalf(value: number): string {
  const negative = value < 0;
  const absRounded = Math.floor(Math.abs(value) + 0.5);
  if (negative && absRounded === 0) {
    return "-0";
  }
  if (negative) {
    return String(-absRounded);
  }
  return String(absRounded);
}

/** Math.round without BigInt / 1e21 branch — fails String() short form for large ints. */
function mathRoundBareString(value: number): string {
  const roundedAbs = Math.round(Math.abs(value));
  const body = String(roundedAbs);
  return value < 0 ? `-${body}` : body;
}

describe("getOtherCallsignFromPair", () => {
  it("returns opposite callsign from structured pair", () => {
    expect(
      getOtherCallsignFromPair(
        { callsignA: "ANA601", callsignB: "SKY605" },
        "ANA601"
      )
    ).toBe("SKY605");
    expect(
      getOtherCallsignFromPair(
        { callsignA: "ANA601", callsignB: "SKY605" },
        "SKY605"
      )
    ).toBe("ANA601");
  });
});

describe("formatIntegerMatchingToFixed0 / formatTcpaSecondsLabel", () => {
  it("matches toFixed(0) for review edge cases (.5-below, halves, ≥2^52, ≥1e21)", () => {
    const justBelowHalf = 0.49999999999999994;
    const negJustBelowHalf = -0.49999999999999994;
    const twoPow52Plus1 = 2 ** 52 + 1;
    const largeOddish = 1152921504606847000;
    const huge = 7.378697629483821e19;

    const table: Array<{ value: number; toFixed0: string; label: string }> = [
      { value: justBelowHalf, toFixed0: "0", label: "0s" },
      { value: negJustBelowHalf, toFixed0: "-0", label: "-0s" },
      { value: 0.5, toFixed0: "1", label: "1s" },
      { value: -0.5, toFixed0: "-1", label: "-1s" },
      { value: 1.5, toFixed0: "2", label: "2s" },
      { value: -1.5, toFixed0: "-2", label: "-2s" },
      { value: -0.4, toFixed0: "-0", label: "-0s" },
      { value: -10.5, toFixed0: "-11", label: "-11s" },
      { value: 2.5, toFixed0: "3", label: "3s" },
      {
        value: twoPow52Plus1,
        toFixed0: twoPow52Plus1.toFixed(0),
        label: `${twoPow52Plus1.toFixed(0)}s`,
      },
      {
        value: largeOddish,
        toFixed0: largeOddish.toFixed(0),
        label: `${largeOddish.toFixed(0)}s`,
      },
      {
        value: huge,
        toFixed0: huge.toFixed(0),
        label: `${huge.toFixed(0)}s`,
      },
      {
        value: -huge,
        toFixed0: (-huge).toFixed(0),
        label: `${(-huge).toFixed(0)}s`,
      },
      {
        value: 2 ** 53 + 2,
        toFixed0: (2 ** 53 + 2).toFixed(0),
        label: `${(2 ** 53 + 2).toFixed(0)}s`,
      },
      {
        value: 1e20,
        toFixed0: (1e20).toFixed(0),
        label: `${(1e20).toFixed(0)}s`,
      },
      {
        value: 1e21,
        toFixed0: (1e21).toFixed(0),
        label: `${(1e21).toFixed(0)}s`,
      },
      {
        value: -1e21,
        toFixed0: (-1e21).toFixed(0),
        label: `${(-1e21).toFixed(0)}s`,
      },
    ];

    expect(justBelowHalf).not.toBe(0.5);
    expect(negJustBelowHalf).not.toBe(-0.5);

    for (const row of table) {
      expect(row.value.toFixed(0)).toBe(row.toFixed0);
      expect(formatIntegerMatchingToFixed0(row.value)).toBe(row.toFixed0);
      expect(formatTcpaSecondsLabel(row.value)).toBe(row.label);
    }

    // Reverting to floor(abs+0.5) or bare Math.round+String fails these pins
    expect(floorAbsPlusHalf(justBelowHalf)).toBe("1");
    expect(justBelowHalf.toFixed(0)).toBe("0");
    expect(floorAbsPlusHalf(negJustBelowHalf)).toBe("-1");
    expect(negJustBelowHalf.toFixed(0)).toBe("-0");
    expect(floorAbsPlusHalf(twoPow52Plus1)).toBe("4503599627370498");
    expect(twoPow52Plus1.toFixed(0)).toBe("4503599627370497");
    expect(mathRoundBareString(largeOddish)).toBe("1152921504606847000");
    expect(largeOddish.toFixed(0)).toBe("1152921504606846976");
    expect(mathRoundBareString(huge)).toBe("73786976294838210000");
    expect(huge.toFixed(0)).toBe("73786976294838206464");
  });

  it("matches legacy toFixed(0) TCPA labels across many finite values", () => {
    const samples = [
      -10.5,
      -2.5,
      -1.5,
      -1.1,
      -1,
      -0.6,
      -0.5,
      -0.4,
      -0.1,
      -0,
      0,
      0.1,
      0.4,
      0.5,
      0.6,
      1,
      1.4,
      1.5,
      1.6,
      2.5,
      10.5,
      30,
      90,
      147.4,
      147.5,
      147.6,
      -57,
      31000.4,
      -31000.4,
      // just below ±.5 (floor(abs+0.5) fails these)
      0.49999999999999994,
      -0.49999999999999994,
      1.4999999999999998,
      // ≥2^52 (String(rounded) short-form fails some of these)
      2 ** 52,
      2 ** 52 + 1,
      2 ** 53,
      2 ** 53 + 2,
      1152921504606847000,
      7.378697629483821e19,
      -7.378697629483821e19,
      1e20,
      1e21,
      -1e21,
    ];
    for (const value of samples) {
      expect(formatIntegerMatchingToFixed0(value)).toBe(value.toFixed(0));
      expect(formatTcpaSecondsLabel(value)).toBe(legacyTcpaLabel(value));
    }
    const negZero = -0;
    expect(Object.is(negZero, -0)).toBe(true);
    expect(negZero < 0).toBe(false);
    expect(formatIntegerMatchingToFixed0(negZero)).toBe("0");
    expect(formatTcpaSecondsLabel(negZero)).toBe("0s");
  });

  it("uses em dash for NaN and ±Infinity (same as legacy isFinite guard)", () => {
    expect(formatTcpaSecondsLabel(Number.NaN)).toBe("—");
    expect(formatTcpaSecondsLabel(Number.POSITIVE_INFINITY)).toBe("—");
    expect(formatTcpaSecondsLabel(Number.NEGATIVE_INFINITY)).toBe("—");
    expect(formatTcpaSecondsLabel(Number.NaN)).toBe(
      legacyTcpaLabel(Number.NaN)
    );
    expect(formatTcpaSecondsLabel(Number.POSITIVE_INFINITY)).toBe(
      legacyTcpaLabel(Number.POSITIVE_INFINITY)
    );
    expect(formatTcpaSecondsLabel(Number.NEGATIVE_INFINITY)).toBe(
      legacyTcpaLabel(Number.NEGATIVE_INFINITY)
    );
    expect(Number.NaN.toFixed(0)).toBe("NaN");
    expect(Number.POSITIVE_INFINITY.toFixed(0)).toBe("Infinity");
  });
});

describe("formatConflictPairLine", () => {
  it("formats predicted-only lines with CPA H and V under the same CPA label (M1)", () => {
    expect(
      formatConflictPairLine({
        closestHorizontalDistance: 2.5,
        closestVerticalDistance: 400,
        riskLevel: 72,
        timeToClosest: 30,
        requiredHorizontalSeparationNm: 3.0,
        horizontalMinimumKind: "TERMINAL",
      })
    ).toBe("CPA H 2.5 NM V 400 ft / req 3.0 NM TERMINAL · R72 · TCPA 30s");
    expect(
      formatConflictPairLine({
        closestHorizontalDistance: 2.5,
        closestVerticalDistance: 400,
        riskLevel: 72,
        timeToClosest: 30,
        requiredHorizontalSeparationNm: 3.0,
        horizontalMinimumKind: "TERMINAL",
      })
    ).not.toMatch(/\/ req .* · V /);
  });

  it("includes wake categories when kind is WAKE", () => {
    expect(
      formatConflictPairLine({
        closestHorizontalDistance: 4.2,
        closestVerticalDistance: 800,
        riskLevel: 55,
        timeToClosest: 90,
        requiredHorizontalSeparationNm: 5.0,
        horizontalMinimumKind: "WAKE",
        wakeLeaderCategory: "H",
        wakeFollowerCategory: "M",
      })
    ).toBe("CPA H 4.2 NM V 800 ft / req 5.0 NM WAKE H-M · R55 · TCPA 90s");
  });

  it("shows em dash for non-finite TCPA", () => {
    expect(
      formatConflictPairLine({
        closestHorizontalDistance: 0,
        closestVerticalDistance: 0,
        riskLevel: 0,
        timeToClosest: Number.POSITIVE_INFINITY,
        requiredHorizontalSeparationNm: 5.0,
        horizontalMinimumKind: "ENROUTE",
      })
    ).toBe("CPA H 0.0 NM V 0 ft / req 5.0 NM ENROUTE · R0 · TCPA —");
  });

  it("formats finite TCPA matching toFixed(0) (147.4 → 147s)", () => {
    expect(
      formatConflictPairLine({
        closestHorizontalDistance: 2.5,
        closestVerticalDistance: 400,
        riskLevel: 72,
        timeToClosest: 147.4,
        requiredHorizontalSeparationNm: 3.0,
        horizontalMinimumKind: "TERMINAL",
      })
    ).toBe("CPA H 2.5 NM V 400 ft / req 3.0 NM TERMINAL · R72 · TCPA 147s");
  });

  it('formats near-zero negative TCPA as "-0s" (toFixed(0) aligned)', () => {
    expect(
      formatConflictPairLine({
        closestHorizontalDistance: 2.5,
        closestVerticalDistance: 400,
        riskLevel: 72,
        timeToClosest: -0.4,
        requiredHorizontalSeparationNm: 3.0,
        horizontalMinimumKind: "TERMINAL",
      })
    ).toBe("CPA H 2.5 NM V 400 ft / req 3.0 NM TERMINAL · R72 · TCPA -0s");
    expect((-0.4).toFixed(0)).toBe("-0");
  });

  it("shows now distances for current violation, not CPA as primary", () => {
    expect(
      formatConflictPairLine({
        closestHorizontalDistance: 2.7,
        closestVerticalDistance: 2330,
        currentHorizontalDistance: 3.1,
        currentVerticalDistance: 680,
        riskLevel: 30,
        timeToClosest: -57,
        requiredHorizontalSeparationNm: 5.0,
        horizontalMinimumKind: "ENROUTE",
        currentSeparationViolation: true,
      })
    ).toBe(
      "CURRENT · now H 3.1 NM V 680 ft / req 5.0 NM ENROUTE · CPA H 2.7 NM V 2330 ft · R30 · TCPA -57s"
    );
  });
});

describe("isSeparationViolationAlert", () => {
  it("is true for current or predicted", () => {
    expect(
      isSeparationViolationAlert({
        conflictPredicted: false,
        currentSeparationViolation: true,
      })
    ).toBe(true);
    expect(
      isSeparationViolationAlert({
        conflictPredicted: true,
        currentSeparationViolation: false,
      })
    ).toBe(true);
    expect(
      isSeparationViolationAlert({
        conflictPredicted: false,
        currentSeparationViolation: false,
      })
    ).toBe(false);
  });
});
