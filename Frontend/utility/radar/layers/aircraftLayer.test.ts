import { drawAircraftLayer } from "./aircraftLayer";
import { DrawAircraft } from "@/utility/aircraft/drawAircraft";
import { Aircraft } from "@/utility/aircraft/aircraftClass";
import type { RadarDrawContext } from "../drawContext";

jest.mock("@/utility/aircraft/drawAircraft", () => ({
  DrawAircraft: { drawAircraft: jest.fn() },
}));

function aircraft(callsign: string): Aircraft {
  return new Aircraft(
    callsign,
    { x: 1, y: 2, altitude: 1000 },
    { latitude: 35, longitude: 139 },
    { heading: 90, groundSpeed: 200, verticalSpeed: 0 },
    { heading: 90, groundSpeed: 200, altitude: 1000 },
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
}

describe("drawAircraftLayer", () => {
  it("draws every aircraft with the snapshot settings", () => {
    const ctx = {} as CanvasRenderingContext2D;
    const a = aircraft("A");
    const b = aircraft("B");
    const snapshot = {
      controllingAircrafts: [a, b],
      displayRange: { range: 80 },
      centerCoordinate: { latitude: 35, longitude: 139 },
      dataBlockDisplaySetting: { squawk: false },
      controllerClearanceAltitudeRow: true,
      velocityVectorDurationMinutes: 2,
      nowMs: 123,
      squawkHighlight: "7700",
      simulationSpeedMultiplier: 4,
      runwayGeometries: [],
      trackHistoryDisplaySetting: { count: 3, intervalSec: 10 },
    };
    drawAircraftLayer({
      ctx,
      canvas: {} as HTMLCanvasElement,
      snapshot,
    } as unknown as RadarDrawContext);
    expect(DrawAircraft.drawAircraft).toHaveBeenCalledTimes(2);
    expect(DrawAircraft.drawAircraft).toHaveBeenNthCalledWith(
      1,
      ctx,
      a,
      snapshot.displayRange,
      snapshot.centerCoordinate,
      snapshot.dataBlockDisplaySetting,
      true,
      2,
      123,
      "7700",
      4,
      [],
      snapshot.trackHistoryDisplaySetting
    );
  });
});
