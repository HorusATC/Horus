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
  it("matches toFixed(0) for the review table cases (and differs from Math.round)", () => {
    const table: Array<{
      value: number;
      toFixed0: string;
      label: string;
    }> = [
      { value: -0.4, toFixed0: "-0", label: "-0s" },
      { value: -0.5, toFixed0: "-1", label: "-1s" },
      { value: -1.5, toFixed0: "-2", label: "-2s" },
      { value: -10.5, toFixed0: "-11", label: "-11s" },
      { value: 0.5, toFixed0: "1", label: "1s" },
      { value: 2.5, toFixed0: "3", label: "3s" },
    ];
    for (const row of table) {
      expect(row.value.toFixed(0)).toBe(row.toFixed0);
      expect(formatIntegerMatchingToFixed0(row.value)).toBe(row.toFixed0);
      expect(formatTcpaSecondsLabel(row.value)).toBe(row.label);
      // formatDisplayWholeNumber / Math.round would diverge on several of these
      expect(formatIntegerMatchingToFixed0(row.value)).toBe(
        row.value.toFixed(0)
      );
    }
    // Math.round half/negative behaviour differs from toFixed(0)
    expect(String(Math.round(-0.4))).toBe("0");
    expect((-0.4).toFixed(0)).toBe("-0");
    expect((-0.4).toFixed(0)).not.toBe(String(Math.round(-0.4)));
    expect((-1.5).toFixed(0)).toBe("-2");
    expect(Math.round(-1.5)).toBe(-1);
    expect((-1.5).toFixed(0)).not.toBe(String(Math.round(-1.5)));
    expect((-0.5).toFixed(0)).toBe("-1");
    expect(String(Math.round(-0.5))).toBe("0");
  });

  it("matches legacy toFixed(0) TCPA labels across many finite values", () => {
    const samples = [
      -10.5, -2.5, -1.5, -1.1, -1, -0.6, -0.5, -0.4, -0.1, -0, 0, 0.1, 0.4, 0.5,
      0.6, 1, 1.4, 1.5, 1.6, 2.5, 10.5, 30, 90, 147.4, 147.5, 147.6, -57,
      31000.4, -31000.4,
    ];
    for (const value of samples) {
      expect(formatIntegerMatchingToFixed0(value)).toBe(value.toFixed(0));
      expect(formatTcpaSecondsLabel(value)).toBe(legacyTcpaLabel(value));
    }
    // Explicit -0: (-0 < 0) is false, so it shares the non-negative path with +0
    const negZero = -0;
    expect(Object.is(negZero, -0)).toBe(true);
    expect(negZero < 0).toBe(false);
    expect(negZero.toFixed(0)).toBe("0");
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
    // toFixed alone would not produce "—"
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

  it('formats near-zero negative TCPA as "-0s" (toFixed(0) bit-identical)', () => {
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
