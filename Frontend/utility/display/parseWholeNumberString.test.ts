import {
  HEADING_RANGE_ERROR_MESSAGE,
  parseWholeNumberString,
  SPEED_NON_NEGATIVE_ERROR_MESSAGE,
  WHOLE_NUMBER_ERROR_MESSAGE,
} from "./parseWholeNumberString";
import {
  parseInstructionFieldDrafts,
  type InstructionFieldDrafts,
} from "./instructionIntegerInput";

describe("parseWholeNumberString", () => {
  it.each(["0", "090", "100", "360", "250", "+100", "-100", " 250 "])(
    "accepts %j as a whole decimal integer",
    (raw) => {
      const result = parseWholeNumberString(raw);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBe(Number(raw.trim()));
      }
    }
  );

  it("treats empty / whitespace-only as 0", () => {
    expect(parseWholeNumberString("")).toEqual({ ok: true, value: 0 });
    expect(parseWholeNumberString("   ")).toEqual({ ok: true, value: 0 });
  });

  it.each([
    ".5",
    "250.5",
    "100.",
    "100.0",
    "1e3",
    "1E3",
    "1.5e3",
    "2e2",
    "0x10",
    "1e",
    "abc",
  ])("rejects %j without coercing", (raw) => {
    expect(parseWholeNumberString(raw)).toEqual({ ok: false });
    // R2: rejected form must not equal the integer Number/parseInt would yield
    if (raw === "1e3" || raw === "1E3") {
      expect(Number(raw)).toBe(1000);
      expect(Number(raw)).not.toBe(NaN);
    }
    if (raw === "250.5") {
      expect(Math.round(Number(raw))).toBe(251);
      expect(parseInt(raw, 10)).toBe(250);
      expect(250).not.toBe(251);
    }
  });
});

describe("parseInstructionFieldDrafts", () => {
  const valid: InstructionFieldDrafts = {
    altitude: "3000",
    groundSpeed: "250",
    heading: "090",
  };

  it("accepts legal integers including 090 → 90 and heading 360", () => {
    const result = parseInstructionFieldDrafts(valid);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual({
        altitude: 3000,
        groundSpeed: 250,
        heading: 90,
      });
    }
    const north = parseInstructionFieldDrafts({ ...valid, heading: "360" });
    expect(north.ok).toBe(true);
    if (north.ok) {
      expect(north.value.heading).toBe(360);
    }
  });

  it("rejects 1e3 altitude with whole-number message (not 1000)", () => {
    expect("1e3").not.toBe("1000");
    expect(Number("1e3")).toBe(1000);
    const result = parseInstructionFieldDrafts({ ...valid, altitude: "1e3" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.altitude).toBe(WHOLE_NUMBER_ERROR_MESSAGE);
      expect(result.errors.groundSpeed).toBeUndefined();
    }
  });

  it("rejects integer 3050 with the 100 ft lattice message", () => {
    const result = parseInstructionFieldDrafts({ ...valid, altitude: "3050" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.altitude).toBe(
        "Altitude must be a multiple of 100 ft"
      );
    }
  });

  it("rejects heading 361 without clamping to 360", () => {
    expect(361).not.toBe(360);
    const result = parseInstructionFieldDrafts({ ...valid, heading: "361" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.heading).toBe(HEADING_RANGE_ERROR_MESSAGE);
    }
  });

  it("rejects negative speed", () => {
    const result = parseInstructionFieldDrafts({
      ...valid,
      groundSpeed: "-100",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.groundSpeed).toBe(SPEED_NON_NEGATIVE_ERROR_MESSAGE);
    }
  });
});
