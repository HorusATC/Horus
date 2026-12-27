import {
  AIRCRAFT_LOCATION_DTO_FIELD_PARTITION,
  fetchAircraftLocation,
} from "@/utility/api/location";
import type { DisplayRange } from "@/types/displayRange";

describe("AIRCRAFT_LOCATION_DTO_FIELD_PARTITION", () => {
  it("marks emergency as polledMapped with squawk", () => {
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.emergency).toBe(
      "polledMapped"
    );
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.squawk).toBe("polledMapped");
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.callsign).toBe("identity");
  });

  it("marks sectorHandoff as polledMapped independently from towerHandoff", () => {
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.sectorHandoff).toBe(
      "polledMapped"
    );
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.towerHandoff).toBe(
      "polledMapped"
    );
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.emergency).toBe(
      "polledMapped"
    );
  });

  it("marks weatherAlert as polledMapped", () => {
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.weatherAlert).toBe(
      "polledMapped"
    );
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.msawAlert).toBe(
      "polledMapped"
    );
  });

  it("only uses the closed partition kinds", () => {
    const kinds = Object.values(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION);
    expect(kinds).toContain("polledMapped");
    expect(kinds).toContain("identity");
    expect(
      kinds.every((kind) =>
        (["identity", "polledMapped", "polledDeferred"] as const).includes(kind)
      )
    ).toBe(true);
  });
});

describe("fetchAircraftLocation emergency mapping", () => {
  const center = { latitude: 35.0, longitude: 139.0 };
  const range: DisplayRange = { range: 400 };

  function baseDto(emergency: unknown) {
    return {
      callsign: "ANA404",
      position: { latitude: 35.1, longitude: 139.3, altitude: 19100 },
      vector: { heading: 270, groundSpeed: 290, verticalSpeed: 0 },
      instructedVector: {
        heading: 270,
        groundSpeed: 290,
        altitude: 19000,
        indicatedAirspeed: null,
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
      squawk: "1200",
      emergency,
      navigationMode: "HEADING",
      goAround: false,
      initialClimb: false,
      towerHandoff: false,
      sectorHandoff: false,
      riskLevel: 0,
      msawAlert: null,
    };
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ["NONE", "NONE"],
    ["MAYDAY", "MAYDAY"],
    ["PAN_PAN", "PAN_PAN"],
  ] as const)("maps %s from the DTO", async (dtoValue, expected) => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([baseDto(dtoValue)]),
    }) as unknown as typeof fetch;

    const result = await fetchAircraftLocation([], center, range);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") {
      throw new Error("expected ok");
    }
    expect(result.data[0]?.emergency).toBe(expected);
    expect(result.data[0]?.squawk).toBe("1200");
  });

  it("falls back to NONE when emergency is missing", async () => {
    const dto = baseDto(undefined);
    delete (dto as { emergency?: unknown }).emergency;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([dto]),
    }) as unknown as typeof fetch;

    const result = await fetchAircraftLocation([], center, range);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") {
      throw new Error("expected ok");
    }
    expect(result.data[0]?.emergency).toBe("NONE");
  });

  it("falls back to NONE for unknown emergency values", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([baseDto("EMRG")]),
    }) as unknown as typeof fetch;

    const result = await fetchAircraftLocation([], center, range);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") {
      throw new Error("expected ok");
    }
    expect(result.data[0]?.emergency).toBe("NONE");
  });
});

describe("fetchAircraftLocation sectorHandoff mapping", () => {
  const center = { latitude: 35.0, longitude: 139.0 };
  const range: DisplayRange = { range: 400 };

  function baseDto(sectorHandoff: unknown, towerHandoff = false) {
    return {
      callsign: "ANA404",
      position: { latitude: 35.1, longitude: 139.3, altitude: 19100 },
      vector: { heading: 270, groundSpeed: 290, verticalSpeed: 0 },
      instructedVector: {
        heading: 270,
        groundSpeed: 290,
        altitude: 19000,
        indicatedAirspeed: null,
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
      squawk: "1200",
      emergency: "NONE",
      navigationMode: "HEADING",
      goAround: false,
      initialClimb: false,
      towerHandoff,
      sectorHandoff,
      riskLevel: 0,
      msawAlert: null,
    };
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    [true, true],
    [false, false],
    [1, true],
    [0, false],
    [null, false],
    [undefined, false],
  ] as const)(
    "maps DTO sectorHandoff %p to Boolean %p",
    async (dtoValue, expected) => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve([baseDto(dtoValue)]),
      }) as unknown as typeof fetch;

      const result = await fetchAircraftLocation([], center, range);
      expect(result.kind).toBe("ok");
      if (result.kind !== "ok") {
        throw new Error("expected ok");
      }
      expect(result.data[0]?.sectorHandoff).toBe(expected);
      expect(result.data[0]?.towerHandoff).toBe(false);
      expect(result.data[0]?.emergency).toBe("NONE");
    }
  );

  it("keeps sectorHandoff independent from towerHandoff", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([baseDto(true, false)]),
    }) as unknown as typeof fetch;

    const result = await fetchAircraftLocation([], center, range);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") {
      throw new Error("expected ok");
    }
    expect(result.data[0]?.sectorHandoff).toBe(true);
    expect(result.data[0]?.towerHandoff).toBe(false);
  });
});

describe("fetchAircraftLocation weatherAlert mapping", () => {
  const center = { latitude: 35.0, longitude: 139.0 };
  const range: DisplayRange = { range: 400 };

  function baseDto(weatherAlert: unknown) {
    return {
      callsign: "ANA404",
      position: { latitude: 35.1, longitude: 139.3, altitude: 19100 },
      vector: { heading: 270, groundSpeed: 290, verticalSpeed: 0 },
      instructedVector: {
        heading: 270,
        groundSpeed: 290,
        altitude: 19000,
        indicatedAirspeed: null,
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
      squawk: "1200",
      emergency: "NONE",
      navigationMode: "HEADING",
      goAround: false,
      initialClimb: false,
      towerHandoff: false,
      sectorHandoff: false,
      riskLevel: 0,
      msawAlert: null,
      weatherAlert,
    };
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    [
      { intensity: "MODERATE", trigger: "INSIDE" },
      { intensity: "MODERATE", trigger: "INSIDE" },
    ],
    [
      { intensity: "HEAVY", trigger: "PREDICTED" },
      { intensity: "HEAVY", trigger: "PREDICTED" },
    ],
    [
      { intensity: "EXTREME", trigger: "INSIDE" },
      { intensity: "EXTREME", trigger: "INSIDE" },
    ],
  ] as const)("maps %j from the DTO", async (dtoValue, expected) => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([baseDto(dtoValue)]),
    }) as unknown as typeof fetch;

    const result = await fetchAircraftLocation([], center, range);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") {
      throw new Error("expected ok");
    }
    expect(result.data[0]?.weatherAlert).toEqual(expected);
  });

  it("maps missing weatherAlert to null", async () => {
    const dto = baseDto(undefined);
    delete (dto as { weatherAlert?: unknown }).weatherAlert;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([dto]),
    }) as unknown as typeof fetch;

    const result = await fetchAircraftLocation([], center, range);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") {
      throw new Error("expected ok");
    }
    expect(result.data[0]?.weatherAlert).toBeNull();
  });

  it("maps invalid weatherAlert payloads to null", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve([baseDto({ intensity: "LIGHT", trigger: "INSIDE" })]),
    }) as unknown as typeof fetch;

    const result = await fetchAircraftLocation([], center, range);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") {
      throw new Error("expected ok");
    }
    expect(result.data[0]?.weatherAlert).toBeNull();
  });
});
