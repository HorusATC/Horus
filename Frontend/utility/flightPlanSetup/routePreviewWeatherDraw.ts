import type { WeatherCell } from "@/utility/api/weather";
import {
  WEATHER_CELL_FILL_ALPHA,
  drawWeatherCellDriftVector,
  weatherCellFillStyle,
} from "@/utility/radar/layers/weatherLayer";
import { isWeatherCellDrifting } from "@/utility/radar/weatherDriftVector";
import { nmToCanvasRadiusPx } from "@/utility/rangeRings/rangeRingsUtils";
import { toCanvas } from "@/utility/flightPlanSetup/routePreviewGeometry";

export const SELECTED_WEATHER_CELL_OUTLINE = "#ffffff";
export const SELECTED_WEATHER_CELL_LINE_WIDTH = 3;

export function drawRoutePreviewWeatherCells(
  ctx: CanvasRenderingContext2D,
  cells: readonly WeatherCell[] | undefined,
  center: { latitude: number; longitude: number },
  range: number,
  width: number,
  height: number,
  selectedCellIndex?: number | null
): void {
  if (!cells || cells.length === 0) {
    return;
  }

  ctx.save();
  ctx.lineWidth = 1;

  for (let index = 0; index < cells.length; index++) {
    const cell = cells[index];
    if (!cell) {
      continue;
    }
    if (
      !Number.isFinite(cell.latitude) ||
      !Number.isFinite(cell.longitude) ||
      !Number.isFinite(cell.radiusNm)
    ) {
      continue;
    }
    const { x, y } = toCanvas(
      cell.latitude,
      cell.longitude,
      center,
      range,
      width,
      height
    );
    const radiusPx = nmToCanvasRadiusPx(cell.radiusNm, width, range);
    const color = weatherCellFillStyle(cell.intensity);
    const selected = selectedCellIndex === index;
    ctx.fillStyle = color;
    ctx.strokeStyle = selected ? SELECTED_WEATHER_CELL_OUTLINE : color;
    ctx.lineWidth = selected ? SELECTED_WEATHER_CELL_LINE_WIDTH : 1;
    ctx.beginPath();
    ctx.arc(x, y, radiusPx, 0, 2 * Math.PI);
    ctx.globalAlpha = WEATHER_CELL_FILL_ALPHA;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();

    if (isWeatherCellDrifting(cell)) {
      drawWeatherCellDriftVector(
        ctx,
        { width } as HTMLCanvasElement,
        cell,
        x,
        y,
        radiusPx,
        color,
        { range }
      );
    }
  }

  ctx.restore();
}
