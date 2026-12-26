import {
  DATA_BLOCK_HIT_LEFT_PAD_PX,
  DrawAircraft,
} from "@/utility/aircraft/drawAircraft";
import type { Aircraft } from "@/utility/aircraft/aircraftClass";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import type { RunwayMapGeometry } from "@/utility/AtsRouteManager/routeRenderer";

export function isWithinRadius(
  x: number,
  y: number,
  position: { x: number; y: number },
  radius: number
): boolean {
  return (
    x >= position.x - radius &&
    x <= position.x + radius &&
    y >= position.y - radius &&
    y <= position.y + radius
  );
}

export function isWithinLabelBounds(
  x: number,
  y: number,
  labelX: number,
  labelY: number,
  aircraft: Aircraft,
  dataBlockDisplaySetting: DataBlockDisplaySetting,
  controllerClearanceAltitudeRow: boolean,
  runwayGeometries: readonly RunwayMapGeometry[]
): boolean {
  const bottom = DrawAircraft.labelHitBottomOffsetPx(
    aircraft,
    dataBlockDisplaySetting,
    controllerClearanceAltitudeRow,
    runwayGeometries
  );
  return (
    x >= labelX - DATA_BLOCK_HIT_LEFT_PAD_PX &&
    x <= labelX + DrawAircraft.labelHitWidthPx() &&
    y >= labelY - DrawAircraft.labelHitTopPadPx() &&
    y <= labelY + bottom
  );
}
