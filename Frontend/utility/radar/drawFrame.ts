import type { RadarDrawContext } from "./drawContext";
import { RADAR_DRAW_LAYERS } from "./layerRegistry";

export function drawRadarFrame(drawContext: RadarDrawContext): void {
  for (const layer of RADAR_DRAW_LAYERS) {
    layer.draw(drawContext);
  }
}
