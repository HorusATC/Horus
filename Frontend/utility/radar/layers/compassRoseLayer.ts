import { drawCompassRose } from "@/utility/compassRose/compassRose";
import type { RadarDrawContext } from "../drawContext";

export function drawCompassRoseLayer(drawContext: RadarDrawContext): void {
  drawCompassRose(drawContext.ctx, drawContext.snapshot.compassRoseEnabled);
}
