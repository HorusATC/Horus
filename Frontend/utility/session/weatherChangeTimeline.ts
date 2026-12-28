import { formatSimTime } from "@/utility/session/sessionRecording";
import { normalizeWallTime } from "@/utility/session/sessionEventWallTime";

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

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function isSuccessfulStatus(status: unknown): boolean {
  if (typeof status !== "number") {
    return false;
  }
  if (!Number.isSafeInteger(status)) {
    return false;
  }
  return status >= 200 && status < 300;
}

function isRecordedSimTimeSeconds(value: unknown): value is number {
  if (typeof value !== "number") {
    return false;
  }
  return Number.isSafeInteger(value) && value >= 0;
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

function formatCount(count: number, singular: string): string {
  if (count === 1) {
    return `${count} ${singular}`;
  }
  return `${count} ${singular}s`;
}

function formatCellsAndLevels(cellCount: number, levelCount: number): string {
  return `${formatCount(cellCount, "cell")}, ${formatCount(levelCount, "level")}`;
}

function parseJsonObject(bodyText: string): Record<string, unknown> | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return null;
  }
  return asRecord(parsed);
}

function summarizeWeatherPutBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const cellCount = countArrayField(parsed, "cells");
  if (cellCount === null) {
    return null;
  }
  return formatCount(cellCount, "cell");
}

function summarizeWindProfilePutBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const levelCount = countArrayField(parsed, "levels");
  if (levelCount === null) {
    return null;
  }
  return formatCount(levelCount, "level");
}

function summarizeScenarioLoadBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  if (!Object.prototype.hasOwnProperty.call(parsed, "weather")) {
    return "no weather";
  }
  const weather = parsed.weather;
  if (weather === null || weather === undefined) {
    return "no weather";
  }
  const weatherRecord = asRecord(weather);
  if (weatherRecord === null) {
    return null;
  }
  const cellCount = countArrayField(weatherRecord, "cells");
  if (cellCount === null) {
    return null;
  }
  const windProfile = weatherRecord.windProfile;
  if (windProfile === undefined || windProfile === null) {
    return formatCellsAndLevels(cellCount, 0);
  }
  if (!Array.isArray(windProfile)) {
    return null;
  }
  return formatCellsAndLevels(cellCount, windProfile.length);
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
  const record = asRecord(value);
  if (record === null) {
    return null;
  }
  if (record.kind !== OPERATOR_INPUT_KIND) {
    return null;
  }
  if (!isSuccessfulStatus(record.status)) {
    return null;
  }
  const changeKind = matchWeatherChangeRoute(record.method, record.pathPattern);
  if (changeKind === null) {
    return null;
  }
  const simTimeSeconds = record.simTimeSeconds;
  if (!isRecordedSimTimeSeconds(simTimeSeconds)) {
    return null;
  }
  const wallTime = normalizeWallTime(record.wallTime);
  if (wallTime === null) {
    return null;
  }
  return {
    simTimeSeconds,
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
