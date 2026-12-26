import { drawMapLayer } from "./mapLayer";
import * as routeRenderer from "@/utility/AtsRouteManager/routeRenderer";
import type { RadarDrawContext } from "../drawContext";

jest.mock("@/utility/AtsRouteManager/routeRenderer", () => ({
  renderMap: jest.fn(),
}));

describe("drawMapLayer", () => {
  it("forwards route data to renderMap", () => {
    const ctx = {} as CanvasRenderingContext2D;
    const snapshot = {
      atsRouteData: {
        waypoints: [],
        radioNavigationAids: [],
        atsLowerRoutes: [],
        rnavRoutes: [],
      },
      isDisplaying: { waypointPoint: true },
      centerCoordinate: { latitude: 1, longitude: 2 },
      displayRange: { range: 50 },
    };
    drawMapLayer({
      ctx,
      canvas: {} as HTMLCanvasElement,
      snapshot,
    } as unknown as RadarDrawContext);
    expect(routeRenderer.renderMap).toHaveBeenCalledWith(
      [],
      [],
      [],
      [],
      ctx,
      snapshot.isDisplaying,
      snapshot.centerCoordinate,
      snapshot.displayRange
    );
  });
});
