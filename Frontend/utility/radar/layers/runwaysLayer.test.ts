import { drawRunwaysLayer } from "./runwaysLayer";
import * as routeRenderer from "@/utility/AtsRouteManager/routeRenderer";
import type { RadarDrawContext } from "../drawContext";

jest.mock("@/utility/AtsRouteManager/routeRenderer", () => ({
  drawRunways: jest.fn(),
}));

describe("drawRunwaysLayer", () => {
  it("forwards runway geometries", () => {
    const ctx = {} as CanvasRenderingContext2D;
    const runways = [{ designator: "16R" }];
    const snapshot = {
      runwayGeometries: runways,
      centerCoordinate: { latitude: 1, longitude: 2 },
      displayRange: { range: 40 },
    };
    drawRunwaysLayer({
      ctx,
      canvas: {} as HTMLCanvasElement,
      snapshot,
    } as RadarDrawContext);
    expect(routeRenderer.drawRunways).toHaveBeenCalledWith(
      ctx,
      runways,
      snapshot.centerCoordinate,
      snapshot.displayRange
    );
  });
});
