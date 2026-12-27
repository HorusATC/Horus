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

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function parseAlertSide(
  intensity: unknown,
  trigger: unknown
): WeatherAlertSide | null | undefined {
  if (intensity === null && trigger === null) {
    return null;
  }
  if (typeof intensity !== "string" || typeof trigger !== "string") {
    return undefined;
  }
  if (!isWeatherAlertIntensity(intensity) || !isWeatherAlertTrigger(trigger)) {
    return undefined;
  }
  return { intensity, trigger };
}

function parseWeatherAlertChangeLine(
  line: string
): WeatherAlertChangeEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isRecord(value)) {
    return null;
  }
  if (value.kind !== WEATHER_ALERT_CHANGE_KIND) {
    return null;
  }
  const {
    simTimeSeconds,
    wallTime,
    callsign,
    fromIntensity,
    fromTrigger,
    toIntensity,
    toTrigger,
  } = value;
  if (
    !isNonNegativeSafeInteger(simTimeSeconds) ||
    typeof wallTime !== "string" ||
    wallTime.length === 0 ||
    typeof callsign !== "string" ||
    callsign.length === 0
  ) {
    return null;
  }
  const from = parseAlertSide(fromIntensity, fromTrigger);
  const to = parseAlertSide(toIntensity, toTrigger);
  if (from === undefined || to === undefined) {
    return null;
  }
  return {
    simTimeSeconds,
    wallTime,
    callsign,
    from,
    to,
  };
}

export function parseWeatherAlertChanges(
  jsonlText: string
): WeatherAlertChangeEvent[] {
  if (jsonlText.length === 0) {
    return [];
  }
  const events: WeatherAlertChangeEvent[] = [];
  for (const rawLine of jsonlText.split("\n")) {
    const line = rawLine.trim();
    if (line.length === 0) {
      continue;
    }
    const parsed = parseWeatherAlertChangeLine(line);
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
