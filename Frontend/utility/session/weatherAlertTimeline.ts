import {
  isWeatherAlertIntensity,
  isWeatherAlertTrigger,
  type WeatherAlertIntensity,
  type WeatherAlertTrigger,
} from "@/utility/aircraft/weatherAlert";
import { formatSimTime } from "@/utility/session/sessionRecording";

export type WeatherAlertSide = {
  intensity: WeatherAlertIntensity;
  trigger: WeatherAlertTrigger;
};

export type WeatherAlertChangeEvent = {
  simTimeSeconds: number;
  wallTime: string;
  callsign: string;
  from: WeatherAlertSide | null;
  to: WeatherAlertSide | null;
};

const WEATHER_ALERT_CHANGE_KIND = "WEATHER_ALERT_CHANGE";

const UNPARSED_LINE_PLACEHOLDER = {
  kind: WEATHER_ALERT_CHANGE_KIND,
  simTimeSeconds: 0,
  wallTime: "unparsed",
  callsign: "UNPARSED",
  fromIntensity: null,
  fromTrigger: null,
  toIntensity: "HEAVY",
  toTrigger: "INSIDE",
} as const;

function normalizeWallTime(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  if (Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function narrowOptionalString(value: unknown): string | null | undefined {
  if (typeof value === "string") {
    return value;
  }
  if (value === null) {
    return null;
  }
  return undefined;
}

function parseAlertSide(
  intensity: unknown,
  trigger: unknown
): WeatherAlertSide | null | undefined {
  if (intensity === null && trigger === null) {
    return null;
  }
  const intensityValue = narrowOptionalString(intensity);
  const triggerValue = narrowOptionalString(trigger);
  if (
    !isWeatherAlertIntensity(intensityValue) ||
    !isWeatherAlertTrigger(triggerValue)
  ) {
    return undefined;
  }
  return { intensity: intensityValue, trigger: triggerValue };
}

function coerceWeatherAlertChange(
  value: unknown
): WeatherAlertChangeEvent | null {
  const kind = (value as { kind?: unknown } | null)?.kind;
  if (kind !== WEATHER_ALERT_CHANGE_KIND) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const simTimeSeconds = record.simTimeSeconds;
  if (!Number.isSafeInteger(simTimeSeconds) || Number(simTimeSeconds) < 0) {
    return null;
  }
  const wallTime = normalizeWallTime(record.wallTime);
  if (wallTime === null) {
    return null;
  }
  const callsign = record.callsign;
  if (typeof callsign !== "string") {
    return null;
  }
  if (callsign === "") {
    return null;
  }
  const from = parseAlertSide(record.fromIntensity, record.fromTrigger);
  const to = parseAlertSide(record.toIntensity, record.toTrigger);
  if (from === undefined || to === undefined) {
    return null;
  }
  return {
    simTimeSeconds: simTimeSeconds as number,
    wallTime,
    callsign,
    from,
    to,
  };
}

function parseWeatherAlertChangeLine(
  line: string
): WeatherAlertChangeEvent | null {
  let value: unknown = UNPARSED_LINE_PLACEHOLDER;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  return coerceWeatherAlertChange(value);
}

export function parseWeatherAlertChanges(
  jsonlText: string
): WeatherAlertChangeEvent[] {
  const events: WeatherAlertChangeEvent[] = [];
  for (const rawLine of jsonlText.split("\n")) {
    const parsed = parseWeatherAlertChangeLine(rawLine);
    if (parsed !== null) {
      events.push(parsed);
    }
  }
  return events;
}

export function formatWeatherAlertSide(side: WeatherAlertSide | null): string {
  if (side === null) {
    return "—";
  }
  return `${side.intensity}/${side.trigger}`;
}

export function formatWeatherAlertChangeRow(
  event: WeatherAlertChangeEvent
): string {
  return `${formatSimTime(event.simTimeSeconds)} ${event.callsign} ${formatWeatherAlertSide(event.from)} → ${formatWeatherAlertSide(event.to)}`;
}
