import { drawRangeRingsLayer } from "./rangeRingsLayer";
import * as routeRenderer from "@/utility/AtsRouteManager/routeRenderer";
import type { RadarDrawContext } from "../drawContext";

jest.mock("@/utility/AtsRouteManager/routeRenderer", () => ({
  drawRangeRings: jest.fn(),
}));

describe("drawRangeRingsLayer", () => {
  it("places labels northEast when the compass rose is enabled", () => {
    const ctx = {} as CanvasRenderingContext2D;
    const snapshot = {
      displayRange: { range: 100 },
      rangeRingsSetting: { enabled: true, intervalNm: 10 },
      compassRoseEnabled: true,
    };
    drawRangeRingsLayer({
      ctx,
      canvas: {} as HTMLCanvasElement,
      snapshot,
    } as RadarDrawContext);
    expect(routeRenderer.drawRangeRings).toHaveBeenCalledWith(
      ctx,
      snapshot.displayRange,
      snapshot.rangeRingsSetting,
      "northEast"
    );
  });

  it("places labels east when the compass rose is disabled", () => {
    const ctx = {} as CanvasRenderingContext2D;
    const snapshot = {
      displayRange: { range: 100 },
      rangeRingsSetting: { enabled: true, intervalNm: 10 },
      compassRoseEnabled: false,
    };
    drawRangeRingsLayer({
      ctx,
      canvas: {} as HTMLCanvasElement,
      snapshot,
    } as RadarDrawContext);
    expect(routeRenderer.drawRangeRings).toHaveBeenCalledWith(
      ctx,
      snapshot.displayRange,
      snapshot.rangeRingsSetting,
      "east"
    );
  });
});
