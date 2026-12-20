import {
  DEFAULT_MACH_DRAFT,
  formatMachDataBlockLabel,
  formatMachDraft,
  MACH_INSTRUCTION_ERROR_MESSAGE,
  MAX_INSTRUCTED_MACH,
  MIN_INSTRUCTED_MACH,
  parseMachInstructionDraft,
  stepMachDraft,
} from "./machInstructionInput";

describe("parseMachInstructionDraft", () => {
  it.each([
    ["0.40", 0.4],
    ["0.99", 0.99],
    ["0.78", 0.78],
    [".78", 0.78],
    [".4", 0.4],
    ["0.4", 0.4],
    [" 0.78 ", 0.78],
  ])("accepts %j", (raw, value) => {
    expect(parseMachInstructionDraft(raw)).toEqual({ ok: true, value });
  });

  it.each([
    "0.39",
    "1.00",
    "0.785",
    "1e0",
    "+0.78",
    "-0.78",
    "",
    "abc",
    "0.",
    "1",
    "0",
  ])("rejects %j", (raw) => {
    expect(parseMachInstructionDraft(raw)).toEqual({
      ok: false,
      error: MACH_INSTRUCTION_ERROR_MESSAGE,
    });
  });
});

describe("formatMachDraft", () => {
  it("formats to 2 decimals", () => {
    expect(formatMachDraft(0.78)).toBe("0.78");
    expect(formatMachDraft(0.4)).toBe("0.40");
    expect(formatMachDraft(0.99)).toBe("0.99");
  });
});

describe("formatMachDataBlockLabel", () => {
  it("renders M-prefixed hundredths with zero pad", () => {
    expect(formatMachDataBlockLabel(0.78)).toBe("M78");
    expect(formatMachDataBlockLabel(0.4)).toBe("M40");
    expect(formatMachDataBlockLabel(0.99)).toBe("M99");
    expect(formatMachDataBlockLabel(0.08)).toBe("M08");
  });
});

describe("stepMachDraft", () => {
  it("steps up and down by 0.01", () => {
    expect(stepMachDraft("0.78", 1)).toBe("0.79");
    expect(stepMachDraft("0.78", -1)).toBe("0.77");
  });

  it("clamps to inclusive bounds", () => {
    expect(stepMachDraft("0.40", -1)).toBe("0.40");
    expect(stepMachDraft("0.99", 1)).toBe("0.99");
    expect(MIN_INSTRUCTED_MACH).toBe(0.4);
    expect(MAX_INSTRUCTED_MACH).toBe(0.99);
  });

  it("returns null for invalid drafts", () => {
    expect(stepMachDraft("abc", 1)).toBeNull();
    expect(stepMachDraft("", -1)).toBeNull();
  });

  it("exposes the default draft constant", () => {
    expect(DEFAULT_MACH_DRAFT).toBe("0.78");
  });
});
