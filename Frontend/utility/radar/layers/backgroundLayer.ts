import type { RadarDrawContext } from "../drawContext";
import { clearCanvas, resetCanvas2dState } from "../canvasFrame";

export function drawBackgroundLayer(drawContext: RadarDrawContext): void {
  clearCanvas(drawContext.ctx, drawContext.canvas);
  resetCanvas2dState(drawContext.ctx);
}
