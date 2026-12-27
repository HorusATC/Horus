import {
  parseWeatherAlert,
  type WeatherAlertDto,
  type WeatherAlertIntensity,
  type WeatherAlertTrigger,
} from "./weatherAlert";

const TRIGGER_SORT_RANK: Record<WeatherAlertTrigger, number> = {
  INSIDE: 0,
  PREDICTED: 1,
};

const INTENSITY_SORT_RANK: Record<WeatherAlertIntensity, number> = {
  EXTREME: 0,
  HEAVY: 1,
  MODERATE: 2,
};

export const WEATHER_ALERT_BANNER_MAX_LINES = 5;

export type WeatherAlertBannerRow = {
  callsign: string;
  trigger: WeatherAlertTrigger;
  intensity: WeatherAlertIntensity;
  line: string;
};

export type WeatherAlertBannerContent = {
  rows: WeatherAlertBannerRow[];
  moreCount: number;
};

export type WeatherAlertBannerAircraft = {
  callsign: string;
  weatherAlert?: WeatherAlertDto | null;
};

export function formatWeatherAlertBannerLine(
  callsign: string,
  alert: WeatherAlertDto
): string {
  return `${callsign} ${alert.trigger} ${alert.intensity}`;
}

export function compareWeatherAlertBannerRows(
  left: WeatherAlertBannerRow,
  right: WeatherAlertBannerRow
): number {
  const byTrigger =
    TRIGGER_SORT_RANK[left.trigger] - TRIGGER_SORT_RANK[right.trigger];
  if (byTrigger !== 0) {
    return byTrigger;
  }
  const byIntensity =
    INTENSITY_SORT_RANK[left.intensity] - INTENSITY_SORT_RANK[right.intensity];
  if (byIntensity !== 0) {
    return byIntensity;
  }
  if (left.callsign < right.callsign) {
    return -1;
  }
  if (left.callsign > right.callsign) {
    return 1;
  }
  return 0;
}

export function buildWeatherAlertBannerContent(
  aircraft: readonly WeatherAlertBannerAircraft[]
): WeatherAlertBannerContent | null {
  const rows: WeatherAlertBannerRow[] = [];
  for (const entry of aircraft) {
    const alert = parseWeatherAlert(entry.weatherAlert);
    if (alert == null) {
      continue;
    }
    rows.push({
      callsign: entry.callsign,
      trigger: alert.trigger,
      intensity: alert.intensity,
      line: formatWeatherAlertBannerLine(entry.callsign, alert),
    });
  }
  if (rows.length === 0) {
    return null;
  }
  rows.sort(compareWeatherAlertBannerRows);
  const visibleRows = rows.slice(0, WEATHER_ALERT_BANNER_MAX_LINES);
  return {
    rows: visibleRows,
    moreCount: rows.length - visibleRows.length,
  };
}
