import { nmToCanvasRadiusPx } from "@/utility/rangeRings/rangeRingsUtils";
import {
  previewCanvasToGeo,
  toCanvas,
} from "@/utility/flightPlanSetup/routePreviewGeometry";

export const WEATHER_CELL_COORD_DECIMALS = 4;

export function roundWeatherCellCoordinate(value: number): number {
  const factor = 10 ** WEATHER_CELL_COORD_DECIMALS;
  return Math.round(value * factor) / factor;
}

export function canvasPointToWeatherCellCenter(
  canvasX: number,
  canvasY: number,
  center: { latitude: number; longitude: number },
  range: number,
  dispW: number,
  dispH: number
): { latitude: number; longitude: number } {
  const geo = previewCanvasToGeo(canvasX, canvasY, center, range, dispW, dispH);
  return {
    latitude: roundWeatherCellCoordinate(geo.latitude),
    longitude: roundWeatherCellCoordinate(geo.longitude),
  };
}

export function isPointerInsideWeatherCellCircle(
  canvasX: number,
  canvasY: number,
  cell: { latitude: number; longitude: number; radiusNm: number },
  center: { latitude: number; longitude: number },
  range: number,
  dispW: number,
  dispH: number
): boolean {
  if (
    !Number.isFinite(cell.latitude) ||
    !Number.isFinite(cell.longitude) ||
    !Number.isFinite(cell.radiusNm)
  ) {
    return false;
  }
  const { x, y } = toCanvas(
    cell.latitude,
    cell.longitude,
    center,
    range,
    dispW,
    dispH
  );
  const radiusPx = nmToCanvasRadiusPx(cell.radiusNm, dispW, range);
  const dx = canvasX - x;
  const dy = canvasY - y;
  return dx * dx + dy * dy <= radiusPx * radiusPx;
}
