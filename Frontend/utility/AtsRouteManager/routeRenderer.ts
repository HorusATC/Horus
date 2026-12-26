import { Waypoint } from "./RouteInterfaces/Waypoint";
import { Route } from "./RouteInterfaces/Route";
import { RoutePoint } from "./RouteInterfaces/RoutePoint";
import { RadioNavigationAid } from "./RouteInterfaces/RadioNavigationAid";
import CoordinateManager from "../coordinateManager/CoordinateManager";
import { GLOBAL_SETTINGS } from "../globals/settings";
import { GLOBAL_CONSTANTS } from "../globals/constants";

import type { DisplaySettings } from "@/types/routeInfoDisplaySetting";
import type { Coordinate } from "@/types/coordinate";
import type { DisplayRange } from "@/types/displayRange";
import type { RangeRingsSetting } from "@/types/rangeRingsSetting";
import { NM_TO_KM } from "@/utility/measure/rangeBearing";
import { nmToCanvasRadiusPx } from "@/utility/rangeRings/rangeRingsUtils";

export function renderMap(
  waypoints: Waypoint[],
  radioNavAids: RadioNavigationAid[],
  atsRoutes: Route[],
  rnavRoutes: Route[],
  ctx: CanvasRenderingContext2D,
  displaySettings: DisplaySettings = {
    // デフォルト値を設定
    waypointName: false,
    waypointPoint: true,
    radioNavigationAidsName: false,
    radioNavigationAidsPoint: true,
    atsLowerRoute: false,
    rnavRoute: true,
  },
  centerCoordinate: Coordinate,
  displayRange: DisplayRange
) {
  // Draw ATS and RNAV routes
  if (displaySettings.atsLowerRoute) {
    // GLOBAL_SETTINGSではなくdisplaySettingsを使用
    [...atsRoutes].forEach((route) => {
      drawRoute(ctx, route, "#0ff", centerCoordinate, displayRange);
    });
  }
  if (displaySettings.rnavRoute) {
    // GLOBAL_SETTINGSではなくdisplaySettingsを使用
    [...rnavRoutes].forEach((route) => {
      drawRoute(ctx, route, "#376", centerCoordinate, displayRange);
    });
  }

  // Draw all waypoints and radio navigation aids in one loop
  [...waypoints].forEach((point) => {
    drawPoint(
      ctx,
      point,
      "#376",
      displaySettings.waypointName,
      displaySettings.waypointPoint,
      centerCoordinate,
      displayRange
    ); // GLOBAL_SETTINGSではなくdisplaySettingsを使用
  });
  [...radioNavAids].forEach((point) => {
    drawPoint(
      ctx,
      point,
      "#376",
      displaySettings.radioNavigationAidsName,
      displaySettings.radioNavigationAidsPoint,
      centerCoordinate,
      displayRange
    );
  });
}

export interface RunwayMapGeometry {
  airportIcao: string;
  designator: string;
  heading: number;
  approachCourseHeading: number;
  thresholdLatitude: number;
  thresholdLongitude: number;
  departureEndLatitude: number;
  departureEndLongitude: number;
  extensionEndLatitude: number;
  extensionEndLongitude: number;
  /** When false (e.g. RJTT 05), still drawn but not used for JOIN FINAL / threshold distance. */
  usableForLanding?: boolean;
}

export function drawRunways(
  ctx: CanvasRenderingContext2D,
  runways: RunwayMapGeometry[],
  centerCoordinate: Coordinate,
  displayRange: DisplayRange
): void {
  if (runways.length === 0) return;
  ctx.save();
  ctx.strokeStyle = "#8a8";
  ctx.lineWidth = 2;
  for (const rwy of runways) {
    const thr = CoordinateManager.calculateCanvasCoordinates(
      { latitude: rwy.thresholdLatitude, longitude: rwy.thresholdLongitude },
      centerCoordinate,
      displayRange
    );
    const dep = CoordinateManager.calculateCanvasCoordinates(
      {
        latitude: rwy.departureEndLatitude,
        longitude: rwy.departureEndLongitude,
      },
      centerCoordinate,
      displayRange
    );
    const ext = CoordinateManager.calculateCanvasCoordinates(
      {
        latitude: rwy.extensionEndLatitude,
        longitude: rwy.extensionEndLongitude,
      },
      centerCoordinate,
      displayRange
    );
    ctx.beginPath();
    ctx.moveTo(thr.x, thr.y);
    ctx.lineTo(dep.x, dep.y);
    ctx.stroke();
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(thr.x, thr.y);
    ctx.lineTo(ext.x, ext.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

export type RangeRingLabelPlacement = "east" | "northEast";

export function drawRangeRings(
  ctx: CanvasRenderingContext2D,
  displayRange: DisplayRange,
  settings: RangeRingsSetting,
  labelPlacement: RangeRingLabelPlacement = "east"
): void {
  if (!settings.enabled) return;

  ctx.save();

  const centerX = GLOBAL_SETTINGS.canvasWidth / 2;
  const centerY = GLOBAL_SETTINGS.canvasHeight / 2;
  const rangeKm = displayRange.range;
  const canvasWidth = GLOBAL_SETTINGS.canvasWidth;

  const maxRadiusKm = rangeKm / 2;
  const maxRadiusNm = maxRadiusKm / NM_TO_KM;

  ctx.strokeStyle = "#30363d";
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1;

  for (
    let rNm = settings.intervalNm;
    rNm <= maxRadiusNm;
    rNm += settings.intervalNm
  ) {
    const radiusPx = nmToCanvasRadiusPx(rNm, canvasWidth, rangeKm);
    ctx.beginPath();
    ctx.arc(centerX, centerY, radiusPx, 0, 2 * Math.PI);
    ctx.stroke();
  }

  ctx.globalAlpha = 0.8;
  ctx.fillStyle = "#8b949e";
  ctx.font = GLOBAL_CONSTANTS.FONT_STYLE_IN_CANVAS;
  // Reject non-enum defaults (e.g. mutation of "east" → "") so east placement stays explicit.
  if (labelPlacement !== "east" && labelPlacement !== "northEast") {
    throw new Error(
      `invalid range-ring labelPlacement: ${String(labelPlacement)}`
    );
  }
  if (labelPlacement === "northEast") {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
  }

  for (
    let rNm = settings.intervalNm;
    rNm <= maxRadiusNm;
    rNm += settings.intervalNm
  ) {
    const radiusPx = nmToCanvasRadiusPx(rNm, canvasWidth, rangeKm);
    if (labelPlacement === "northEast") {
      // 45° true (NE): avoid overlapping compass-rose "090" on the east radial.
      const labelR = radiusPx + 4;
      const offset = labelR / Math.SQRT2;
      ctx.fillText(`${rNm} NM`, centerX + offset, centerY - offset);
    } else {
      ctx.fillText(`${rNm} NM`, centerX + radiusPx + 4, centerY + 4);
    }
  }

  ctx.restore();
}

function drawPoint(
  ctx: CanvasRenderingContext2D,
  point: Waypoint | RadioNavigationAid,
  color: string,
  isDisplayingName: boolean,
  isDisplayingPoint: boolean,
  centerCoordinate: Coordinate,
  displayRange: DisplayRange
) {
  const { x, y } = CoordinateManager.calculateCanvasCoordinates(
    point,
    centerCoordinate,
    displayRange
  ); // GLOBAL_SETTINGSではなくcenterCoordinateを使用

  const markerSize = 3;

  if (isDisplayingPoint) {
    ctx.beginPath();
    if (point["type"] !== "waypoint") {
      // Checking if it's a RadioNavigationAid
      ctx.arc(x, y, markerSize, 0, 2 * Math.PI);
      ctx.strokeStyle = color; // Color for radio navigation aids
    } else {
      ctx.moveTo(x - markerSize, y);
      ctx.lineTo(x + markerSize, y);
      ctx.moveTo(x, y - markerSize);
      ctx.lineTo(x, y + markerSize);
      ctx.globalAlpha = 0.7; // Set opacity for waypoints
      ctx.strokeStyle = color; // Color for waypoints
    }
    ctx.stroke();
  }

  if (isDisplayingName) {
    ctx.font = GLOBAL_CONSTANTS.FONT_STYLE_IN_CANVAS;
    ctx.fillStyle = color; // Text color
    ctx.fillText(point.name, x + 7, y - 7);
  }
}

function drawRoute(
  ctx: CanvasRenderingContext2D,
  route: Route,
  color: string,
  centerCoordinate: Coordinate,
  displayRange: DisplayRange
) {
  const points = route.points;

  // Draw lines between consecutive points
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    if (!from || !to) continue;
    drawLineBetweenPoints(ctx, from, to, color, centerCoordinate, displayRange);
  }
}

function drawLineBetweenPoints(
  ctx: CanvasRenderingContext2D,
  point1: RoutePoint,
  point2: RoutePoint,
  color: string,
  centerCoordinate: Coordinate,
  displayRange: DisplayRange
) {
  const point1Coordinate = CoordinateManager.calculateCanvasCoordinates(
    point1,
    centerCoordinate,
    displayRange
  );
  const point2Coordinate = CoordinateManager.calculateCanvasCoordinates(
    point2,
    centerCoordinate,
    displayRange
  );

  ctx.beginPath();
  ctx.moveTo(point1Coordinate.x, point1Coordinate.y);
  ctx.lineTo(point2Coordinate.x, point2Coordinate.y);
  ctx.globalAlpha = 0.7; // Set opacity for waypoints
  ctx.strokeStyle = color; // Line color
  ctx.lineWidth = 1;
  ctx.stroke();

  // Draw black circle under the marker
  ctx.beginPath();
  ctx.arc(point1Coordinate.x, point1Coordinate.y, 7, 0, 2 * Math.PI);
  ctx.fillStyle = "black";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(point2Coordinate.x, point2Coordinate.y, 7, 0, 2 * Math.PI);
  ctx.fillStyle = "black";
  ctx.fill();
}
