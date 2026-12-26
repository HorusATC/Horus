import type { ScenarioJson } from "@/types/scenario";
import hanedaTemplateJson from "@/data/haneda-template.json";

/** Matches Backend ScenarioController MAX_SPAWN_TIME_SECONDS. */
export const MAX_SPAWN_TIME_SECONDS = 86400;

export const INT32_MIN = -2147483648;
export const INT32_MAX = 2147483647;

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

function aircraftContext(index: number, callsign?: string): string {
  if (callsign) {
    return `aircraft[${index}] (${callsign})`;
  }
  return `aircraft[${index}]`;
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
  callsign?: string
): void {
  const prefix = `Invalid ${aircraftContext(index, callsign)} initialPosition`;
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
  callsign?: string
): void {
  let prefix = `Invalid ${aircraftContext(index, callsign)} flightPlan`;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${prefix}: expected a non-null object`);
  }
  const fp = value as Record<string, unknown>;
  const resolvedCallsign = assertNonBlankStringField(fp, "callsign", prefix);
  prefix = `Invalid ${aircraftContext(index, resolvedCallsign)} flightPlan`;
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
  callsign?: string
): void {
  if (value === undefined || value === null) {
    return;
  }
  const prefix = `Invalid ${aircraftContext(index, callsign)} depart`;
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
  callsign?: string
): void {
  const prefix = `Invalid ${aircraftContext(index, callsign)}`;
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
  assertAtisSeeds((value as Record<string, unknown>).atis);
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
