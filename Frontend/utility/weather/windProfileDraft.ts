import type { WindProfileLevel } from "@/utility/api/windProfile";
import { formatWindProfileLevelLine } from "@/utility/api/windProfile";
import {
  MAX_WIND_PROFILE_LEVELS,
  WEATHER_ALTITUDE_FT_MAX,
  WEATHER_ALTITUDE_FT_MIN,
  WIND_DIRECTION_DEG_MAX,
  WIND_DIRECTION_DEG_MIN,
  WIND_SPEED_KT_MAX,
  WIND_SPEED_KT_MIN,
  windProfileAscendingIssue,
  windProfileLevelConstraintIssue,
} from "@/utility/api/scenario";
import { parseNumericText } from "@/utility/input/parseNumericText";

export const DEFAULT_WIND_PROFILE_DRAFT = {
  altitudeFt: "3000",
  directionDeg: "270",
  speedKt: "10",
};

export type WindProfileDraftFields = {
  altitudeFt: string;
  directionDeg: string;
  speedKt: string;
};

const ALTITUDE_RULE = {
  kind: "integer",
  min: WEATHER_ALTITUDE_FT_MIN,
  max: WEATHER_ALTITUDE_FT_MAX,
} as const;
const WIND_DIRECTION_RULE = {
  kind: "integer",
  min: WIND_DIRECTION_DEG_MIN,
  max: WIND_DIRECTION_DEG_MAX,
} as const;
const WIND_SPEED_RULE = {
  kind: "integer",
  min: WIND_SPEED_KT_MIN,
  max: WIND_SPEED_KT_MAX,
} as const;

const CONSTRAINT_MESSAGES = {
  altitudeFt: `Altitude must be a whole number from ${WEATHER_ALTITUDE_FT_MIN} to ${WEATHER_ALTITUDE_FT_MAX}`,
  directionDeg: `Direction must be a whole number from ${WIND_DIRECTION_DEG_MIN} to ${WIND_DIRECTION_DEG_MAX}`,
  speedKt: `Speed must be a whole number from ${WIND_SPEED_KT_MIN} to ${WIND_SPEED_KT_MAX}`,
} as const;

export function windProfileDraftFromLevel(
  level: WindProfileLevel
): WindProfileDraftFields {
  return {
    altitudeFt: String(level.altitudeFt),
    directionDeg: String(level.directionDeg),
    speedKt: String(level.speedKt),
  };
}

export function parseWindProfileLevelDraft(
  draft: WindProfileDraftFields,
  siblingAltitudesFt: readonly number[]
): { ok: true; level: WindProfileLevel } | { ok: false; message: string } {
  const altitudeFt = parseNumericText(draft.altitudeFt, ALTITUDE_RULE);
  if (!altitudeFt.ok) {
    return { ok: false, message: CONSTRAINT_MESSAGES.altitudeFt };
  }
  const directionDeg = parseNumericText(
    draft.directionDeg,
    WIND_DIRECTION_RULE
  );
  if (!directionDeg.ok) {
    return { ok: false, message: CONSTRAINT_MESSAGES.directionDeg };
  }
  const speedKt = parseNumericText(draft.speedKt, WIND_SPEED_RULE);
  if (!speedKt.ok) {
    return { ok: false, message: CONSTRAINT_MESSAGES.speedKt };
  }

  const level: WindProfileLevel = {
    altitudeFt: altitudeFt.value,
    directionDeg: directionDeg.value,
    speedKt: speedKt.value,
  };

  const constraint = windProfileLevelConstraintIssue(level);
  if (constraint !== null) {
    return { ok: false, message: CONSTRAINT_MESSAGES[constraint] };
  }

  const mergedAltitudes = [...siblingAltitudesFt, level.altitudeFt].sort(
    (left, right) => left - right
  );
  if (windProfileAscendingIssue(mergedAltitudes) !== null) {
    return {
      ok: false,
      message: "Altitudes must be strictly ascending",
    };
  }

  return { ok: true, level };
}

export function parseWindProfileLevelsForApply(
  levels: readonly WindProfileLevel[]
): { ok: true; levels: WindProfileLevel[] } | { ok: false; message: string } {
  if (levels.length > MAX_WIND_PROFILE_LEVELS) {
    return {
      ok: false,
      message: `Maximum ${MAX_WIND_PROFILE_LEVELS} wind profile levels`,
    };
  }
  const sorted = sortWindProfileLevelsAscending(levels);
  for (const level of sorted) {
    const constraint = windProfileLevelConstraintIssue(level);
    if (constraint !== null) {
      return { ok: false, message: CONSTRAINT_MESSAGES[constraint] };
    }
  }
  const altitudes = sorted.map((level) => level.altitudeFt);
  if (windProfileAscendingIssue(altitudes) !== null) {
    return {
      ok: false,
      message: "Altitudes must be strictly ascending",
    };
  }
  return {
    ok: true,
    levels: sorted,
  };
}

export function sortWindProfileLevelsAscending(
  levels: readonly WindProfileLevel[]
): WindProfileLevel[] {
  return [...levels].sort((left, right) => left.altitudeFt - right.altitudeFt);
}

export function canAddWindProfileLevel(levelCount: number): boolean {
  return levelCount < MAX_WIND_PROFILE_LEVELS;
}

export function formatWindProfileListLine(
  index: number,
  level: WindProfileLevel
): string {
  return `#${index + 1} ${formatWindProfileLevelLine(level)}`;
}

export { MAX_WIND_PROFILE_LEVELS };
