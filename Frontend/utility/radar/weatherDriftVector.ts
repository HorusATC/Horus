import { toRadians } from "@/utility/measure/rangeBearing";

export const WEATHER_DRIFT_FORECAST_MINUTES = 5;
export const WEATHER_DRIFT_ARROW_MIN_LENGTH_PX = 6;
export const WEATHER_DRIFT_ARROW_WING_PX = 7;
export const WEATHER_DRIFT_ARROW_WING_OFFSET_DEG = 150;
export const WEATHER_DRIFT_FORECAST_DASH = [4, 4] as const;
export const WEATHER_DRIFT_FORECAST_ALPHA = 0.65;
export const WEATHER_DRIFT_VECTOR_ALPHA = 0.95;
export const WEATHER_DRIFT_SHAFT_LINE_WIDTH = 1.5;
export const WEATHER_DRIFT_TAG_FONT = "10px monospace";
export const WEATHER_DRIFT_TAG_OFFSET_X = 6;

export type WeatherDriftFields = {
  driftSpeedKt?: number | null;
  driftHeadingDeg?: number | null;
};

export function isWeatherCellDrifting(cell: WeatherDriftFields): boolean {
  return (
    Number.isFinite(cell.driftSpeedKt) &&
    (cell.driftSpeedKt as number) > 0 &&
    Number.isFinite(cell.driftHeadingDeg)
  );
}

export function weatherDriftDisplacementNm(driftSpeedKt: number): number {
  return (driftSpeedKt * WEATHER_DRIFT_FORECAST_MINUTES) / 60;
}

export function weatherDriftForecastEndPoint(
  x: number,
  y: number,
  lengthPx: number,
  headingDeg: number
): { endX: number; endY: number } {
  const rad = toRadians(headingDeg);
  return {
    endX: x + lengthPx * Math.sin(rad),
    endY: y - lengthPx * Math.cos(rad),
  };
}

export function weatherDriftArrowWingTips(
  endX: number,
  endY: number,
  headingDeg: number,
  lengthPx: number
): readonly [{ x: number; y: number }, { x: number; y: number }] | null {
  if (lengthPx < WEATHER_DRIFT_ARROW_MIN_LENGTH_PX) {
    return null;
  }
  const leftRad = toRadians(headingDeg + WEATHER_DRIFT_ARROW_WING_OFFSET_DEG);
  const rightRad = toRadians(headingDeg - WEATHER_DRIFT_ARROW_WING_OFFSET_DEG);
  return [
    {
      x: endX + WEATHER_DRIFT_ARROW_WING_PX * Math.sin(leftRad),
      y: endY - WEATHER_DRIFT_ARROW_WING_PX * Math.cos(leftRad),
    },
    {
      x: endX + WEATHER_DRIFT_ARROW_WING_PX * Math.sin(rightRad),
      y: endY - WEATHER_DRIFT_ARROW_WING_PX * Math.cos(rightRad),
    },
  ];
}

export function formatWeatherDriftTag(
  headingDeg: number,
  speedKt: number
): string {
  const normalisedHeading = ((Math.round(headingDeg) % 360) + 360) % 360;
  const roundedSpeed = Math.round(speedKt);
  return `${String(normalisedHeading).padStart(3, "0")}/${roundedSpeed}`;
}
