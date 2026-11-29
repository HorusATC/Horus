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
  it("formats distances, applied minimum, kind, and TCPA", () => {
    expect(
      formatConflictPairLine({
        closestHorizontalDistance: 2.5,
        closestVerticalDistance: 400,
        riskLevel: 72,
        timeToClosest: 30,
        requiredHorizontalSeparationNm: 3.0,
        horizontalMinimumKind: "TERMINAL",
      })
    ).toBe("H 2.5 NM / req 3.0 NM TERMINAL · V 400 ft · R72 · TCPA 30s");
  });

  it("includes wake categories when kind is WAKE (M2)", () => {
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
    ).toBe("H 4.2 NM / req 5.0 NM WAKE H-M · V 800 ft · R55 · TCPA 90s");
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
    ).toBe("H 0.0 NM / req 5.0 NM ENROUTE · V 0 ft · R0 · TCPA —");
  });

  it("prefixes CURRENT when currentSeparationViolation is true", () => {
    expect(
      formatConflictPairLine({
        closestHorizontalDistance: 2.8,
        closestVerticalDistance: 0,
        riskLevel: 30,
        timeToClosest: Number.POSITIVE_INFINITY,
        requiredHorizontalSeparationNm: 3.0,
        horizontalMinimumKind: "TERMINAL",
        currentSeparationViolation: true,
      })
    ).toBe("CURRENT · H 2.8 NM / req 3.0 NM TERMINAL · V 0 ft · R30 · TCPA —");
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
