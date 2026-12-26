import { renderMap } from "@/utility/AtsRouteManager/routeRenderer";
import type { RadarDrawContext } from "../drawContext";

export function drawMapLayer(drawContext: RadarDrawContext): void {
  const { ctx, snapshot } = drawContext;
  const { atsRouteData } = snapshot;
  renderMap(
    atsRouteData.waypoints,
    atsRouteData.radioNavigationAids,
    atsRouteData.atsLowerRoutes,
    atsRouteData.rnavRoutes,
    ctx,
    snapshot.isDisplaying,
    snapshot.centerCoordinate,
    snapshot.displayRange
  );
}
