import type { WeatherCell } from "@/utility/api/weather";
import {
  WEATHER_CELL_FILL_ALPHA,
  drawWeatherCellDriftVector,
  weatherCellFillStyle,
} from "@/utility/radar/layers/weatherLayer";
import { isWeatherCellDrifting } from "@/utility/radar/weatherDriftVector";
import { nmToCanvasRadiusPx } from "@/utility/rangeRings/rangeRingsUtils";
import { toCanvas } from "@/utility/flightPlanSetup/routePreviewGeometry";

export function drawRoutePreviewWeatherCells(
  ctx: CanvasRenderingContext2D,
  cells: readonly WeatherCell[] | undefined,
  center: { latitude: number; longitude: number },
  range: number,
  width: number,
  height: number
): void {
  if (!cells || cells.length === 0) {
    return;
  }

  ctx.save();
  ctx.lineWidth = 1;

  for (const cell of cells) {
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
