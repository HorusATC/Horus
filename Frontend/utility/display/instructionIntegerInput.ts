import {
  ATC_ALTITUDE_STEP_ERROR_MESSAGE,
  isAtcAltitudeMultipleOf100,
} from "./atcAltitudeStep";
import {
  HEADING_RANGE_ERROR_MESSAGE,
  parseWholeNumberString,
  SPEED_NON_NEGATIVE_ERROR_MESSAGE,
  WHOLE_NUMBER_ERROR_MESSAGE,
} from "./parseWholeNumberString";

export type InstructionFieldKey = "altitude" | "groundSpeed" | "heading";

export type InstructionFieldDrafts = Record<InstructionFieldKey, string>;

export type InstructionFieldErrors = Partial<
  Record<InstructionFieldKey, string>
>;

export type ParsedInstructionFields = {
  altitude: number;
  groundSpeed: number;
  heading: number;
};

const HEADING_MIN = 0;
const HEADING_MAX = 360;

/**
 * Validate raw altitude / speed / heading drafts for RECORD / EXECUTE / CONFIRM.
 * Format first, then altitude lattice / speed ≥ 0 / heading 0–360.
 */
export function parseInstructionFieldDrafts(
  drafts: InstructionFieldDrafts
):
  | { ok: true; value: ParsedInstructionFields }
  | { ok: false; errors: InstructionFieldErrors } {
  const errors: InstructionFieldErrors = {};

  const altitude = parseWholeNumberString(drafts.altitude);
  if (!altitude.ok) {
    errors.altitude = WHOLE_NUMBER_ERROR_MESSAGE;
  } else if (!isAtcAltitudeMultipleOf100(altitude.value)) {
    errors.altitude = ATC_ALTITUDE_STEP_ERROR_MESSAGE;
  }

  const groundSpeed = parseWholeNumberString(drafts.groundSpeed);
  if (!groundSpeed.ok) {
    errors.groundSpeed = WHOLE_NUMBER_ERROR_MESSAGE;
  } else if (groundSpeed.value < 0) {
    errors.groundSpeed = SPEED_NON_NEGATIVE_ERROR_MESSAGE;
  }

  const heading = parseWholeNumberString(drafts.heading);
  if (!heading.ok) {
    errors.heading = WHOLE_NUMBER_ERROR_MESSAGE;
  } else if (heading.value < HEADING_MIN || heading.value > HEADING_MAX) {
    errors.heading = HEADING_RANGE_ERROR_MESSAGE;
  }

  if (
    errors.altitude !== undefined ||
    errors.groundSpeed !== undefined ||
    errors.heading !== undefined ||
    !altitude.ok ||
    !groundSpeed.ok ||
    !heading.ok
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      altitude: altitude.value,
      groundSpeed: groundSpeed.value,
      heading: heading.value,
    },
  };
}

export function draftsFromInstructedVector(vector: {
  altitude: number;
  groundSpeed: number;
  heading: number;
}): InstructionFieldDrafts {
  return {
    altitude: String(vector.altitude),
    groundSpeed: String(vector.groundSpeed),
    heading: String(vector.heading),
  };
}
