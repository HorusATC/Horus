import { drawRangeRings } from "@/utility/AtsRouteManager/routeRenderer";
import type { RadarDrawContext } from "../drawContext";

export function drawRangeRingsLayer(drawContext: RadarDrawContext): void {
  const { ctx, snapshot } = drawContext;
  drawRangeRings(
    ctx,
    snapshot.displayRange,
    snapshot.rangeRingsSetting,
    snapshot.compassRoseEnabled ? "northEast" : "east"
  );
}
