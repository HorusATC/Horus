import { formatSimTime } from "@/utility/session/sessionRecording";

export type WeatherChangeKind = "CELLS" | "WIND PROFILE" | "SCENARIO LOAD";

export type WeatherChangeEvent = {
  simTimeSeconds: number;
  wallTime: string;
  kind: WeatherChangeKind;
  summary: string;
};

const OPERATOR_INPUT_KIND = "OPERATOR_INPUT";
const DETAILS_UNAVAILABLE = "details unavailable";

const WEATHER_CELLS_PATH = "/api/scenario/weather";
const WIND_PROFILE_PATH = "/api/scenario/wind-profile";
const SCENARIO_LOAD_PATH = "/api/scenario/load";

function normalizeWallTime(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  if (Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function isSuccessfulStatus(status: unknown): status is number {
  return (
    Number.isSafeInteger(status) &&
    (status as number) >= 200 &&
    (status as number) < 300
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function countArrayField(
  record: Record<string, unknown>,
  field: string
): number | null {
  const value = record[field];
  if (!Array.isArray(value)) {
    return null;
  }
  return value.length;
}

function summarizeWeatherPutBody(bodyText: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) {
    return null;
  }
  const cellCount = countArrayField(parsed, "cells");
  if (cellCount === null) {
    return null;
  }
  return `${cellCount} cells`;
}

function summarizeWindProfilePutBody(bodyText: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) {
    return null;
  }
  const levelCount = countArrayField(parsed, "levels");
  if (levelCount === null) {
    return null;
  }
  return `${levelCount} levels`;
}

function summarizeScenarioLoadBody(bodyText: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) {
    return null;
  }
  if (!Object.prototype.hasOwnProperty.call(parsed, "weather")) {
    return "no weather";
  }
  const weather = parsed.weather;
  if (weather === null || weather === undefined) {
    return "no weather";
  }
  if (!isRecord(weather)) {
    return null;
  }
  const cellCount = countArrayField(weather, "cells");
  if (cellCount === null) {
    return null;
  }
  const windProfile = weather.windProfile;
  if (windProfile === undefined || windProfile === null) {
    return `${cellCount} cells, 0 levels`;
  }
  if (!Array.isArray(windProfile)) {
    return null;
  }
  return `${cellCount} cells, ${windProfile.length} levels`;
}

function matchWeatherChangeRoute(
  method: unknown,
  pathPattern: unknown
): WeatherChangeKind | null {
  if (typeof pathPattern !== "string") {
    return null;
  }
  if (method === "PUT" && pathPattern === WEATHER_CELLS_PATH) {
    return "CELLS";
  }
  if (method === "PUT" && pathPattern === WIND_PROFILE_PATH) {
    return "WIND PROFILE";
  }
  if (method === "POST" && pathPattern === SCENARIO_LOAD_PATH) {
    return "SCENARIO LOAD";
  }
  return null;
}

function summarizeBody(
  kind: WeatherChangeKind,
  body: unknown,
  bodyTruncated: unknown
): string {
  if (bodyTruncated === true) {
    return DETAILS_UNAVAILABLE;
  }
  if (typeof body !== "string") {
    return DETAILS_UNAVAILABLE;
  }
  const summary =
    kind === "CELLS"
      ? summarizeWeatherPutBody(body)
      : kind === "WIND PROFILE"
        ? summarizeWindProfilePutBody(body)
        : summarizeScenarioLoadBody(body);
  return summary ?? DETAILS_UNAVAILABLE;
}

function coerceWeatherChange(value: unknown): WeatherChangeEvent | null {
  const kind = (value as { kind?: unknown } | null)?.kind;
  if (kind !== OPERATOR_INPUT_KIND) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (!isSuccessfulStatus(record.status)) {
    return null;
  }
  const changeKind = matchWeatherChangeRoute(record.method, record.pathPattern);
  if (changeKind === null) {
    return null;
  }
  const simTimeSeconds = record.simTimeSeconds;
  if (!Number.isSafeInteger(simTimeSeconds) || Number(simTimeSeconds) < 0) {
    return null;
  }
  const wallTime = normalizeWallTime(record.wallTime);
  if (wallTime === null) {
    return null;
  }
  return {
    simTimeSeconds: simTimeSeconds as number,
    wallTime,
    kind: changeKind,
    summary: summarizeBody(changeKind, record.body, record.bodyTruncated),
  };
}

function parseWeatherChangeLine(line: string): WeatherChangeEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  return coerceWeatherChange(value);
}

export function parseWeatherChanges(jsonlText: string): WeatherChangeEvent[] {
  const events: WeatherChangeEvent[] = [];
  for (const rawLine of jsonlText.split("\n")) {
    const parsed = parseWeatherChangeLine(rawLine);
    if (parsed !== null) {
      events.push(parsed);
    }
  }
  return events;
}

export function formatWeatherChangeRow(event: WeatherChangeEvent): string {
  return `${formatSimTime(event.simTimeSeconds)} ${event.kind} ${event.summary}`;
}
