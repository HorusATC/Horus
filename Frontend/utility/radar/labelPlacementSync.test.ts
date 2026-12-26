import {
  applyLabelPlacements,
  toPlacementAircraft,
} from "./labelPlacementSync";
import { Aircraft } from "@/utility/aircraft/aircraftClass";
import * as labelPlacement from "@/utility/aircraft/labelPlacement";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import { GLOBAL_SETTINGS } from "@/utility/globals/settings";

jest.mock("@/utility/aircraft/labelPlacement", () => {
  const actual = jest.requireActual<
    typeof import("@/utility/aircraft/labelPlacement")
  >("@/utility/aircraft/labelPlacement");
  return { ...actual, computeLabelPlacements: jest.fn() };
});

const setting: DataBlockDisplaySetting = {
  squawk: false,
  aircraftType: false,
  eta: false,
  atcClearanceMemo: false,
  etaTimeZone: "UTC",
};

function aircraft(): Aircraft {
  const ac = new Aircraft(
    "JAL1",
    { x: 10, y: 20, altitude: 5000 },
    { latitude: 35, longitude: 139 },
    { heading: 90, groundSpeed: 200, verticalSpeed: 0 },
    { heading: 90, groundSpeed: 200, altitude: 5000 },
    null,
    "Commercial",
    "A320",
    "HND",
    "RJTT",
    "NRT",
    "RJAA",
    null,
    "14:30",
    50,
    50,
    0
  );
  ac.labelPinned = true;
  return ac;
}

describe("toPlacementAircraft", () => {
  it("copies placement fields and hit extent", () => {
    const ac = aircraft();
    const placement = toPlacementAircraft(ac, setting, false, []);
    expect(placement.callsign).toBe("JAL1");
    expect(placement.labelPinned).toBe(true);
    expect(placement.position).toBe(ac.position);
    expect(typeof placement.hitBottomOffsetPx).toBe("number");
  });
});

describe("applyLabelPlacements", () => {
  it("forwards the fleet to computeLabelPlacements", () => {
    GLOBAL_SETTINGS.canvasWidth = 800;
    GLOBAL_SETTINGS.canvasHeight = 600;
    const fleet = [aircraft()];
    applyLabelPlacements(fleet, setting, true, [], new Set(["JAL1"]));
    expect(labelPlacement.computeLabelPlacements).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          callsign: "JAL1",
          labelPinned: true,
        }),
      ],
      {
        canvas: { width: 800, height: 600 },
        forcePlaceCallsigns: new Set(["JAL1"]),
      }
    );
  });
});
