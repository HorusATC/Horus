import type { ScenarioJson } from "@/types/scenario";
import hanedaTemplateJson from "@/data/haneda-template.json";

/** Matches Backend ScenarioController MAX_SPAWN_TIME_SECONDS. */
export const MAX_SPAWN_TIME_SECONDS = 86400;

export const INT32_MIN = -2147483648;
export const INT32_MAX = 2147483647;

export const WEATHER_CELL_INTENSITIES = [
  "LIGHT",
  "MODERATE",
  "HEAVY",
  "EXTREME",
] as const;

export const MAX_WEATHER_CELLS = 20;
export const MAX_WIND_PROFILE_LEVELS = 10;
export const WEATHER_RADIUS_NM_MIN = 0.5;
export const WEATHER_RADIUS_NM_MAX = 200;
export const WEATHER_ALTITUDE_FT_MIN = 0;
export const WEATHER_ALTITUDE_FT_MAX = 60000;
export const WEATHER_DRIFT_SPEED_KT_MIN = 0;
export const WEATHER_DRIFT_SPEED_KT_MAX = 150;
export const WEATHER_DRIFT_HEADING_DEG_MIN = 0;
export const WEATHER_DRIFT_HEADING_DEG_MAX = 360;
export const WIND_DIRECTION_DEG_MIN = 1;
export const WIND_DIRECTION_DEG_MAX = 360;
export const WIND_SPEED_KT_MIN = 0;
export const WIND_SPEED_KT_MAX = 99;

export const AUTO_SPAWN_INTERVAL_SECONDS_MIN = 5;
export const AUTO_SPAWN_INTERVAL_SECONDS_MAX = 3600;
export const AUTO_SPAWN_MAX_AIRCRAFT_MIN = 1;
export const AUTO_SPAWN_MAX_AIRCRAFT_MAX = 100;
export const AUTO_SPAWN_TEMPLATES_MIN = 1;
export const AUTO_SPAWN_TEMPLATES_MAX = 20;
export const AUTO_SPAWN_TEMPLATE_WEIGHT_MIN = 1;
export const AUTO_SPAWN_TEMPLATE_WEIGHT_MAX = 10;

const WEATHER_CELL_INTENSITY_SET: ReadonlySet<string> = new Set(
  WEATHER_CELL_INTENSITIES
);

type WeatherCellParsedValues = {
  latitude: number;
  longitude: number;
  radiusNm: number;
  intensity: string;
  baseAltitudeFt: number | null;
  topAltitudeFt: number | null;
  driftSpeedKt: number | null;
  driftHeadingDeg: number | null;
};

export type WeatherCellConstraintIssue =
  | "latitude"
  | "longitude"
  | "radiusNm"
  | "intensity"
  | "baseAltitudeFt"
  | "topAltitudeFt"
  | "baseAboveTop"
  | "driftSpeedKt"
  | "driftHeadingDeg"
  | "driftHeadingRequired"
  | "driftSpeedRequired";

export function weatherCellConstraintIssue(
  values: WeatherCellParsedValues
): WeatherCellConstraintIssue | null {
  if (values.latitude < -90 || values.latitude > 90) {
    return "latitude";
  }
  if (values.longitude < -180 || values.longitude > 180) {
    return "longitude";
  }
  if (
    values.radiusNm < WEATHER_RADIUS_NM_MIN ||
    values.radiusNm > WEATHER_RADIUS_NM_MAX
  ) {
    return "radiusNm";
  }
  if (!WEATHER_CELL_INTENSITY_SET.has(values.intensity)) {
    return "intensity";
  }
  if (values.baseAltitudeFt !== null) {
    if (
      !Number.isInteger(values.baseAltitudeFt) ||
      values.baseAltitudeFt < WEATHER_ALTITUDE_FT_MIN ||
      values.baseAltitudeFt > WEATHER_ALTITUDE_FT_MAX
    ) {
      return "baseAltitudeFt";
    }
  }
  if (values.topAltitudeFt !== null) {
    if (
      !Number.isInteger(values.topAltitudeFt) ||
      values.topAltitudeFt < WEATHER_ALTITUDE_FT_MIN ||
      values.topAltitudeFt > WEATHER_ALTITUDE_FT_MAX
    ) {
      return "topAltitudeFt";
    }
  }
  if (
    values.baseAltitudeFt !== null &&
    values.topAltitudeFt !== null &&
    values.baseAltitudeFt > values.topAltitudeFt
  ) {
    return "baseAboveTop";
  }
  if (values.driftSpeedKt !== null) {
    if (
      !Number.isFinite(values.driftSpeedKt) ||
      values.driftSpeedKt < WEATHER_DRIFT_SPEED_KT_MIN ||
      values.driftSpeedKt > WEATHER_DRIFT_SPEED_KT_MAX
    ) {
      return "driftSpeedKt";
    }
  }
  if (values.driftHeadingDeg !== null) {
    if (
      !Number.isFinite(values.driftHeadingDeg) ||
      values.driftHeadingDeg < WEATHER_DRIFT_HEADING_DEG_MIN ||
      values.driftHeadingDeg > WEATHER_DRIFT_HEADING_DEG_MAX
    ) {
      return "driftHeadingDeg";
    }
  }
  if ((values.driftSpeedKt ?? 0) > 0 && values.driftHeadingDeg === null) {
    return "driftHeadingRequired";
  }
  if (values.driftHeadingDeg !== null && values.driftSpeedKt === null) {
    return "driftSpeedRequired";
  }
  return null;
}

type WindProfileLevelParsedValues = {
  altitudeFt: number;
  directionDeg: number;
  speedKt: number;
};

export type WindProfileLevelConstraintIssue =
  | "altitudeFt"
  | "directionDeg"
  | "speedKt";

export function windProfileLevelConstraintIssue(
  values: WindProfileLevelParsedValues
): WindProfileLevelConstraintIssue | null {
  if (
    !Number.isInteger(values.altitudeFt) ||
    values.altitudeFt < WEATHER_ALTITUDE_FT_MIN ||
    values.altitudeFt > WEATHER_ALTITUDE_FT_MAX
  ) {
    return "altitudeFt";
  }
  if (
    !Number.isInteger(values.directionDeg) ||
    values.directionDeg < WIND_DIRECTION_DEG_MIN ||
    values.directionDeg > WIND_DIRECTION_DEG_MAX
  ) {
    return "directionDeg";
  }
  if (
    !Number.isInteger(values.speedKt) ||
    values.speedKt < WIND_SPEED_KT_MIN ||
    values.speedKt > WIND_SPEED_KT_MAX
  ) {
    return "speedKt";
  }
  return null;
}

export function windProfileAscendingIssue(
  altitudesFt: readonly number[]
): "notAscending" | null {
  for (let i = 1; i < altitudesFt.length; i++) {
    const previous = altitudesFt[i - 1];
    const current = altitudesFt[i];
    if (previous === undefined || current === undefined) {
      return "notAscending";
    }
    if (current <= previous) {
      return "notAscending";
    }
  }
  return null;
}

function isScenarioLike(x: unknown): x is { aircraft: unknown[] } {
  if (x === null || typeof x !== "object") {
    return false;
  }
  return Array.isArray((x as Record<string, unknown>).aircraft);
}

function assertSpawnTime(value: unknown): void {
  if (value === undefined || value === null) {
    return;
  }
  if (typeof value !== "number") {
    throw new Error(
      `Invalid spawnTime: expected a number (got ${typeof value})`
    );
  }
  if (!Number.isInteger(value) || value < 0 || value > MAX_SPAWN_TIME_SECONDS) {
    throw new Error(
      `Invalid spawnTime: must be an integer 0..${MAX_SPAWN_TIME_SECONDS} (got ${String(value)})`
    );
  }
}

function listItemContext(
  collection: string,
  index: number,
  callsign?: string
): string {
  if (callsign) {
    return `${collection}[${index}] (${callsign})`;
  }
  return `${collection}[${index}]`;
}

function assertFiniteNumberField(
  record: Record<string, unknown>,
  field: string,
  prefix: string
): number {
  const value = record[field];
  if (value === undefined) {
    throw new Error(`${prefix}.${field}: missing`);
  }
  if (typeof value !== "number") {
    throw new Error(
      `${prefix}.${field}: expected a number (got ${typeof value})`
    );
  }
  if (!Number.isFinite(value)) {
    throw new Error(`${prefix}.${field}: must be a finite number`);
  }
  return value;
}

function assertInt32Number(value: number, label: string): void {
  if (!Number.isInteger(value)) {
    throw new Error(`${label}: must be an integer`);
  }
  if (value < INT32_MIN || value > INT32_MAX) {
    throw new Error(
      `${label}: must be within int32 [${INT32_MIN}, ${INT32_MAX}]`
    );
  }
}

function assertRequiredInt32Field(
  record: Record<string, unknown>,
  field: string,
  prefix: string
): void {
  const value = assertFiniteNumberField(record, field, prefix);
  assertInt32Number(value, `${prefix}.${field}`);
}

function assertOptionalInt32Field(
  record: Record<string, unknown>,
  field: string,
  prefix: string
): void {
  if (record[field] === undefined) {
    return;
  }
  const value = assertFiniteNumberField(record, field, prefix);
  assertInt32Number(value, `${prefix}.${field}`);
}

function assertLatLonField(
  record: Record<string, unknown>,
  field: "latitude" | "longitude",
  min: number,
  max: number,
  prefix: string
): void {
  const value = assertFiniteNumberField(record, field, prefix);
  if (value < min || value > max) {
    throw new Error(`${prefix}.${field}: must be in [${min}, ${max}]`);
  }
}

function assertNonBlankStringField(
  record: Record<string, unknown>,
  field: string,
  prefix: string
): string {
  const value = record[field];
  if (value === undefined) {
    throw new Error(`${prefix}.${field}: missing`);
  }
  if (typeof value !== "string") {
    throw new Error(
      `${prefix}.${field}: expected a string (got ${typeof value})`
    );
  }
  if (value.trim() === "") {
    throw new Error(`${prefix}.${field}: must be a non-blank string`);
  }
  return value;
}

function assertAirportCodeField(
  record: Record<string, unknown>,
  field: string,
  prefix: string
): void {
  const value = record[field];
  if (value === undefined) {
    throw new Error(`${prefix}.${field}: missing`);
  }
  if (typeof value !== "string") {
    throw new Error(
      `${prefix}.${field}: expected a string (got ${typeof value})`
    );
  }
  if (value.trim() === "") {
    return;
  }
  const stripped = value.trim();
  if (!/^[A-Za-z]{4}$/.test(stripped)) {
    throw new Error(`${prefix}.${field}: must be a 4-letter ICAO code`);
  }
}

function assertRouteWaypoints(route: unknown, prefix: string): void {
  if (!Array.isArray(route)) {
    throw new Error(
      `${prefix}.route: expected an array (got ${route === null ? "null" : typeof route})`
    );
  }
  const waypoints: unknown[] = route;
  for (let i = 0; i < waypoints.length; i++) {
    const wp = waypoints[i];
    const wpPrefix = `${prefix}.route[${i}]`;
    if (wp === null || typeof wp !== "object" || Array.isArray(wp)) {
      throw new Error(`${wpPrefix}: expected a non-null object`);
    }
    const record = wp as Record<string, unknown>;
    assertNonBlankStringField(record, "fix", wpPrefix);
    assertOptionalInt32Field(record, "altitude", wpPrefix);
    assertOptionalInt32Field(record, "speed", wpPrefix);
  }
}

/** OpenAPI InitialPositionDto shape for scenario import (fail before POST /scenario/load). */
export function assertInitialPosition(
  value: unknown,
  index: number,
  callsign?: string,
  collection = "aircraft"
): void {
  const prefix = `Invalid ${listItemContext(collection, index, callsign)} initialPosition`;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${prefix}: expected a non-null object`);
  }
  const pos = value as Record<string, unknown>;
  assertLatLonField(pos, "latitude", -90, 90, prefix);
  assertLatLonField(pos, "longitude", -180, 180, prefix);
  assertRequiredInt32Field(pos, "altitude", prefix);
  assertRequiredInt32Field(pos, "heading", prefix);
  assertRequiredInt32Field(pos, "groundSpeed", prefix);
  assertRequiredInt32Field(pos, "verticalSpeed", prefix);
}

/** OpenAPI FlightPlanDto shape for scenario import (fail before POST /scenario/load). */
export function assertFlightPlan(
  value: unknown,
  index: number,
  callsign?: string,
  collection = "aircraft"
): void {
  let prefix = `Invalid ${listItemContext(collection, index, callsign)} flightPlan`;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${prefix}: expected a non-null object`);
  }
  const fp = value as Record<string, unknown>;
  const resolvedCallsign = assertNonBlankStringField(fp, "callsign", prefix);
  prefix = `Invalid ${listItemContext(collection, index, resolvedCallsign)} flightPlan`;
  assertAirportCodeField(fp, "departureAirport", prefix);
  assertAirportCodeField(fp, "arrivalAirport", prefix);
  assertRequiredInt32Field(fp, "cruiseAltitude", prefix);
  assertRequiredInt32Field(fp, "cruiseSpeed", prefix);
  if (fp.route === undefined) {
    throw new Error(`${prefix}.route: missing`);
  }
  assertRouteWaypoints(fp.route, prefix);
}

function assertRequiredFourLetterIcao(
  record: Record<string, unknown>,
  field: string,
  prefix: string
): void {
  const value = assertNonBlankStringField(record, field, prefix);
  if (!/^[A-Za-z]{4}$/.test(value.trim())) {
    throw new Error(`${prefix}.${field}: must be a 4-letter ICAO code`);
  }
}

/** OpenAPI ScenarioDepartDto shape (catalog existence left to Backend load). */
export function assertDepart(
  value: unknown,
  index: number,
  callsign?: string,
  collection = "aircraft"
): void {
  if (value === undefined || value === null) {
    return;
  }
  const prefix = `Invalid ${listItemContext(collection, index, callsign)} depart`;
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${prefix}: expected a non-null object`);
  }
  const depart = value as Record<string, unknown>;
  assertRequiredFourLetterIcao(depart, "airportIcao", prefix);
  assertNonBlankStringField(depart, "runwayDesignator", prefix);
  const climb = assertFiniteNumberField(depart, "climbAltitudeFt", prefix);
  assertInt32Number(climb, `${prefix}.climbAltitudeFt`);
  if (climb < 1000 || climb > 45000) {
    throw new Error(`${prefix}.climbAltitudeFt: must be in [1000, 45000]`);
  }
  if (
    depart.initialHeadingDeg === undefined ||
    depart.initialHeadingDeg === null
  ) {
    return;
  }
  if (typeof depart.initialHeadingDeg !== "number") {
    throw new Error(
      `${prefix}.initialHeadingDeg: expected a number (got ${typeof depart.initialHeadingDeg})`
    );
  }
  if (!Number.isFinite(depart.initialHeadingDeg)) {
    throw new Error(`${prefix}.initialHeadingDeg: must be a finite number`);
  }
  if (depart.initialHeadingDeg < 0 || depart.initialHeadingDeg >= 360) {
    throw new Error(`${prefix}.initialHeadingDeg: must be in [0, 360)`);
  }
}

/** OpenAPI SpawnWithFlightPlanDto procedureId / transitionId type checks. */
export function assertProcedureRefs(
  aircraft: Record<string, unknown>,
  index: number,
  callsign?: string,
  collection = "aircraft"
): void {
  const prefix = `Invalid ${listItemContext(collection, index, callsign)}`;
  for (const field of ["procedureId", "transitionId"] as const) {
    const value = aircraft[field];
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value !== "string") {
      throw new Error(
        `${prefix} ${field}: expected a string (got ${typeof value})`
      );
    }
  }
}

/** OpenAPI ScenarioAtisSeedDto list (runway catalog existence left to Backend load). */
export function assertAtisSeeds(value: unknown): void {
  if (value === undefined || value === null) {
    return;
  }
  if (!Array.isArray(value)) {
    throw new Error(`Invalid atis: expected an array (got ${typeof value})`);
  }
  const seeds: unknown[] = value;
  for (let j = 0; j < seeds.length; j++) {
    const seed = seeds[j];
    const prefix = `Invalid atis[${j}]`;
    if (seed === null || typeof seed !== "object" || Array.isArray(seed)) {
      throw new Error(`${prefix}: expected a non-null object`);
    }
    const record = seed as Record<string, unknown>;
    assertRequiredFourLetterIcao(record, "icao", prefix);
    assertNonBlankStringField(record, "runwayInUse", prefix);
  }
}

function assertOptionalAltitudeFtField(
  record: Record<string, unknown>,
  field: string,
  prefix: string
): number | null {
  const value = record[field];
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "number") {
    throw new Error(
      `${prefix}.${field}: expected a number (got ${typeof value})`
    );
  }
  if (!Number.isFinite(value)) {
    throw new Error(`${prefix}.${field}: must be a finite number`);
  }
  assertInt32Number(value, `${prefix}.${field}`);
  if (value < WEATHER_ALTITUDE_FT_MIN || value > WEATHER_ALTITUDE_FT_MAX) {
    throw new Error(
      `${prefix}.${field}: must be in [${WEATHER_ALTITUDE_FT_MIN}, ${WEATHER_ALTITUDE_FT_MAX}]`
    );
  }
  return value;
}

function assertOptionalDriftNumberField(
  record: Record<string, unknown>,
  field: string,
  prefix: string,
  min: number,
  max: number
): number | null {
  const value = record[field];
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "number") {
    throw new Error(
      `${prefix}.${field}: expected a number (got ${typeof value})`
    );
  }
  if (!Number.isFinite(value)) {
    throw new Error(`${prefix}.${field}: must be a finite number`);
  }
  if (value < min || value > max) {
    throw new Error(`${prefix}.${field}: must be in [${min}, ${max}]`);
  }
  return value;
}

function throwWeatherCellConstraint(
  prefix: string,
  issue: WeatherCellConstraintIssue
): never {
  switch (issue) {
    case "latitude":
      throw new Error(`${prefix}.latitude: must be in [-90, 90]`);
    case "longitude":
      throw new Error(`${prefix}.longitude: must be in [-180, 180]`);
    case "radiusNm":
      throw new Error(
        `${prefix}.radiusNm: must be in [${WEATHER_RADIUS_NM_MIN}, ${WEATHER_RADIUS_NM_MAX}]`
      );
    case "intensity":
      throw new Error(
        `${prefix}.intensity: must be one of ${WEATHER_CELL_INTENSITIES.join(", ")}`
      );
    case "baseAltitudeFt":
      throw new Error(
        `${prefix}.baseAltitudeFt: must be in [${WEATHER_ALTITUDE_FT_MIN}, ${WEATHER_ALTITUDE_FT_MAX}]`
      );
    case "topAltitudeFt":
      throw new Error(
        `${prefix}.topAltitudeFt: must be in [${WEATHER_ALTITUDE_FT_MIN}, ${WEATHER_ALTITUDE_FT_MAX}]`
      );
    case "baseAboveTop":
      throw new Error(
        `${prefix}: baseAltitudeFt must be less than or equal to topAltitudeFt`
      );
    case "driftSpeedKt":
      throw new Error(
        `${prefix}.driftSpeedKt: must be in [${WEATHER_DRIFT_SPEED_KT_MIN}, ${WEATHER_DRIFT_SPEED_KT_MAX}]`
      );
    case "driftHeadingDeg":
      throw new Error(
        `${prefix}.driftHeadingDeg: must be in [${WEATHER_DRIFT_HEADING_DEG_MIN}, ${WEATHER_DRIFT_HEADING_DEG_MAX}]`
      );
    case "driftHeadingRequired":
      throw new Error(
        `${prefix}: driftHeadingDeg is required when driftSpeedKt is greater than 0`
      );
    case "driftSpeedRequired":
      throw new Error(
        `${prefix}: driftSpeedKt is required when driftHeadingDeg is set`
      );
    default: {
      const _exhaustive: never = issue;
      throw new Error(String(_exhaustive));
    }
  }
}

function throwWindProfileLevelConstraint(
  prefix: string,
  issue: WindProfileLevelConstraintIssue
): never {
  switch (issue) {
    case "altitudeFt":
      throw new Error(
        `${prefix}.altitudeFt: must be in [${WEATHER_ALTITUDE_FT_MIN}, ${WEATHER_ALTITUDE_FT_MAX}]`
      );
    case "directionDeg":
      throw new Error(
        `${prefix}.directionDeg: must be in [${WIND_DIRECTION_DEG_MIN}, ${WIND_DIRECTION_DEG_MAX}]`
      );
    case "speedKt":
      throw new Error(
        `${prefix}.speedKt: must be in [${WIND_SPEED_KT_MIN}, ${WIND_SPEED_KT_MAX}]`
      );
    default: {
      const _exhaustive: never = issue;
      throw new Error(String(_exhaustive));
    }
  }
}

function assertWeatherCell(value: unknown, index: number): void {
  const prefix = `Invalid weather.cells[${index}]`;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${prefix}: expected a non-null object`);
  }
  const cell = value as Record<string, unknown>;
  const latitude = assertFiniteNumberField(cell, "latitude", prefix);
  const longitude = assertFiniteNumberField(cell, "longitude", prefix);
  const radiusNm = assertFiniteNumberField(cell, "radiusNm", prefix);
  const intensity = cell.intensity;
  if (intensity === undefined) {
    throw new Error(`${prefix}.intensity: missing`);
  }
  if (typeof intensity !== "string") {
    throw new Error(
      `${prefix}.intensity: expected a string (got ${typeof intensity})`
    );
  }
  const baseAltitudeFt = assertOptionalAltitudeFtField(
    cell,
    "baseAltitudeFt",
    prefix
  );
  const topAltitudeFt = assertOptionalAltitudeFtField(
    cell,
    "topAltitudeFt",
    prefix
  );
  const driftSpeedKt = assertOptionalDriftNumberField(
    cell,
    "driftSpeedKt",
    prefix,
    Number.NEGATIVE_INFINITY,
    Number.POSITIVE_INFINITY
  );
  const driftHeadingDeg = assertOptionalDriftNumberField(
    cell,
    "driftHeadingDeg",
    prefix,
    Number.NEGATIVE_INFINITY,
    Number.POSITIVE_INFINITY
  );
  const issue = weatherCellConstraintIssue({
    latitude,
    longitude,
    radiusNm,
    intensity,
    baseAltitudeFt,
    topAltitudeFt,
    driftSpeedKt,
    driftHeadingDeg,
  });
  if (issue !== null) {
    throwWeatherCellConstraint(prefix, issue);
  }
}

function assertWindProfileLevel(value: unknown, index: number): void {
  const prefix = `Invalid weather.windProfile[${index}]`;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${prefix}: expected a non-null object`);
  }
  const level = value as Record<string, unknown>;
  const altitudeFt = assertFiniteNumberField(level, "altitudeFt", prefix);
  assertInt32Number(altitudeFt, `${prefix}.altitudeFt`);
  const directionDeg = assertFiniteNumberField(level, "directionDeg", prefix);
  assertInt32Number(directionDeg, `${prefix}.directionDeg`);
  const speedKt = assertFiniteNumberField(level, "speedKt", prefix);
  assertInt32Number(speedKt, `${prefix}.speedKt`);
  const issue = windProfileLevelConstraintIssue({
    altitudeFt,
    directionDeg,
    speedKt,
  });
  if (issue !== null) {
    throwWindProfileLevelConstraint(prefix, issue);
  }
}

export function assertWeather(value: unknown): void {
  if (value === undefined || value === null) {
    return;
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error(
      `Invalid weather: expected a non-null object (got ${Array.isArray(value) ? "array" : typeof value})`
    );
  }
  const weather = value as Record<string, unknown>;
  if (weather.cells === undefined) {
    throw new Error("Invalid weather.cells: missing");
  }
  if (!Array.isArray(weather.cells)) {
    throw new Error(
      `Invalid weather.cells: expected an array (got ${weather.cells === null ? "null" : typeof weather.cells})`
    );
  }
  if (weather.cells.length > MAX_WEATHER_CELLS) {
    throw new Error(
      `Invalid weather.cells: must contain at most ${MAX_WEATHER_CELLS} elements`
    );
  }
  for (let i = 0; i < weather.cells.length; i++) {
    assertWeatherCell(weather.cells[i], i);
  }
  if (weather.windProfile === undefined || weather.windProfile === null) {
    return;
  }
  if (!Array.isArray(weather.windProfile)) {
    throw new Error(
      `Invalid weather.windProfile: expected an array (got ${typeof weather.windProfile})`
    );
  }
  if (weather.windProfile.length > MAX_WIND_PROFILE_LEVELS) {
    throw new Error(
      `Invalid weather.windProfile: must contain at most ${MAX_WIND_PROFILE_LEVELS} elements`
    );
  }
  for (let i = 0; i < weather.windProfile.length; i++) {
    assertWindProfileLevel(weather.windProfile[i], i);
  }
  const altitudes = weather.windProfile.map(
    (entry) => (entry as Record<string, unknown>).altitudeFt as number
  );
  if (windProfileAscendingIssue(altitudes) !== null) {
    throw new Error(
      "Invalid weather.windProfile: altitudes must be strictly ascending"
    );
  }
}

function assertRequiredBoundedInt32Field(
  record: Record<string, unknown>,
  field: string,
  prefix: string,
  min: number,
  max: number
): number {
  const value = assertFiniteNumberField(record, field, prefix);
  assertInt32Number(value, `${prefix}.${field}`);
  if (value < min || value > max) {
    throw new Error(`${prefix}.${field}: must be in [${min}, ${max}]`);
  }
  return value;
}

function assertAutoSpawnTemplate(value: unknown, index: number): void {
  const collection = "autoSpawn.templates";
  if (value === null || typeof value !== "object") {
    throw new Error(
      `Invalid ${collection}: each must have flightPlan and initialPosition`
    );
  }
  const template = value as Record<string, unknown>;
  if (
    template.flightPlan === undefined ||
    template.initialPosition === undefined ||
    template.initialPosition === null
  ) {
    throw new Error(
      `Invalid ${collection}: each must have flightPlan and initialPosition`
    );
  }
  assertFlightPlan(template.flightPlan, index, undefined, collection);
  const callsign = (template.flightPlan as Record<string, unknown>)
    .callsign as string;
  assertInitialPosition(template.initialPosition, index, callsign, collection);
  assertSpawnTime(template.spawnTime);
  assertDepart(template.depart, index, callsign, collection);
  assertProcedureRefs(template, index, callsign, collection);
}

export function assertAutoSpawn(value: unknown): void {
  if (value === undefined || value === null) {
    return;
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error(
      `Invalid autoSpawn: expected a non-null object (got ${Array.isArray(value) ? "array" : typeof value})`
    );
  }
  const autoSpawn = value as Record<string, unknown>;
  const prefix = "Invalid autoSpawn";
  assertRequiredBoundedInt32Field(
    autoSpawn,
    "intervalSeconds",
    prefix,
    AUTO_SPAWN_INTERVAL_SECONDS_MIN,
    AUTO_SPAWN_INTERVAL_SECONDS_MAX
  );
  assertRequiredBoundedInt32Field(
    autoSpawn,
    "maxAircraft",
    prefix,
    AUTO_SPAWN_MAX_AIRCRAFT_MIN,
    AUTO_SPAWN_MAX_AIRCRAFT_MAX
  );
  if (autoSpawn.templates === undefined) {
    throw new Error(`${prefix}.templates: missing`);
  }
  if (!Array.isArray(autoSpawn.templates)) {
    throw new Error(
      `${prefix}.templates: expected an array (got ${autoSpawn.templates === null ? "null" : typeof autoSpawn.templates})`
    );
  }
  if (
    autoSpawn.templates.length < AUTO_SPAWN_TEMPLATES_MIN ||
    autoSpawn.templates.length > AUTO_SPAWN_TEMPLATES_MAX
  ) {
    throw new Error(
      `${prefix}.templates: must contain ${AUTO_SPAWN_TEMPLATES_MIN}..${AUTO_SPAWN_TEMPLATES_MAX} elements`
    );
  }
  for (let i = 0; i < autoSpawn.templates.length; i++) {
    assertAutoSpawnTemplate(autoSpawn.templates[i], i);
  }
  if (autoSpawn.seed !== undefined && autoSpawn.seed !== null) {
    if (typeof autoSpawn.seed !== "number") {
      throw new Error(
        `${prefix}.seed: expected a number (got ${typeof autoSpawn.seed})`
      );
    }
    if (!Number.isFinite(autoSpawn.seed)) {
      throw new Error(`${prefix}.seed: must be a finite number`);
    }
    assertInt32Number(autoSpawn.seed, `${prefix}.seed`);
  }
  if (
    autoSpawn.templateWeights === undefined ||
    autoSpawn.templateWeights === null
  ) {
    return;
  }
  if (!Array.isArray(autoSpawn.templateWeights)) {
    throw new Error(
      `${prefix}.templateWeights: expected an array (got ${typeof autoSpawn.templateWeights})`
    );
  }
  const templateWeights: unknown[] = autoSpawn.templateWeights;
  if (templateWeights.length !== autoSpawn.templates.length) {
    throw new Error(
      `${prefix}.templateWeights: length must match templates length`
    );
  }
  for (let i = 0; i < templateWeights.length; i++) {
    const weight: unknown = templateWeights[i];
    const weightPrefix = `${prefix}.templateWeights[${i}]`;
    if (weight === null || weight === undefined) {
      throw new Error(`${weightPrefix}: missing`);
    }
    if (typeof weight !== "number") {
      throw new Error(
        `${weightPrefix}: expected a number (got ${typeof weight})`
      );
    }
    if (!Number.isFinite(weight)) {
      throw new Error(`${weightPrefix}: must be a finite number`);
    }
    assertInt32Number(weight, weightPrefix);
    if (
      weight < AUTO_SPAWN_TEMPLATE_WEIGHT_MIN ||
      weight > AUTO_SPAWN_TEMPLATE_WEIGHT_MAX
    ) {
      throw new Error(
        `${weightPrefix}: must be in [${AUTO_SPAWN_TEMPLATE_WEIGHT_MIN}, ${AUTO_SPAWN_TEMPLATE_WEIGHT_MAX}]`
      );
    }
  }
}

function assertScenarioJson(value: unknown): asserts value is ScenarioJson {
  if (!isScenarioLike(value)) {
    throw new Error("Invalid scenario: missing aircraft array");
  }
  const seenCallsigns = new Set<string>();
  for (let i = 0; i < value.aircraft.length; i++) {
    const a = value.aircraft[i];
    if (a === null || typeof a !== "object") {
      throw new Error(
        "Invalid aircraft: each must have flightPlan and initialPosition"
      );
    }
    const ac = a as Record<string, unknown>;
    if (
      ac.flightPlan === undefined ||
      ac.initialPosition === undefined ||
      ac.initialPosition === null
    ) {
      throw new Error(
        "Invalid aircraft: each must have flightPlan and initialPosition"
      );
    }
    assertFlightPlan(ac.flightPlan, i);
    const callsign = (ac.flightPlan as Record<string, unknown>)
      .callsign as string;
    if (seenCallsigns.has(callsign)) {
      throw new Error(`Duplicate callsign: ${callsign}`);
    }
    seenCallsigns.add(callsign);
    assertInitialPosition(ac.initialPosition, i, callsign);
    assertSpawnTime(ac.spawnTime);
    assertDepart(ac.depart, i, callsign);
    assertProcedureRefs(ac, i, callsign);
  }
  const root = value as Record<string, unknown>;
  assertAtisSeeds(root.atis);
  assertWeather(root.weather);
  assertAutoSpawn(root.autoSpawn);
}

export function scenarioFromUnknown(value: unknown): ScenarioJson {
  assertScenarioJson(value);
  return value;
}

export const hanedaTemplate: ScenarioJson =
  scenarioFromUnknown(hanedaTemplateJson);

export function toScenarioJsonString(
  scenario: ScenarioJson,
  pretty = true
): string {
  return JSON.stringify(scenario, null, pretty ? 2 : 0);
}

export function getExportFilename(
  scenario: ScenarioJson,
  timestamp = Date.now()
): string {
  const base = `scenario-${scenario.scenarioName ?? "export"}-${timestamp}.json`;
  return base.replace(/\s+/g, "-");
}

export function exportScenario(scenario: ScenarioJson): void {
  const json = toScenarioJsonString(scenario);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = getExportFilename(scenario);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseScenarioJson(json: string): ScenarioJson {
  return scenarioFromUnknown(JSON.parse(json) as unknown);
}

type LoadScenarioResult = {
  ok: boolean;
  message: string;
  aircraftCount?: number;
  spawnedCount?: number;
  scheduledCount?: number;
};

function parseOptionalNonNegativeInt(value: unknown): number | undefined {
  if (!Number.isInteger(value)) {
    return undefined;
  }
  const n = value as number;
  if (n < 0) {
    return undefined;
  }
  return n;
}

export function parseLoadSuccessBody(text: string): {
  aircraftCount?: number;
  spawnedCount?: number;
  scheduledCount?: number;
} {
  const obj = JSON.parse(text) as unknown;
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    return {};
  }
  const record = obj as Record<string, unknown>;
  return {
    aircraftCount: parseOptionalNonNegativeInt(record.aircraftCount),
    spawnedCount: parseOptionalNonNegativeInt(record.spawnedCount),
    scheduledCount: parseOptionalNonNegativeInt(record.scheduledCount),
  };
}

export function loadCountsFromSuccessBody(text: string): {
  aircraftCount?: number;
  spawnedCount?: number;
  scheduledCount?: number;
} {
  try {
    return parseLoadSuccessBody(text);
  } catch {
    return {};
  }
}

export async function loadScenarioAndStart(
  scenario: ScenarioJson
): Promise<LoadScenarioResult> {
  try {
    const response = await fetch("/api/scenario/load", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(scenario),
    });
    if (!response.ok) {
      const text = await response.text();
      const parsed = parseJsonMessage(text);
      return {
        ok: false,
        message: parsed ?? (text || `HTTP ${response.status}`),
      };
    }
    const text = await response.text();
    const counts = loadCountsFromSuccessBody(text);
    return { ok: true, message: "Scenario loaded", ...counts };
  } catch (e) {
    return { ok: false, message: String(e) };
  }
}

// 4xx/5xx レスポンス body から message を抽出。loadScenarioAndStart のテストで間接的にカバー。
// 他箇所で再利用する場合は export を検討。
function parseJsonMessage(text: string): string | null {
  if (!text?.trim()) return null;
  try {
    const obj = JSON.parse(text) as unknown;
    if (obj && typeof obj === "object" && "message" in obj) {
      const m = (obj as { message: unknown }).message;
      if (typeof m === "string") return m;
    }
  } catch {
    /* ignore */
  }
  return null;
}
