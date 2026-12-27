import CoordinateManager from "@/utility/coordinateManager/CoordinateManager";
import { nmToCanvasRadiusPx } from "@/utility/rangeRings/rangeRingsUtils";
import type { WeatherCell, WeatherIntensity } from "@/utility/api/weather";
import {
  WEATHER_ALTITUDE_BAND_DEFAULT,
  weatherCellOverlapsBand,
  type WeatherAltitudeBand,
} from "@/utility/radar/weatherAltitudeBand";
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
