import type { EtaTimeZone } from "@/types/dataBlockDisplaySetting";
import { formatEtaHhMm, formatEtaToUtcHhMm } from "./formatEtaUtc";

describe("formatEtaHhMm", () => {
  describe("UTC", () => {
    it("formats Zulu ISO as UTC HH:mm", () => {
      expect(formatEtaHhMm("2024-09-11T12:55:00Z", "UTC")).toBe("12:55");
      expect(formatEtaHhMm("2024-12-13T14:30:00Z", "UTC")).toBe("14:30");
    });

    it("uses UTC for offset timestamps (same instant)", () => {
      expect(formatEtaHhMm("2024-09-11T15:55:00+03:00", "UTC")).toBe("12:55");
    });

    it("pads hours and minutes", () => {
      expect(formatEtaHhMm("2024-01-01T03:05:00Z", "UTC")).toBe("03:05");
      expect(formatEtaHhMm("2024-01-01T00:00:00Z", "UTC")).toBe("00:00");
    });
  });

  describe("JST (fixed UTC+9)", () => {
    it("adds nine hours without DST", () => {
      expect(formatEtaHhMm("2024-12-13T14:30:00Z", "JST")).toBe("23:30");
      expect(formatEtaHhMm("2024-01-01T00:00:00Z", "JST")).toBe("09:00");
    });

    it("rolls over past midnight", () => {
      expect(formatEtaHhMm("2024-12-13T15:00:00Z", "JST")).toBe("00:00");
      expect(formatEtaHhMm("2024-12-13T16:05:00Z", "JST")).toBe("01:05");
    });

    it("uses the same instant for offset timestamps", () => {
      expect(formatEtaHhMm("2024-09-11T15:55:00+03:00", "JST")).toBe("21:55");
    });
  });

  it("defaults timeZone to UTC when omitted", () => {
    expect(formatEtaHhMm("2024-12-13T14:30:00Z")).toBe("14:30");
  });

  it("trims surrounding whitespace before parsing", () => {
    expect(formatEtaHhMm("  2024-12-13T14:30:00Z  ", "UTC")).toBe("14:30");
    expect(formatEtaHhMm("\t2024-12-13T16:05:00Z\n", "JST")).toBe("01:05");
  });

  it("rejects non UTC/JST timeZone values", () => {
    expect(formatEtaHhMm("2024-12-13T14:30:00Z", "" as EtaTimeZone)).toBe("");
  });

  it("returns empty for null, undefined, blank, or invalid", () => {
    expect(formatEtaHhMm(null, "UTC")).toBe("");
    expect(formatEtaHhMm(undefined, "JST")).toBe("");
    expect(formatEtaHhMm("", "UTC")).toBe("");
    expect(formatEtaHhMm("   ", "JST")).toBe("");
    expect(formatEtaHhMm("not-a-date", "UTC")).toBe("");
  });
});

describe("formatEtaToUtcHhMm", () => {
  it("delegates to formatEtaHhMm with UTC", () => {
    expect(formatEtaToUtcHhMm("2024-09-11T12:55:00Z")).toBe("12:55");
    expect(formatEtaToUtcHhMm("2024-09-11T15:55:00+03:00")).toBe("12:55");
    expect(formatEtaToUtcHhMm("2024-01-01T03:05:00Z")).toBe("03:05");
    expect(formatEtaToUtcHhMm("2024-01-01T00:00:00Z")).toBe("00:00");
    expect(formatEtaToUtcHhMm("")).toBe("");
    expect(formatEtaToUtcHhMm("   ")).toBe("");
    expect(formatEtaToUtcHhMm("not-a-date")).toBe("");
  });
});
