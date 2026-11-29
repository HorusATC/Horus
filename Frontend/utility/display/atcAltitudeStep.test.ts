import {
  ATC_ALTITUDE_STEP_ERROR_MESSAGE,
  ATC_ALTITUDE_STEP_FT,
  isAtcAltitudeMultipleOf100,
} from "./atcAltitudeStep";

describe("isAtcAltitudeMultipleOf100", () => {
  it("accepts finite non-negative multiples of 100 including 0", () => {
    expect(isAtcAltitudeMultipleOf100(0)).toBe(true);
    expect(isAtcAltitudeMultipleOf100(3000)).toBe(true);
    expect(isAtcAltitudeMultipleOf100(31000)).toBe(true);
  });

  it("rejects negatives, off-step, and non-finite values (M1/M2)", () => {
    expect(isAtcAltitudeMultipleOf100(-100)).toBe(false);
    expect(isAtcAltitudeMultipleOf100(-1)).toBe(false);
    expect(isAtcAltitudeMultipleOf100(3050)).toBe(false);
    expect(isAtcAltitudeMultipleOf100(11653.5)).toBe(false);
    expect(isAtcAltitudeMultipleOf100(31000.4)).toBe(false);
    expect(isAtcAltitudeMultipleOf100(Number.NaN)).toBe(false);
    expect(isAtcAltitudeMultipleOf100(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it("exposes the 100 ft step and English rejection message", () => {
    expect(ATC_ALTITUDE_STEP_FT).toBe(100);
    expect(ATC_ALTITUDE_STEP_ERROR_MESSAGE).toBe(
      "Altitude must be a multiple of 100 ft"
    );
  });
});
