import {
  formatDisplayWholeNumber,
  toDisplayWholeNumber,
} from "./formatWholeNumber";

describe("toDisplayWholeNumber", () => {
  it("rounds float noise to nearest whole foot (M2)", () => {
    expect(toDisplayWholeNumber(11653.999999999904)).toBe(11654);
    expect(formatDisplayWholeNumber(11653.999999999904)).toBe("11654");
  });

  it("uses Math.round for .5 boundaries (M3)", () => {
    expect(toDisplayWholeNumber(1.5)).toBe(2);
    expect(toDisplayWholeNumber(-1.5)).toBe(-1);
    expect(toDisplayWholeNumber(2.5)).toBe(3);
    expect(toDisplayWholeNumber(-2.5)).toBe(-2);
  });

  it("rounds negative non-.5 values toward nearest (M3)", () => {
    expect(toDisplayWholeNumber(-11653.999999999904)).toBe(-11654);
    expect(toDisplayWholeNumber(-10.4)).toBe(-10);
    expect(toDisplayWholeNumber(-10.6)).toBe(-11);
  });
});

describe("formatDisplayWholeNumber", () => {
  it("returns em dash for non-finite", () => {
    expect(formatDisplayWholeNumber(Number.NaN)).toBe("—");
    expect(formatDisplayWholeNumber(Number.POSITIVE_INFINITY)).toBe("—");
    expect(formatDisplayWholeNumber(Number.NEGATIVE_INFINITY)).toBe("—");
  });

  it("stringifies whole numbers without decimals", () => {
    expect(formatDisplayWholeNumber(31000)).toBe("31000");
    expect(formatDisplayWholeNumber(0)).toBe("0");
  });
});
