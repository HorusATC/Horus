/**
 * ATC clearance / cruise altitude lattice (100 ft).
 * Matches ICAO Doc 9432 §2.4 altitude examples; Frontend commit validation only.
 * Non-negative multiples only (0 is allowed to skip a clearance axis).
 */

export const ATC_ALTITUDE_STEP_FT = 100;

export const ATC_ALTITUDE_STEP_ERROR_MESSAGE =
  "Altitude must be a multiple of 100 ft";

declare const atcStepAltitudeBrand: unique symbol;

/** Finite non-negative altitude on the 100 ft lattice (includes 0). */
export type AtcStepAltitudeFt = number & {
  readonly [atcStepAltitudeBrand]: void;
};

export function isAtcAltitudeMultipleOf100(
  value: number
): value is AtcStepAltitudeFt {
  return (
    Number.isFinite(value) && value >= 0 && value % ATC_ALTITUDE_STEP_FT === 0
  );
}
