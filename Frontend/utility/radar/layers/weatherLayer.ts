import CoordinateManager from "@/utility/coordinateManager/CoordinateManager";
import { nmToCanvasRadiusPx } from "@/utility/rangeRings/rangeRingsUtils";
import type { WeatherCell, WeatherIntensity } from "@/utility/api/weather";
import {
  WEATHER_ALTITUDE_BAND_DEFAULT,
  weatherCellOverlapsBand,
  type WeatherAltitudeBand,
} from "@/utility/radar/weatherAltitudeBand";
import {
  WEATHER_DRIFT_FORECAST_ALPHA,
  WEATHER_DRIFT_FORECAST_DASH,
  WEATHER_DRIFT_SHAFT_LINE_WIDTH,
  WEATHER_DRIFT_TAG_FONT,
  WEATHER_DRIFT_TAG_OFFSET_X,
  WEATHER_DRIFT_VECTOR_ALPHA,
  formatWeatherDriftTag,
  isWeatherCellDrifting,
  weatherDriftArrowWingTips,
  weatherDriftDisplacementNm,
  weatherDriftForecastEndPoint,
} from "@/utility/radar/weatherDriftVector";
import type { RadarDrawContext } from "../drawContext";

export const WEATHER_CELL_FILL_ALPHA = 0.35;

export const WEATHER_INTENSITY_COLORS: Record<WeatherIntensity, string> = {
  LIGHT: "#2ea043",
  MODERATE: "#d29922",
  HEAVY: "#f85149",
  EXTREME: "#bc8cff",
};

export function weatherCellFillStyle(intensity: WeatherIntensity): string {
  return WEATHER_INTENSITY_COLORS[intensity];
}

export function drawWeatherCellDriftVector(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  cell: WeatherCell,
  x: number,
  y: number,
  radiusPx: number,
  color: string,
  displayRange: RadarDrawContext["snapshot"]["displayRange"]
): void {
  const driftSpeedKt = cell.driftSpeedKt as number;
  const driftHeadingDeg = cell.driftHeadingDeg as number;
  const lengthPx = nmToCanvasRadiusPx(
    weatherDriftDisplacementNm(driftSpeedKt),
    canvas.width,
    displayRange.range
  );
  const { endX, endY } = weatherDriftForecastEndPoint(
    x,
    y,
    lengthPx,
    driftHeadingDeg
  );

  ctx.setLineDash([...WEATHER_DRIFT_FORECAST_DASH]);
  ctx.globalAlpha = WEATHER_DRIFT_FORECAST_ALPHA;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(endX, endY, radiusPx, 0, 2 * Math.PI);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.globalAlpha = WEATHER_DRIFT_VECTOR_ALPHA;
  ctx.lineWidth = WEATHER_DRIFT_SHAFT_LINE_WIDTH;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  const wingTips = weatherDriftArrowWingTips(
    endX,
    endY,
    driftHeadingDeg,
    lengthPx
  );
  if (wingTips) {
    for (const tip of wingTips) {
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
    }
  }

  ctx.font = WEATHER_DRIFT_TAG_FONT;
  ctx.fillStyle = color;
  ctx.fillText(
    formatWeatherDriftTag(driftHeadingDeg, driftSpeedKt),
    endX + WEATHER_DRIFT_TAG_OFFSET_X,
    endY
  );

  ctx.lineWidth = 1;
  ctx.globalAlpha = 1;
}

export function drawWeatherCells(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  cells: readonly WeatherCell[],
  centerCoordinate: RadarDrawContext["snapshot"]["centerCoordinate"],
  displayRange: RadarDrawContext["snapshot"]["displayRange"],
  enabled: boolean,
  altitudeBand: WeatherAltitudeBand = WEATHER_ALTITUDE_BAND_DEFAULT
): void {
  if (!enabled || cells.length === 0) {
    return;
  }

  ctx.save();
  ctx.lineWidth = 1;

  for (const cell of cells) {
    if (!weatherCellOverlapsBand(cell, altitudeBand)) {
      continue;
    }
    const { x, y } = CoordinateManager.calculateCanvasCoordinates(
      { latitude: cell.latitude, longitude: cell.longitude },
      centerCoordinate,
      displayRange
    );
    const radiusPx = nmToCanvasRadiusPx(
      cell.radiusNm,
      canvas.width,
      displayRange.range
    );
    const color = weatherCellFillStyle(cell.intensity);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radiusPx, 0, 2 * Math.PI);
    ctx.globalAlpha = WEATHER_CELL_FILL_ALPHA;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();

    if (isWeatherCellDrifting(cell)) {
      drawWeatherCellDriftVector(
        ctx,
        canvas,
        cell,
        x,
        y,
        radiusPx,
        color,
        displayRange
      );
    }
  }

  ctx.restore();
}

export function drawWeatherLayer(drawContext: RadarDrawContext): void {
  const { ctx, canvas, snapshot } = drawContext;
  drawWeatherCells(
    ctx,
    canvas,
    snapshot.weatherCells,
    snapshot.centerCoordinate,
    snapshot.displayRange,
    snapshot.weatherDisplayEnabled,
    snapshot.weatherAltitudeBand
  );
}
