import type { NumericRule } from "./parseNumericText";
import { ATC_ALTITUDE_STEP_FT } from "@/utility/display/atcAltitudeStep";
import { MAX_SPAWN_TIME_SECONDS } from "@/utility/api/scenario";

export const numericFieldRules = {
  displayRangeKm: { kind: "integer", min: 10, max: 4000 },
  startLatitudeDeg: { kind: "decimal", min: -90, max: 90 },
  startLongitudeDeg: { kind: "decimal", min: -180, max: 180 },
  startAltitudeFt: { kind: "integer", min: 0, max: 60000 },
  startHeadingDeg: {
    kind: "integer",
    min: 0,
    max: 360,
    foldMaxToMin: true,
  },
  startGroundSpeedKt: { kind: "integer", min: 0, max: 1500 },
  startVerticalSpeedFpm: { kind: "integer", min: -15000, max: 15000 },
  cruiseAltitudeFt: {
    kind: "integer",
    min: 100,
    max: 45000,
    step: ATC_ALTITUDE_STEP_FT,
  },
  cruiseSpeedKt: { kind: "integer", min: 1, max: 600 },
  climbAltitudeFt: {
    kind: "integer",
    min: 1000,
    max: 45000,
    step: ATC_ALTITUDE_STEP_FT,
  },
  crossingAltitudeFt: {
    kind: "integer",
    min: 100,
    max: 45000,
    step: ATC_ALTITUDE_STEP_FT,
  },
  spawnTimeSeconds: {
    kind: "integer",
    min: 0,
    max: MAX_SPAWN_TIME_SECONDS,
  },
} as const satisfies Record<string, NumericRule>;
