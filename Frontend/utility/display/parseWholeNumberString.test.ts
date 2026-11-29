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

  it("rejects empty / whitespace-only strings", () => {
    expect(parseWholeNumberString("")).toEqual({ ok: false });
    expect(parseWholeNumberString("   ")).toEqual({ ok: false });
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

  it("rejects digit strings outside Number.isSafeInteger", () => {
    const unsafe = "9007199254740992"; // MAX_SAFE_INTEGER + 1
    expect(Number.isSafeInteger(Number(unsafe))).toBe(false);
    expect(parseWholeNumberString(unsafe)).toEqual({ ok: false });
    expect(parseWholeNumberString("1" + "0".repeat(400))).toEqual({
      ok: false,
    });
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

  it("accepts heading 0 and speed 0 (memo skip / pilot zero)", () => {
    // Pins < 0 vs <= 0 and heading < HEADING_MIN vs <= HEADING_MIN.
    const result = parseInstructionFieldDrafts({
      altitude: "0",
      groundSpeed: "0",
      heading: "0",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual({
        altitude: 0,
        groundSpeed: 0,
        heading: 0,
      });
    }
  });

  it("rejects negative heading with range message (not clamp)", () => {
    const result = parseInstructionFieldDrafts({ ...valid, heading: "-1" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.heading).toBe(HEADING_RANGE_ERROR_MESSAGE);
    }
  });

  it("rejects non-integer heading with whole-number message", () => {
    const result = parseInstructionFieldDrafts({ ...valid, heading: "1e2" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.heading).toBe(WHOLE_NUMBER_ERROR_MESSAGE);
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

  it("rejects non-integer speed with whole-number message", () => {
    const result = parseInstructionFieldDrafts({
      ...valid,
      groundSpeed: "250.5",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.groundSpeed).toBe(WHOLE_NUMBER_ERROR_MESSAGE);
    }
  });

  it("rejects blank drafts instead of silently turning them into 0", () => {
    const result = parseInstructionFieldDrafts({
      altitude: "",
      groundSpeed: "",
      heading: "",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual({
        altitude: WHOLE_NUMBER_ERROR_MESSAGE,
        groundSpeed: WHOLE_NUMBER_ERROR_MESSAGE,
        heading: WHOLE_NUMBER_ERROR_MESSAGE,
      });
    }
  });
});
