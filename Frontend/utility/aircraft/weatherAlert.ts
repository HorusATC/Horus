import type { components } from "@/types/api.generated";

export type WeatherAlertDto = components["schemas"]["WeatherAlertDto"];
export type WeatherAlertIntensity = WeatherAlertDto["intensity"];
export type WeatherAlertTrigger = WeatherAlertDto["trigger"];

export const WEATHER_ALERT_COLORS = {
  MODERATE: "#d29922",
  HEAVY: "#f85149",
  EXTREME: "#bc8cff",
} as const satisfies Record<WeatherAlertIntensity, string>;

export function isWeatherAlertIntensity(
  value: string | null | undefined
): value is WeatherAlertIntensity {
  return value === "MODERATE" || value === "HEAVY" || value === "EXTREME";
}

export function isWeatherAlertTrigger(
  value: string | null | undefined
): value is WeatherAlertTrigger {
  return value === "INSIDE" || value === "PREDICTED";
}

export function parseWeatherAlert(
  raw: { intensity?: string; trigger?: string } | null | undefined
): WeatherAlertDto | null {
  if (raw == null) {
    return null;
  }
  if (!isWeatherAlertIntensity(raw.intensity)) {
    return null;
  }
  if (!isWeatherAlertTrigger(raw.trigger)) {
    return null;
  }
  return {
    intensity: raw.intensity,
    trigger: raw.trigger,
  };
}

export function weatherAlertLabel(trigger: WeatherAlertTrigger): "WX" | "WX?" {
  return trigger === "INSIDE" ? "WX" : "WX?";
}

export function weatherAlertColor(intensity: WeatherAlertIntensity): string {
  return WEATHER_ALERT_COLORS[intensity];
}
