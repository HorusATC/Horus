import { drawBackgroundLayer } from "./backgroundLayer";
import * as canvasFrame from "../canvasFrame";
import type { RadarDrawContext } from "../drawContext";

jest.mock("../canvasFrame", () => ({
  clearCanvas: jest.fn(),
  resetCanvas2dState: jest.fn(),
}));

describe("drawBackgroundLayer", () => {
  it("clears then resets the 2d state", () => {
    const ctx = {} as CanvasRenderingContext2D;
    const canvas = { width: 1, height: 1 } as HTMLCanvasElement;
    drawBackgroundLayer({ ctx, canvas, snapshot: {} } as RadarDrawContext);
    expect(canvasFrame.clearCanvas).toHaveBeenCalledWith(ctx, canvas);
    expect(canvasFrame.resetCanvas2dState).toHaveBeenCalledWith(ctx);
  });
});
