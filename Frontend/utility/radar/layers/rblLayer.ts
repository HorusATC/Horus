import { Aircraft } from "@/utility/aircraft/aircraftClass";
import CoordinateManager from "@/utility/coordinateManager/CoordinateManager";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";
import type { RblEndpoint, RblLine } from "@/types/rblTool";
import type { Coordinate } from "@/types/coordinate";
import type { DisplayRange } from "@/types/displayRange";
import {
  formatRblLabel,
  haversineDistanceNm,
  horizontalCpaSeconds,
  initialBearingDeg,
} from "@/utility/measure/rangeBearing";
import type { RadarDrawContext } from "../drawContext";

export function resolveRblEndpointGeo(
  endpoint: RblEndpoint,
  fleet: readonly Aircraft[]
): {
  latitude: number;
  longitude: number;
  aircraft: Aircraft | null;
} | null {
  if (endpoint.kind === "geo") {
    return {
      latitude: endpoint.latitude,
      longitude: endpoint.longitude,
      aircraft: null,
    };
  }
  const aircraft = fleet.find((a) => a.callsign === endpoint.callsign);
  if (!aircraft) {
    return null;
  }
  return {
    latitude: aircraft.geoPosition.latitude,
    longitude: aircraft.geoPosition.longitude,
    aircraft,
  };
}

export function drawRblLine(
  ctx: CanvasRenderingContext2D,
  line: RblLine,
  fleet: readonly Aircraft[],
  centerCoordinate: Coordinate,
  displayRange: DisplayRange
): void {
  const start = resolveRblEndpointGeo(line.start, fleet);
  const end = resolveRblEndpointGeo(line.end, fleet);
  if (start == null || end == null) {
    return;
  }
  const startCanvas = CoordinateManager.calculateCanvasCoordinates(
    { latitude: start.latitude, longitude: start.longitude },
    centerCoordinate,
    displayRange
  );
  const endCanvas = CoordinateManager.calculateCanvasCoordinates(
    { latitude: end.latitude, longitude: end.longitude },
    centerCoordinate,
    displayRange
  );
  ctx.save();
  ctx.strokeStyle = "#67e8f9";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(startCanvas.x, startCanvas.y);
  ctx.lineTo(endCanvas.x, endCanvas.y);
  ctx.stroke();

  const startGeo = {
    latitude: start.latitude,
    longitude: start.longitude,
  };
  const endGeo = { latitude: end.latitude, longitude: end.longitude };
  const distanceNm = haversineDistanceNm(startGeo, endGeo);
  const bearingDeg = initialBearingDeg(startGeo, endGeo);
  let cpaSeconds: number | null = null;
  if (start.aircraft != null && end.aircraft != null) {
    cpaSeconds = horizontalCpaSeconds(
      startGeo,
      {
        headingDeg:
          start.aircraft.vector.track ?? start.aircraft.vector.heading,
        groundSpeedKt: start.aircraft.vector.groundSpeed,
      },
      endGeo,
      {
        headingDeg: end.aircraft.vector.track ?? end.aircraft.vector.heading,
        groundSpeedKt: end.aircraft.vector.groundSpeed,
      }
    );
  }
  const label = formatRblLabel(distanceNm, bearingDeg, cpaSeconds);
  const midX = (startCanvas.x + endCanvas.x) / 2;
  const midY = (startCanvas.y + endCanvas.y) / 2;
  ctx.fillStyle = "#67e8f9";
  ctx.font = GLOBAL_CONSTANTS.FONT_STYLE_IN_CANVAS;
  ctx.textAlign = "center";
  ctx.fillText(label, midX, midY - 6);
  ctx.restore();
}

export function drawRblLayer(drawContext: RadarDrawContext): void {
  const { ctx, snapshot } = drawContext;
  const line = snapshot.activeRbl;
  if (line == null) {
    return;
  }
  drawRblLine(
    ctx,
    line,
    snapshot.controllingAircrafts,
    snapshot.centerCoordinate,
    snapshot.displayRange
  );
}
