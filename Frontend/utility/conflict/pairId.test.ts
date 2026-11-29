import {
  formatConflictPairLine,
  getOtherCallsignFromPair,
  isSeparationViolationAlert,
} from "./pairId";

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

  it("formats finite TCPA with formatDisplayWholeNumber (147.4 → 147s)", () => {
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

  it('formats near-zero negative TCPA as 0s (not toFixed(0) "-0")', () => {
    expect(
      formatConflictPairLine({
        closestHorizontalDistance: 2.5,
        closestVerticalDistance: 400,
        riskLevel: 72,
        timeToClosest: -0.4,
        requiredHorizontalSeparationNm: 3.0,
        horizontalMinimumKind: "TERMINAL",
      })
    ).toBe("CPA H 2.5 NM V 400 ft / req 3.0 NM TERMINAL · R72 · TCPA 0s");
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
