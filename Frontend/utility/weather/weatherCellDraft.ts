import {
  WEATHER_INTENSITIES,
  type WeatherCell,
  type WeatherIntensity,
} from "@/utility/api/weather";
import { parseNumericText } from "@/utility/input/parseNumericText";

export const MAX_WEATHER_CELLS = 20;

export const DEFAULT_WEATHER_CELL_DRAFT = {
  latitude: "35.55",
  longitude: "139.78",
  radiusNm: "10",
  intensity: "MODERATE" as WeatherIntensity,
  baseAltitudeFt: "",
  topAltitudeFt: "",
  driftSpeedKt: "",
  driftHeadingDeg: "",
};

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

const LATITUDE_RULE = { kind: "decimal", min: -90, max: 90 } as const;
const LONGITUDE_RULE = { kind: "decimal", min: -180, max: 180 } as const;
const RADIUS_RULE = { kind: "decimal", min: 0.5, max: 200 } as const;
const ALTITUDE_RULE = { kind: "integer", min: 0, max: 60000 } as const;
const DRIFT_SPEED_RULE = { kind: "decimal", min: 0, max: 150 } as const;
const DRIFT_HEADING_RULE = { kind: "decimal", min: 0, max: 360 } as const;

const INTENSITY_SET: ReadonlySet<string> = new Set(WEATHER_INTENSITIES);

function parseOptionalAltitudeFt(
  text: string,
  fieldLabel: string
): { ok: true; value: number | undefined } | { ok: false; message: string } {
  const trimmed = text.trim();
  if (trimmed === "") {
    return { ok: true, value: undefined };
  }
  const parsed = parseNumericText(trimmed, ALTITUDE_RULE);
  if (!parsed.ok) {
    return {
      ok: false,
      message: `${fieldLabel} must be a whole number from 0 to 60000`,
    };
  }
  return { ok: true, value: parsed.value };
}

function parseOptionalDriftField(
  text: string,
  rule: { kind: "decimal"; min: number; max: number },
  rangeMessage: string
): { ok: true; value: number | undefined } | { ok: false; message: string } {
  const trimmed = text.trim();
  if (trimmed === "") {
    return { ok: true, value: undefined };
  }
  const parsed = parseNumericText(trimmed, rule);
  if (!parsed.ok) {
    return { ok: false, message: rangeMessage };
  }
  return { ok: true, value: parsed.value };
}

export function weatherCellDraftFromCell(
  cell: WeatherCell
): WeatherCellDraftFields {
  return {
    latitude: String(cell.latitude),
    longitude: String(cell.longitude),
    radiusNm: String(cell.radiusNm),
    intensity: cell.intensity,
    baseAltitudeFt:
      typeof cell.baseAltitudeFt === "number"
        ? String(cell.baseAltitudeFt)
        : "",
    topAltitudeFt:
      typeof cell.topAltitudeFt === "number" ? String(cell.topAltitudeFt) : "",
    driftSpeedKt:
      typeof cell.driftSpeedKt === "number" ? String(cell.driftSpeedKt) : "",
    driftHeadingDeg:
      typeof cell.driftHeadingDeg === "number"
        ? String(cell.driftHeadingDeg)
        : "",
  };
}

export function parseWeatherCellDraft(
  draft: WeatherCellDraftFields
): { ok: true; cell: WeatherCell } | { ok: false; message: string } {
  const latitude = parseNumericText(draft.latitude, LATITUDE_RULE);
  if (!latitude.ok) {
    return {
      ok: false,
      message: "Latitude must be a number from -90 to 90",
    };
  }
  const longitude = parseNumericText(draft.longitude, LONGITUDE_RULE);
  if (!longitude.ok) {
    return {
      ok: false,
      message: "Longitude must be a number from -180 to 180",
    };
  }
  const radiusNm = parseNumericText(draft.radiusNm, RADIUS_RULE);
  if (!radiusNm.ok) {
    return {
      ok: false,
      message: "Radius must be a number from 0.5 to 200 NM",
    };
  }
  if (!INTENSITY_SET.has(draft.intensity)) {
    return {
      ok: false,
      message: "Intensity must be LIGHT, MODERATE, HEAVY, or EXTREME",
    };
  }
  const baseAltitude = parseOptionalAltitudeFt(
    draft.baseAltitudeFt,
    "Base altitude"
  );
  if (!baseAltitude.ok) {
    return baseAltitude;
  }
  const topAltitude = parseOptionalAltitudeFt(
    draft.topAltitudeFt,
    "Top altitude"
  );
  if (!topAltitude.ok) {
    return topAltitude;
  }
  if (isWeatherAltitudeBandInvalid(baseAltitude.value, topAltitude.value)) {
    return {
      ok: false,
      message: "Base altitude must be less than or equal to top altitude",
    };
  }

  const driftSpeed = parseOptionalDriftField(
    draft.driftSpeedKt,
    DRIFT_SPEED_RULE,
    "Drift speed must be a number from 0 to 150 kt"
  );
  if (!driftSpeed.ok) {
    return driftSpeed;
  }
  const driftHeading = parseOptionalDriftField(
    draft.driftHeadingDeg,
    DRIFT_HEADING_RULE,
    "Drift heading must be a number from 0 to 360 degrees"
  );
  if (!driftHeading.ok) {
    return driftHeading;
  }
  if ((driftSpeed.value ?? 0) > 0 && driftHeading.value === undefined) {
    return {
      ok: false,
      message: "Drift heading is required when drift speed is greater than 0",
    };
  }
  if (driftHeading.value !== undefined && driftSpeed.value === undefined) {
    return {
      ok: false,
      message: "Drift speed is required when drift heading is set",
    };
  }

  const cell: WeatherCell = {
    latitude: latitude.value,
    longitude: longitude.value,
    radiusNm: radiusNm.value,
    intensity: draft.intensity as WeatherIntensity,
  };
  if (typeof baseAltitude.value === "number") {
    cell.baseAltitudeFt = baseAltitude.value;
  }
  if (typeof topAltitude.value === "number") {
    cell.topAltitudeFt = topAltitude.value;
  }
  if (typeof driftSpeed.value === "number") {
    cell.driftSpeedKt = driftSpeed.value;
  }
  if (typeof driftHeading.value === "number") {
    cell.driftHeadingDeg = driftHeading.value;
  }
  return { ok: true, cell };
}

export function isWeatherAltitudeBandInvalid(
  base: number | undefined,
  top: number | undefined
): boolean {
  return typeof base === "number" && typeof top === "number" && base > top;
}

export function canAddWeatherCell(cellCount: number): boolean {
  return cellCount < MAX_WEATHER_CELLS;
}

export function formatDriftHeadingDeg(headingDeg: number): string {
  return String(headingDeg)
    .split(".")
    .map((part, index) => (index === 0 ? part.padStart(3, "0") : part))
    .join(".");
}

function formatWeatherCellCoordinate(value: number): string {
  return value.toFixed(4);
}

export function formatWeatherCellListLine(
  index: number,
  cell: WeatherCell
): string {
  const head = `#${index + 1} ${cell.intensity} ${formatWeatherCellCoordinate(cell.latitude)}, ${formatWeatherCellCoordinate(cell.longitude)} · ${cell.radiusNm} NM`;
  const base = cell.baseAltitudeFt;
  const top = cell.topAltitudeFt;
  const hasBase = typeof base === "number";
  const hasTop = typeof top === "number";
  let line = head;
  if (hasBase && hasTop) {
    line = `${head} · ${base}–${top} ft`;
  } else if (hasBase) {
    line = `${head} · base ${base} ft`;
  } else if (hasTop) {
    line = `${head} · top ${top} ft`;
  }
  const driftSpeed = cell.driftSpeedKt;
  const driftHeading = cell.driftHeadingDeg;
  const hasDriftSpeed = typeof driftSpeed === "number";
  const hasDriftHeading = typeof driftHeading === "number";
  if (hasDriftSpeed && hasDriftHeading) {
    return `${line} · drift ${driftSpeed} kt / ${formatDriftHeadingDeg(driftHeading)}`;
  }
  if (hasDriftSpeed) {
    return `${line} · drift ${driftSpeed} kt`;
  }
  return line;
}
