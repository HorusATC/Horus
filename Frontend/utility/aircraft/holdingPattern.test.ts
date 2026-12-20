import {
  formatHoldDataBlockLine,
  holdEntryProcedureLabel,
  HOLDING_PATTERN_DTO_FIELD_PARTITION,
  parseHoldEfcTimeDraft,
  type HoldingPatternDto,
} from "./holdingPattern";

describe("holdEntryProcedureLabel", () => {
  it("maps AIM procedures to short radar labels", () => {
    expect(holdEntryProcedureLabel("DIRECT")).toBe("DIR");
    expect(holdEntryProcedureLabel("TEARDROP")).toBe("TDP");
    expect(holdEntryProcedureLabel("PARALLEL")).toBe("PAR");
    expect(holdEntryProcedureLabel(null)).toBeNull();
    expect(holdEntryProcedureLabel(undefined)).toBeNull();
  });
});

describe("parseHoldEfcTimeDraft", () => {
  it("treats empty and whitespace-only as omitted", () => {
    expect(parseHoldEfcTimeDraft("")).toEqual({
      ok: true,
      value: undefined,
    });
    expect(parseHoldEfcTimeDraft("   ")).toEqual({
      ok: true,
      value: undefined,
    });
    expect(parseHoldEfcTimeDraft("\t\n")).toEqual({
      ok: true,
      value: undefined,
    });
  });

  it("accepts HHMM boundary and typical values", () => {
    expect(parseHoldEfcTimeDraft("0000")).toEqual({
      ok: true,
      value: "0000",
    });
    expect(parseHoldEfcTimeDraft("0930")).toEqual({
      ok: true,
      value: "0930",
    });
    expect(parseHoldEfcTimeDraft("1959")).toEqual({
      ok: true,
      value: "1959",
    });
    expect(parseHoldEfcTimeDraft("2359")).toEqual({
      ok: true,
      value: "2359",
    });
    expect(parseHoldEfcTimeDraft(" 1430 ")).toEqual({
      ok: true,
      value: "1430",
    });
  });

  it("rejects invalid HHMM drafts", () => {
    const error = "EFC must be HHMM (0000–2359)";
    for (const raw of [
      "2400",
      "1460",
      "930",
      "14:30",
      "abcd",
      "-100",
      "2360",
      "2401",
      "9999",
      "12 30",
      "14300",
    ]) {
      expect(parseHoldEfcTimeDraft(raw)).toEqual({ ok: false, error });
    }
  });
});

describe("formatHoldDataBlockLine", () => {
  it("formats entry procedures without EFC", () => {
    expect(formatHoldDataBlockLine("DIRECT")).toBe("HLD DIR");
    expect(formatHoldDataBlockLine("TEARDROP")).toBe("HLD TDP");
    expect(formatHoldDataBlockLine("PARALLEL")).toBe("HLD PAR");
    expect(formatHoldDataBlockLine(null)).toBe("HLD");
    expect(formatHoldDataBlockLine(undefined)).toBe("HLD");
    expect(formatHoldDataBlockLine("UNKNOWN")).toBe("HLD");
  });

  it("appends EFC when efcTime is non-empty after trim", () => {
    expect(formatHoldDataBlockLine("DIRECT", "1430")).toBe("HLD DIR EFC 1430");
    expect(formatHoldDataBlockLine("TEARDROP", "0930")).toBe(
      "HLD TDP EFC 0930"
    );
    expect(formatHoldDataBlockLine("PARALLEL", "2359")).toBe(
      "HLD PAR EFC 2359"
    );
    expect(formatHoldDataBlockLine(null, "1430")).toBe("HLD EFC 1430");
    expect(formatHoldDataBlockLine(undefined, "0000")).toBe("HLD EFC 0000");
    expect(formatHoldDataBlockLine("DIRECT", " 1430 ")).toBe(
      "HLD DIR EFC 1430"
    );
  });

  it("keeps base label when efcTime is absent blank or whitespace", () => {
    expect(formatHoldDataBlockLine("DIRECT", null)).toBe("HLD DIR");
    expect(formatHoldDataBlockLine("DIRECT", undefined)).toBe("HLD DIR");
    expect(formatHoldDataBlockLine("DIRECT", "")).toBe("HLD DIR");
    expect(formatHoldDataBlockLine("DIRECT", "   ")).toBe("HLD DIR");
    expect(formatHoldDataBlockLine(null, "")).toBe("HLD");
    expect(formatHoldDataBlockLine(undefined, "  ")).toBe("HLD");
  });
});

describe("HOLDING_PATTERN_DTO_FIELD_PARTITION", () => {
  it("includes entryProcedure, efcTime, and eatTime as optional", () => {
    expect(HOLDING_PATTERN_DTO_FIELD_PARTITION.entryProcedure).toBe("optional");
    expect(HOLDING_PATTERN_DTO_FIELD_PARTITION.efcTime).toBe("optional");
    expect(HOLDING_PATTERN_DTO_FIELD_PARTITION.eatTime).toBe("optional");
    expect(HOLDING_PATTERN_DTO_FIELD_PARTITION.pattern).toBe("required");
    const sample: HoldingPatternDto = {
      fixName: "ABENO",
      fixLatitude: 35,
      fixLongitude: 139,
      inboundCourseDeg: 90,
      turnDirection: "RIGHT",
      outboundLegNm: 3,
      turnRateDegPerSec: 3,
      turnRadiusNm: 1,
      pattern: [
        { latitude: 35, longitude: 139 },
        { latitude: 35.01, longitude: 139 },
      ],
      entryProcedure: "DIRECT",
      efcTime: "1430",
      eatTime: "1445",
    };
    expect(sample.entryProcedure).toBe("DIRECT");
    expect(sample.efcTime).toBe("1430");
    expect(sample.eatTime).toBe("1445");
  });
});
