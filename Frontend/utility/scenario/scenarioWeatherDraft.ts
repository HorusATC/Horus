import type { components } from "@/types/api.generated";
import type { MessageKey } from "@/utility/i18n";
import { parseNumericText } from "@/utility/input/parseNumericText";
import {
  MAX_WEATHER_CELLS,
  MAX_WIND_PROFILE_LEVELS,
  WEATHER_ALTITUDE_FT_MAX,
  WEATHER_ALTITUDE_FT_MIN,
  WEATHER_CELL_INTENSITIES,
  WEATHER_DRIFT_HEADING_DEG_MAX,
  WEATHER_DRIFT_HEADING_DEG_MIN,
  WEATHER_DRIFT_SPEED_KT_MAX,
  WEATHER_DRIFT_SPEED_KT_MIN,
  WEATHER_RADIUS_NM_MAX,
  WEATHER_RADIUS_NM_MIN,
  WIND_DIRECTION_DEG_MAX,
  WIND_DIRECTION_DEG_MIN,
  WIND_SPEED_KT_MAX,
  WIND_SPEED_KT_MIN,
  weatherCellConstraintIssue,
  windProfileAscendingIssue,
  type WeatherCellConstraintIssue,
} from "@/utility/api/scenario";

export type ScenarioWeatherCell = components["schemas"]["WeatherCellDto"];
export type ScenarioWindLevel = components["schemas"]["WindProfileLevelDto"];
export type ScenarioWeatherBlock =
  components["schemas"]["ScenarioWeatherBlockDto"];

export type WeatherCellDraftFields = {
  latitude: string;
  longitude: string;
  radiusNm: string;
  intensity: string;
  baseAltitudeFt: string;
  topAltitudeFt: string;
  driftSpeedKt: string;
  driftHeadingDeg: string;
};

export type WindLevelDraftFields = {
  altitudeFt: string;
  directionDeg: string;
  speedKt: string;
};

export type WeatherCellDraftField = keyof WeatherCellDraftFields | "form";

export type WindLevelDraftField = keyof WindLevelDraftFields | "form";

export const DEFAULT_FPS_WEATHER_CELL_DRAFT: WeatherCellDraftFields = {
  latitude: "35.55",
  longitude: "139.78",
  radiusNm: "10",
  intensity: "MODERATE",
  baseAltitudeFt: "",
  topAltitudeFt: "",
  driftSpeedKt: "",
  driftHeadingDeg: "",
};

export const DEFAULT_FPS_WIND_LEVEL_DRAFT: WindLevelDraftFields = {
  altitudeFt: "3000",
  directionDeg: "270",
  speedKt: "10",
};

const LATITUDE_RULE = { kind: "decimal", min: -90, max: 90 } as const;
const LONGITUDE_RULE = { kind: "decimal", min: -180, max: 180 } as const;
const RADIUS_RULE = {
  kind: "decimal",
  min: WEATHER_RADIUS_NM_MIN,
  max: WEATHER_RADIUS_NM_MAX,
} as const;
const ALTITUDE_RULE = {
  kind: "integer",
  min: WEATHER_ALTITUDE_FT_MIN,
  max: WEATHER_ALTITUDE_FT_MAX,
} as const;
const DRIFT_SPEED_RULE = {
  kind: "decimal",
  min: WEATHER_DRIFT_SPEED_KT_MIN,
  max: WEATHER_DRIFT_SPEED_KT_MAX,
} as const;
const DRIFT_HEADING_RULE = {
  kind: "decimal",
  min: WEATHER_DRIFT_HEADING_DEG_MIN,
  max: WEATHER_DRIFT_HEADING_DEG_MAX,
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

const CELL_ISSUE_MESSAGE: Record<WeatherCellConstraintIssue, MessageKey> = {
  latitude: "fps.weather.error.latitude",
  longitude: "fps.weather.error.longitude",
  radiusNm: "fps.weather.error.radiusNm",
  intensity: "fps.weather.error.intensity",
  baseAltitudeFt: "fps.weather.error.baseAltitudeFt",
  topAltitudeFt: "fps.weather.error.topAltitudeFt",
  baseAboveTop: "fps.weather.error.baseAboveTop",
  driftSpeedKt: "fps.weather.error.driftSpeedKt",
  driftHeadingDeg: "fps.weather.error.driftHeadingDeg",
  driftHeadingRequired: "fps.weather.error.driftHeadingRequired",
  driftSpeedRequired: "fps.weather.error.driftSpeedRequired",
};

const CONSTRAINT_ISSUE_DRAFT_FIELD: Record<
  WeatherCellConstraintIssue,
  WeatherCellDraftField
> = {
  latitude: "form",
  longitude: "form",
  radiusNm: "form",
  intensity: "form",
  baseAltitudeFt: "form",
  topAltitudeFt: "form",
  baseAboveTop: "form",
  driftSpeedKt: "driftSpeedKt",
  driftHeadingDeg: "driftHeadingDeg",
  driftHeadingRequired: "driftHeadingDeg",
  driftSpeedRequired: "driftSpeedKt",
};

export function weatherConstraintIssueToDraftField(
  issue: WeatherCellConstraintIssue
): WeatherCellDraftField {
  return CONSTRAINT_ISSUE_DRAFT_FIELD[issue];
}

let nextRowId = 1;

export function allocateWeatherRowId(): string {
  const id = `wx-row-${nextRowId}`;
  nextRowId += 1;
  return id;
}

export function resetWeatherRowIdCounterForTests(): void {
  nextRowId = 1;
}

export function weatherCellToDraft(
  cell: ScenarioWeatherCell
): WeatherCellDraftFields {
  return {
    latitude: String(cell.latitude),
    longitude: String(cell.longitude),
    radiusNm: String(cell.radiusNm),
    intensity: cell.intensity,
    baseAltitudeFt:
      cell.baseAltitudeFt == null ? "" : String(cell.baseAltitudeFt),
    topAltitudeFt: cell.topAltitudeFt == null ? "" : String(cell.topAltitudeFt),
    driftSpeedKt: cell.driftSpeedKt == null ? "" : String(cell.driftSpeedKt),
    driftHeadingDeg:
      cell.driftHeadingDeg == null ? "" : String(cell.driftHeadingDeg),
  };
}

export function windLevelToDraft(
  level: ScenarioWindLevel
): WindLevelDraftFields {
  return {
    altitudeFt: String(level.altitudeFt),
    directionDeg: String(level.directionDeg),
    speedKt: String(level.speedKt),
  };
}

function parseOptionalDecimal(
  text: string,
  rule: { kind: "decimal"; min: number; max: number },
  field: WeatherCellDraftField,
  errors: Partial<Record<WeatherCellDraftField, MessageKey>>,
  errorKey: MessageKey
): number | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  const parsed = parseNumericText(trimmed, rule);
  if (!parsed.ok) {
    errors[field] = errorKey;
    return null;
  }
  return parsed.value;
}

function parseOptionalAltitude(
  text: string,
  field: "baseAltitudeFt" | "topAltitudeFt",
  errors: Partial<Record<WeatherCellDraftField, MessageKey>>
): number | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  const parsed = parseNumericText(trimmed, ALTITUDE_RULE);
  if (!parsed.ok) {
    errors[field] =
      field === "baseAltitudeFt"
        ? "fps.weather.error.baseAltitudeFt"
        : "fps.weather.error.topAltitudeFt";
    return null;
  }
  return parsed.value;
}

export function parseWeatherCellDraftFields(
  draft: WeatherCellDraftFields
):
  | { ok: true; cell: ScenarioWeatherCell }
  | { ok: false; errors: Partial<Record<WeatherCellDraftField, MessageKey>> } {
  const errors: Partial<Record<WeatherCellDraftField, MessageKey>> = {};

  const latitude = parseNumericText(draft.latitude, LATITUDE_RULE);
  if (!latitude.ok) {
    errors.latitude = "fps.weather.error.latitude";
  }
  const longitude = parseNumericText(draft.longitude, LONGITUDE_RULE);
  if (!longitude.ok) {
    errors.longitude = "fps.weather.error.longitude";
  }
  const radiusNm = parseNumericText(draft.radiusNm, RADIUS_RULE);
  if (!radiusNm.ok) {
    errors.radiusNm = "fps.weather.error.radiusNm";
  }
  if (
    !(WEATHER_CELL_INTENSITIES as readonly string[]).includes(draft.intensity)
  ) {
    errors.intensity = "fps.weather.error.intensity";
  }

  const baseAltitudeFt = parseOptionalAltitude(
    draft.baseAltitudeFt,
    "baseAltitudeFt",
    errors
  );
  const topAltitudeFt = parseOptionalAltitude(
    draft.topAltitudeFt,
    "topAltitudeFt",
    errors
  );
  const driftSpeedKt = parseOptionalDecimal(
    draft.driftSpeedKt,
    DRIFT_SPEED_RULE,
    "driftSpeedKt",
    errors,
    "fps.weather.error.driftSpeedKt"
  );
  const driftHeadingDeg = parseOptionalDecimal(
    draft.driftHeadingDeg,
    DRIFT_HEADING_RULE,
    "driftHeadingDeg",
    errors,
    "fps.weather.error.driftHeadingDeg"
  );

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  const issue = weatherCellConstraintIssue({
    latitude: latitude.ok ? latitude.value : 0,
    longitude: longitude.ok ? longitude.value : 0,
    radiusNm: radiusNm.ok ? radiusNm.value : WEATHER_RADIUS_NM_MIN,
    intensity: draft.intensity,
    baseAltitudeFt,
    topAltitudeFt,
    driftSpeedKt,
    driftHeadingDeg,
  });
  if (issue !== null) {
    errors[weatherConstraintIssueToDraftField(issue)] =
      CELL_ISSUE_MESSAGE[issue];
    return { ok: false, errors };
  }

  const cell: ScenarioWeatherCell = {
    latitude: latitude.ok ? latitude.value : 0,
    longitude: longitude.ok ? longitude.value : 0,
    radiusNm: radiusNm.ok ? radiusNm.value : WEATHER_RADIUS_NM_MIN,
    intensity: draft.intensity as ScenarioWeatherCell["intensity"],
  };
  if (baseAltitudeFt !== null) {
    cell.baseAltitudeFt = baseAltitudeFt;
  }
  if (topAltitudeFt !== null) {
    cell.topAltitudeFt = topAltitudeFt;
  }
  if (driftSpeedKt !== null) {
    cell.driftSpeedKt = driftSpeedKt;
  }
  if (driftHeadingDeg !== null) {
    cell.driftHeadingDeg = driftHeadingDeg;
  }
  return { ok: true, cell };
}

export function parseWindLevelDraftFields(
  draft: WindLevelDraftFields,
  siblingAltitudesFt: readonly number[]
):
  | { ok: true; level: ScenarioWindLevel }
  | { ok: false; errors: Partial<Record<WindLevelDraftField, MessageKey>> } {
  const errors: Partial<Record<WindLevelDraftField, MessageKey>> = {};

  const altitudeFt = parseNumericText(draft.altitudeFt, ALTITUDE_RULE);
  if (!altitudeFt.ok) {
    errors.altitudeFt = "fps.weather.error.altitudeFt";
  }
  const directionDeg = parseNumericText(
    draft.directionDeg,
    WIND_DIRECTION_RULE
  );
  if (!directionDeg.ok) {
    errors.directionDeg = "fps.weather.error.directionDeg";
  }
  const speedKt = parseNumericText(draft.speedKt, WIND_SPEED_RULE);
  if (!speedKt.ok) {
    errors.speedKt = "fps.weather.error.speedKt";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  const level: ScenarioWindLevel = {
    altitudeFt: altitudeFt.ok ? altitudeFt.value : 0,
    directionDeg: directionDeg.ok ? directionDeg.value : WIND_DIRECTION_DEG_MIN,
    speedKt: speedKt.ok ? speedKt.value : 0,
  };

  const mergedAltitudes = [...siblingAltitudesFt, level.altitudeFt].sort(
    (left, right) => left - right
  );
  if (windProfileAscendingIssue(mergedAltitudes) !== null) {
    errors.form = "fps.weather.error.altitudeNotAscending";
    return { ok: false, errors };
  }

  return { ok: true, level };
}

export function sortWindLevelsAscending(
  levels: readonly ScenarioWindLevel[]
): ScenarioWindLevel[] {
  return [...levels].sort((left, right) => left.altitudeFt - right.altitudeFt);
}

export function mergeScenarioWeatherBlock(input: {
  previous: ScenarioWeatherBlock | undefined;
  cells: readonly ScenarioWeatherCell[];
  windProfile: readonly ScenarioWindLevel[];
}): ScenarioWeatherBlock | undefined {
  const previous = input.previous as Record<string, unknown> | undefined;
  const sortedWind = sortWindLevelsAscending(input.windProfile);
  const nextCells = [...input.cells];
  const hasCells = nextCells.length > 0;
  const hasWind = sortedWind.length > 0;
  const keepNullWindProfile = previous?.windProfile === null;
  const previousKeyOrder: string[] = [];
  const extras: Record<string, unknown> = {};
  if (previous !== undefined) {
    for (const key of Object.keys(previous)) {
      previousKeyOrder.push(key);
      if (key !== "cells" && key !== "windProfile") {
        extras[key] = previous[key];
      }
    }
  }

  if (
    !hasCells &&
    !hasWind &&
    !keepNullWindProfile &&
    Object.keys(extras).length === 0
  ) {
    return undefined;
  }

  const orderedKeys: string[] = [];
  const seen = new Set<string>();
  const addKey = (key: string) => {
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    orderedKeys.push(key);
  };

  for (const key of previousKeyOrder) {
    if (key === "windProfile" && !hasWind && !keepNullWindProfile) {
      continue;
    }
    addKey(key);
  }
  addKey("cells");
  if (hasWind) {
    addKey("windProfile");
  }

  const block: Record<string, unknown> = {};
  for (const key of orderedKeys) {
    if (key === "cells") {
      block.cells = nextCells;
      continue;
    }
    if (key === "windProfile") {
      if (hasWind) {
        block.windProfile = sortedWind;
      } else {
        block.windProfile = null;
      }
      continue;
    }
    block[key] = extras[key];
  }

  return block as ScenarioWeatherBlock;
}

export function cellsFromWeatherBlock(
  weather: ScenarioWeatherBlock | undefined
): ScenarioWeatherCell[] {
  if (weather === undefined) {
    return [];
  }
  return [...weather.cells];
}

export function windLevelsFromWeatherBlock(
  weather: ScenarioWeatherBlock | undefined
): ScenarioWindLevel[] {
  if (weather === undefined || weather.windProfile == null) {
    return [];
  }
  return sortWindLevelsAscending(weather.windProfile);
}

export function formatWeatherCellSummary(cell: ScenarioWeatherCell): string {
  const head = `${cell.intensity} ${cell.latitude}, ${cell.longitude} · ${cell.radiusNm} NM`;
  const base = cell.baseAltitudeFt;
  const top = cell.topAltitudeFt;
  let line = head;
  if (typeof base === "number" && typeof top === "number") {
    line = `${head} · ${base}–${top} ft`;
  } else if (typeof base === "number") {
    line = `${head} · base ${base} ft`;
  } else if (typeof top === "number") {
    line = `${head} · top ${top} ft`;
  }
  if (
    typeof cell.driftSpeedKt === "number" &&
    typeof cell.driftHeadingDeg === "number"
  ) {
    return `${line} · drift ${cell.driftSpeedKt} kt / ${cell.driftHeadingDeg}`;
  }
  if (typeof cell.driftSpeedKt === "number") {
    return `${line} · drift ${cell.driftSpeedKt} kt`;
  }
  return line;
}

export function formatWindLevelSummary(level: ScenarioWindLevel): string {
  return `${level.altitudeFt} ft · ${level.directionDeg}° / ${level.speedKt} kt`;
}

export { MAX_WEATHER_CELLS, MAX_WIND_PROFILE_LEVELS, WEATHER_CELL_INTENSITIES };
