import { Aircraft } from "@/utility/aircraft/aircraftClass";
import { DrawAircraft } from "@/utility/aircraft/drawAircraft";
import {
  computeLabelPlacements,
  type LabelPlacementAircraft,
} from "@/utility/aircraft/labelPlacement";
import { GLOBAL_SETTINGS } from "@/utility/globals/settings";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import type { RunwayMapGeometry } from "@/utility/AtsRouteManager/routeRenderer";

export function toPlacementAircraft(
  aircraft: Aircraft,
  dataBlockDisplaySetting: DataBlockDisplaySetting,
  controllerClearanceAltitudeRow: boolean,
  runwayGeometries: readonly RunwayMapGeometry[]
): LabelPlacementAircraft {
  return {
    callsign: aircraft.callsign,
    position: aircraft.position,
    label: aircraft.label,
    labelPinned: aircraft.labelPinned,
    hitBottomOffsetPx: DrawAircraft.labelHitBottomOffsetPx(
      aircraft,
      dataBlockDisplaySetting,
      controllerClearanceAltitudeRow,
      runwayGeometries
    ),
  };
}

export function applyLabelPlacements(
  fleet: Aircraft[],
  dataBlockDisplaySetting: DataBlockDisplaySetting,
  controllerClearanceAltitudeRow: boolean,
  runwayGeometries: readonly RunwayMapGeometry[],
  forcePlaceCallsigns?: ReadonlySet<string>
): void {
  computeLabelPlacements(
    fleet.map((aircraft) =>
      toPlacementAircraft(
        aircraft,
        dataBlockDisplaySetting,
        controllerClearanceAltitudeRow,
        runwayGeometries
      )
    ),
    {
      canvas: {
        width: GLOBAL_SETTINGS.canvasWidth,
        height: GLOBAL_SETTINGS.canvasHeight,
      },
      forcePlaceCallsigns,
    }
  );
}
