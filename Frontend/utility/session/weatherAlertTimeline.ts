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

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function parseJsonRecord(line: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(line);
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function parseAlertSide(
  intensity: unknown,
  trigger: unknown
): WeatherAlertSide | null | undefined {
  const intensityAbsent = intensity === null;
  const triggerAbsent = trigger === null;
  if (intensityAbsent && triggerAbsent) {
    return null;
  }
  if (intensityAbsent || triggerAbsent) {
    return undefined;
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
  const value = parseJsonRecord(line);
  if (value === null) {
    return null;
  }
  if (value.kind !== WEATHER_ALERT_CHANGE_KIND) {
    return null;
  }
  const simTimeSeconds = value.simTimeSeconds;
  const wallTime = value.wallTime;
  const callsign = value.callsign;
  if (!isNonNegativeSafeInteger(simTimeSeconds)) {
    return null;
  }
  if (typeof wallTime !== "string" || wallTime.length === 0) {
    return null;
  }
  if (typeof callsign !== "string" || callsign.length === 0) {
    return null;
  }
  const from = parseAlertSide(value.fromIntensity, value.fromTrigger);
  const to = parseAlertSide(value.toIntensity, value.toTrigger);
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
  const events: WeatherAlertChangeEvent[] = [];
  for (const rawLine of jsonlText.split("\n")) {
    const parsed = parseWeatherAlertChangeLine(rawLine.trim());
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
