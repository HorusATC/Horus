import { normalizeWallTime } from "./sessionEventWallTime";

describe("normalizeWallTime", () => {
  it("returns non-empty strings unchanged", () => {
    expect(normalizeWallTime("2026-12-28T00:00:00Z")).toBe(
      "2026-12-28T00:00:00Z"
    );
  });

  it("rejects empty strings", () => {
    expect(normalizeWallTime("")).toBeNull();
  });

  it("stringifies finite numbers", () => {
    expect(normalizeWallTime(1798347998.5)).toBe("1798347998.5");
    expect(normalizeWallTime(0)).toBe("0");
  });

  it("rejects non-finite numbers and other types", () => {
    expect(normalizeWallTime(Number.NaN)).toBeNull();
    expect(normalizeWallTime(Number.POSITIVE_INFINITY)).toBeNull();
    expect(normalizeWallTime(Number.NEGATIVE_INFINITY)).toBeNull();
    expect(normalizeWallTime(true)).toBeNull();
    expect(normalizeWallTime(false)).toBeNull();
    expect(normalizeWallTime(null)).toBeNull();
    expect(normalizeWallTime(undefined)).toBeNull();
  });
});
