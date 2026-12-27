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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === "[object Object]";
}

function parseAlertSide(
  intensity: unknown,
  trigger: unknown
): WeatherAlertSide | null | undefined {
  if (intensity === null && trigger === null) {
    return null;
  }
  if (
    !isWeatherAlertIntensity(intensity as string | null | undefined) ||
    !isWeatherAlertTrigger(trigger as string | null | undefined)
  ) {
    return undefined;
  }
  return { intensity, trigger };
}

function coerceWeatherAlertChange(
  value: unknown
): WeatherAlertChangeEvent | null {
  if (!isPlainObject(value)) {
    return null;
  }
  if (value.kind !== WEATHER_ALERT_CHANGE_KIND) {
    return null;
  }
  const simTimeSeconds = value.simTimeSeconds;
  if (!Number.isSafeInteger(simTimeSeconds) || Number(simTimeSeconds) < 0) {
    return null;
  }
  const wallTime = value.wallTime;
  if (typeof wallTime !== "string") {
    return null;
  }
  if (wallTime === "") {
    return null;
  }
  const callsign = value.callsign;
  if (typeof callsign !== "string") {
    return null;
  }
  if (callsign === "") {
    return null;
  }
  const from = parseAlertSide(value.fromIntensity, value.fromTrigger);
  const to = parseAlertSide(value.toIntensity, value.toTrigger);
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
  try {
    return coerceWeatherAlertChange(JSON.parse(line));
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    return null;
  }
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
