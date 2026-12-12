import type { Coordinate } from "@/types/coordinate";
import {
  NM_TO_KM,
  destinationPointKm,
  haversineDistanceKm,
  initialBearingRad,
  toRadians,
} from "../measure/rangeBearing";
import { GLOBAL_SETTINGS } from "../globals/settings";
import type { DisplayRange } from "@/types/displayRange";

// 地球の丸みを考慮にいれ、緯度・経度をキャンバス上の座標に変換するクラス
class CoordinateManager {
  /**
   * 緯度・経度をキャンバス上の座標に変換します。
   * @param centerLatitude 中心の緯度
   * @param centerLongitude 中心の経度
   * @param range 表示領域の1辺の長さ（キロメートル）
   * @param targetLatitude 対象の緯度
   * @param targetLongitude 対象の経度
   * @returns キャンバス上の座標 {x, y}
   */
  public static calculateCanvasCoordinates(
    pointCoordinate: Coordinate,
    centerCoordinate: Coordinate,
    displayRange: DisplayRange
  ): { x: number; y: number } {
    const distanceKm = haversineDistanceKm(centerCoordinate, pointCoordinate);
    const bearing = initialBearingRad(centerCoordinate, pointCoordinate);

    // Scale distance to canvas pixels
    // const pixelsPerKm = range / this.canvasWidth;
    const pixelsPerKm = GLOBAL_SETTINGS.canvasWidth / displayRange.range;
    const distancePx = distanceKm * pixelsPerKm;

    // Calculate canvas coordinates
    const canvasX =
      GLOBAL_SETTINGS.canvasWidth / 2 + distancePx * Math.sin(bearing);
    const canvasY =
      GLOBAL_SETTINGS.canvasHeight / 2 - distancePx * Math.cos(bearing);

    return { x: canvasX, y: canvasY };
  }

  /**
   * キャンバス上の座標を緯度・経度に変換します。
   * @param canvasX キャンバス上のX座標
   * @param canvasY キャンバス上のY座標
   * @param centerCoordinate 中心の緯度・経度
   * @param displayRange 表示領域の1辺の長さ（キロメートル）
   * @returns 緯度・経度 {latitude, longitude}
   */
  public static calculateGeoCoordinates(
    canvasX: number,
    canvasY: number,
    centerCoordinate: Coordinate,
    displayRange: DisplayRange
  ): { latitude: number; longitude: number } {
    // Calculate the distance from the center of the canvas
    const deltaX = canvasX - GLOBAL_SETTINGS.canvasWidth / 2;
    const deltaY = GLOBAL_SETTINGS.canvasHeight / 2 - canvasY;
    const distancePx = Math.sqrt(deltaX ** 2 + deltaY ** 2);

    // Scale pixels to kilometers
    const pixelsPerKm = GLOBAL_SETTINGS.canvasWidth / displayRange.range;
    const distanceKm = distancePx / pixelsPerKm;

    // Calculate the bearing from the center point to the canvas point
    const bearing = Math.atan2(deltaX, deltaY);

    return destinationPointKm(centerCoordinate, bearing, distanceKm);
  }

  /**
   * Calculates the canvas endpoint of the velocity vector from current speed and heading.
   * Uses displacement = (1 minute of travel at current speed) × `durationMinutes` (default 1).
   * @param durationMinutes - Lookahead time in minutes (e.g. 0.5–10).
   */
  public static calculateFuturePositionOnCanvas(
    speed: number,
    heading: number,
    canvasWidth: number,
    canvasHeight: number,
    displayRange: DisplayRange,
    currentPosition: { x: number; y: number },
    durationMinutes: number = 1
  ): { futureX: number; futureY: number } {
    // Convert speed from knots to kilometers per minute
    const speedKmPerMin = (speed * NM_TO_KM) / 60;

    // Convert heading from degrees to radians
    const headingRad = toRadians(heading - 90);

    // Ground displacement (km) over `durationMinutes` (1-minute basis × minutes).
    const deltaXKm = speedKmPerMin * Math.cos(headingRad) * durationMinutes;
    const deltaYKm = -speedKmPerMin * Math.sin(headingRad) * durationMinutes;

    const kmPerPixel = displayRange.range / canvasWidth;
    const deltaXPx = deltaXKm / kmPerPixel;
    // Screen Y is down-positive; combined with the velocity Y convention, use −(km→px).
    const deltaYPx = -deltaYKm / kmPerPixel;

    const futureX = currentPosition.x + deltaXPx;
    const futureY = currentPosition.y + deltaYPx;

    return {
      futureX: Math.min(Math.max(futureX, 0), canvasWidth),
      futureY: Math.min(Math.max(futureY, 0), canvasHeight),
    };
  }
}

export default CoordinateManager;
