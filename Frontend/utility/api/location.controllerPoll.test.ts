import { Aircraft } from "@/utility/aircraft/aircraftClass";
import type { DisplayRange } from "@/types/displayRange";
import { fetchAircraftLocation } from "@/utility/api/location";

/**
 * Regression: location poll must refresh instructedVector (was skipped on the
 * old Controller-only updateAircraftLocationInfo path).
 */
describe("Controller location poll instructedVector", () => {
  const center = { latitude: 35.0, longitude: 139.0 };
  const range: DisplayRange = { range: 400 };

  function seedAircraft(instructedAltitude: number): Aircraft {
    return new Aircraft(
      "ANA404",
      { x: 10, y: 20, altitude: 19000 },
      { latitude: 35.1, longitude: 139.3 },
      { heading: 270, groundSpeed: 290, verticalSpeed: 0 },
      { heading: 270, groundSpeed: 290, altitude: instructedAltitude },
      null,
      "Commercial",
      "A320",
      "KOJ",
      "RJFK",
      "HND",
      "RJTT",
      null,
      "14:30",
      50,
      50,
      0
    );
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("updates instructedVector altitude/heading/groundSpeed after Operator-style control payload in poll", async () => {
    const existing = [seedAircraft(19000)];

    const dto = {
      callsign: "ANA404",
      position: { latitude: 35.1, longitude: 139.3, altitude: 19100 },
      vector: { heading: 270, groundSpeed: 290, verticalSpeed: 500 },
      instructedVector: {
        heading: 180,
        groundSpeed: 310,
        altitude: 25000,
        indicatedAirspeed: null,
        mach: 0.78,
      },
      atcClearance: null,
      type: "COMMERCIAL_PASSENGER",
      model: "A320",
      originIata: "KOJ",
      originIcao: "RJFK",
      destinationIata: "HND",
      destinationIcao: "RJTT",
      eta: "2024-12-13T14:30:00Z",
      squawk: null,
      emergency: "NONE",
      navigationMode: "HEADING",
      goAround: false,
      initialClimb: false,
      towerHandoff: false,
      sectorHandoff: false,
      riskLevel: 0,
      msawAlert: null,
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([dto]),
    }) as unknown as typeof fetch;

    const result = await fetchAircraftLocation(existing, center, range);

    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") {
      throw new Error("expected ok");
    }
    expect(result.data).toHaveLength(1);
    const aircraft = result.data[0];
    expect(aircraft).toBeDefined();
    if (!aircraft) {
      throw new Error("expected updated[0]");
    }
    expect(aircraft.instructedVector.altitude).toBe(25000);
    expect(aircraft.instructedVector.heading).toBe(180);
    expect(aircraft.instructedVector.groundSpeed).toBe(310);
    expect(aircraft.instructedMach).toBe(0.78);
    expect(aircraft.labelPinned).toBe(false);
    expect(aircraft.position.altitude).toBe(19100);
  });

  it("maps null mach to instructedMach null on poll", async () => {
    const existing = [seedAircraft(19000)];
    const dto = {
      callsign: "ANA404",
      position: { latitude: 35.1, longitude: 139.3, altitude: 19100 },
      vector: { heading: 270, groundSpeed: 290, verticalSpeed: 500 },
      instructedVector: {
        heading: 180,
        groundSpeed: 310,
        altitude: 25000,
        indicatedAirspeed: 280,
        mach: null,
      },
      atcClearance: null,
      type: "COMMERCIAL_PASSENGER",
      model: "A320",
      originIata: "KOJ",
      originIcao: "RJFK",
      destinationIata: "HND",
      destinationIcao: "RJTT",
      eta: "2024-12-13T14:30:00Z",
      squawk: null,
      emergency: "NONE",
      navigationMode: "HEADING",
      goAround: false,
      initialClimb: false,
      towerHandoff: false,
      sectorHandoff: false,
      riskLevel: 0,
      msawAlert: null,
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([dto]),
    }) as unknown as typeof fetch;

    const result = await fetchAircraftLocation(existing, center, range);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") {
      throw new Error("expected ok");
    }
    const aircraft = result.data[0];
    expect(aircraft).toBeDefined();
    if (!aircraft) {
      throw new Error("expected aircraft");
    }
    expect(aircraft.instructedMach).toBeNull();
    expect(aircraft.indicatedAirspeedKnots).toBe(280);
    expect(aircraft.labelPinned).toBe(false);
  });

  it("keeps labelPinned false for newly appeared aircraft from poll", async () => {
    const dto = {
      callsign: "JAL999",
      position: { latitude: 35.2, longitude: 139.4, altitude: 20000 },
      vector: { heading: 90, groundSpeed: 300, verticalSpeed: 0 },
      instructedVector: {
        heading: 90,
        groundSpeed: 300,
        altitude: 20000,
        indicatedAirspeed: null,
        mach: 0.82,
      },
      atcClearance: null,
      type: "COMMERCIAL_PASSENGER",
      model: "B738",
      originIata: "HND",
      originIcao: "RJTT",
      destinationIata: "NRT",
      destinationIcao: "RJAA",
      eta: "2024-12-13T15:00:00Z",
      squawk: null,
      emergency: "NONE",
      navigationMode: "HEADING",
      goAround: false,
      initialClimb: false,
      towerHandoff: false,
      sectorHandoff: false,
      riskLevel: 0,
      msawAlert: null,
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([dto]),
    }) as unknown as typeof fetch;

    const result = await fetchAircraftLocation([], center, range);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") {
      throw new Error("expected ok");
    }
    const aircraft = result.data[0];
    expect(aircraft).toBeDefined();
    if (!aircraft) {
      throw new Error("expected aircraft");
    }
    expect(aircraft.callsign).toBe("JAL999");
    expect(aircraft.instructedMach).toBe(0.82);
    expect(aircraft.labelPinned).toBe(false);
  });
});
