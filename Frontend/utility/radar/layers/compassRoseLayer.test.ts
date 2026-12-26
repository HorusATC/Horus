import { drawCompassRoseLayer } from "./compassRoseLayer";
import * as compassRose from "@/utility/compassRose/compassRose";
import type { RadarDrawContext } from "../drawContext";

jest.mock("@/utility/compassRose/compassRose", () => ({
  drawCompassRose: jest.fn(),
}));

describe("drawCompassRoseLayer", () => {
  it("forwards the enabled flag", () => {
    const ctx = {} as CanvasRenderingContext2D;
    drawCompassRoseLayer({
      ctx,
      canvas: {} as HTMLCanvasElement,
      snapshot: { compassRoseEnabled: true },
    } as RadarDrawContext);
    expect(compassRose.drawCompassRose).toHaveBeenCalledWith(ctx, true);
  });
});
