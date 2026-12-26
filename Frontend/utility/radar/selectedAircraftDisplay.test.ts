import { Aircraft } from "@/utility/aircraft/aircraftClass";
import { buildSelectedAircraftDisplayUpdate } from "./selectedAircraftDisplay";

function baseAircraft(): Aircraft {
  return new Aircraft(
    "ANA1",
    { x: 1, y: 2, altitude: 1234.6 },
    { latitude: 35.5, longitude: 139.7 },
    { heading: 10.4, groundSpeed: 220.6, verticalSpeed: 0 },
    { heading: 10.4, groundSpeed: 220.6, altitude: 3000.4 },
    null,
    "Commercial",
    "B738",
    "HND",
    "RJTT",
    "CTS",
    "RJCC",
    null,
    "10:00",
    40,
    40,
    0
  );
}

describe("buildSelectedAircraftDisplayUpdate", () => {
  it("uses MACH when instructedMach is set", () => {
    const ac = baseAircraft();
    ac.instructedMach = 0.78;
    ac.indicatedAirspeedKnots = 250;
    expect(buildSelectedAircraftDisplayUpdate(ac)).toEqual({
      callsign: "ANA1",
      speedMode: "MACH",
      instructedMach: 0.78,
      instructedVector: { altitude: 3000, groundSpeed: 221, heading: 10 },
      selectedGeo: { latitude: 35.5, longitude: 139.7, altitude: 1234.6 },
    });
  });

  it("uses IAS when indicatedAirspeedKnots is set without Mach", () => {
    const ac = baseAircraft();
    ac.indicatedAirspeedKnots = 250.4;
    expect(buildSelectedAircraftDisplayUpdate(ac)).toEqual({
      callsign: "ANA1",
      speedMode: "IAS",
      instructedMach: null,
      instructedVector: { altitude: 3000, groundSpeed: 250, heading: 10 },
      selectedGeo: { latitude: 35.5, longitude: 139.7, altitude: 1234.6 },
    });
  });

  it("uses GS otherwise", () => {
    const ac = baseAircraft();
    expect(buildSelectedAircraftDisplayUpdate(ac)).toEqual({
      callsign: "ANA1",
      speedMode: "GS",
      instructedMach: null,
      instructedVector: { altitude: 3000, groundSpeed: 221, heading: 10 },
      selectedGeo: { latitude: 35.5, longitude: 139.7, altitude: 1234.6 },
    });
  });
});
