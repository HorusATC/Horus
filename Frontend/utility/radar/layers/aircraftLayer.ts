import { DrawAircraft } from "@/utility/aircraft/drawAircraft";
import type { RadarDrawContext } from "../drawContext";

export function drawAircraftLayer(drawContext: RadarDrawContext): void {
  const { ctx, snapshot } = drawContext;
  for (const aircraft of snapshot.controllingAircrafts) {
    DrawAircraft.drawAircraft(
      ctx,
      aircraft,
      snapshot.displayRange,
      snapshot.centerCoordinate,
      snapshot.dataBlockDisplaySetting,
      snapshot.controllerClearanceAltitudeRow,
      snapshot.velocityVectorDurationMinutes,
      snapshot.nowMs,
      snapshot.squawkHighlight,
      snapshot.simulationSpeedMultiplier,
      snapshot.runwayGeometries,
      snapshot.trackHistoryDisplaySetting
    );
  }
}
