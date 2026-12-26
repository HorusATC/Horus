import { drawRunways } from "@/utility/AtsRouteManager/routeRenderer";
import type { RadarDrawContext } from "../drawContext";

export function drawRunwaysLayer(drawContext: RadarDrawContext): void {
  const { ctx, snapshot } = drawContext;
  drawRunways(
    ctx,
    snapshot.runwayGeometries,
    snapshot.centerCoordinate,
    snapshot.displayRange
  );
}
