import type { ScenarioAircraft } from "@/types/scenario";
import {
  assertAutoSpawn,
  assertWeather,
  scenarioFromUnknown,
  AUTO_SPAWN_INTERVAL_SECONDS_MAX,
  AUTO_SPAWN_INTERVAL_SECONDS_MIN,
  AUTO_SPAWN_MAX_AIRCRAFT_MAX,
  AUTO_SPAWN_MAX_AIRCRAFT_MIN,
  AUTO_SPAWN_TEMPLATES_MAX,
  AUTO_SPAWN_TEMPLATES_MIN,
  AUTO_SPAWN_TEMPLATE_WEIGHT_MAX,
  AUTO_SPAWN_TEMPLATE_WEIGHT_MIN,
  MAX_WEATHER_CELLS,
  MAX_WIND_PROFILE_LEVELS,
  WEATHER_ALTITUDE_FT_MAX,
  WEATHER_ALTITUDE_FT_MIN,
  WEATHER_CELL_INTENSITIES,
  WEATHER_DRIFT_HEADING_DEG_MAX,
  WEATHER_DRIFT_HEADING_DEG_MIN,
  WEATHER_DRIFT_SPEED_KT_MAX,
  WEATHER_DRIFT_SPEED_KT_MIN,
  WEATHER_RADIUS_NM_MAX,
  WEATHER_RADIUS_NM_MIN,
  WIND_DIRECTION_DEG_MAX,
  WIND_DIRECTION_DEG_MIN,
  WIND_SPEED_KT_MAX,
  WIND_SPEED_KT_MIN,
} from "./scenario";

const validAircraft: ScenarioAircraft = {
  flightPlan: {
    callsign: "JAL101",
    aircraftType: "B777",
    departureAirport: "RJTT",
    arrivalAirport: "RJAA",
    cruiseAltitude: 35000,
    cruiseSpeed: 450,
    route: [{ fix: "KOITO" }],
  },
  initialPosition: {
    latitude: 35.48,
    longitude: 139.61,
    altitude: 31000,
    heading: 90,
    groundSpeed: 450,
    verticalSpeed: 0,
  },
};

const validCell = {
  latitude: 35.0,
  longitude: 139.0,
  radiusNm: 10,
  intensity: "MODERATE" as const,
  baseAltitudeFt: 1000,
  topAltitudeFt: 20000,
};

const validWindLevel = {
  altitudeFt: 3000,
  directionDeg: 240,
  speedKt: 15,
};

const validAutoSpawn = {
  intervalSeconds: 60,
  maxAircraft: 10,
  templates: [validAircraft],
};

function withWeather(weather: unknown) {
  return { aircraft: [validAircraft], weather };
}

function withAutoSpawn(autoSpawn: unknown) {
  return { aircraft: [validAircraft], autoSpawn };
}

function templateWithCallsign(callsign: string): ScenarioAircraft {
  return {
    ...validAircraft,
    flightPlan: { ...validAircraft.flightPlan, callsign },
  };
}

describe("assertWeather / scenario weather block", () => {
  it.each([undefined, null] as const)(
    "accepts absent or null weather (%p)",
    (weather) => {
      const value = { aircraft: [validAircraft], weather };
      expect(scenarioFromUnknown(value)).toEqual(value);
    }
  );

  it("accepts empty cells and omitted windProfile", () => {
    const value = withWeather({ cells: [] });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("accepts empty windProfile array", () => {
    const value = withWeather({ cells: [validCell], windProfile: [] });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("accepts null windProfile", () => {
    const value = withWeather({ cells: [validCell], windProfile: null });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    ["array", []],
    ["string", "x"],
    ["number", 1],
  ] as const)("rejects non-object weather %s", (_label, weather) => {
    expect(() => scenarioFromUnknown(withWeather(weather))).toThrow(
      /Invalid weather: expected a non-null object/
    );
  });

  it("rejects missing cells", () => {
    expect(() => scenarioFromUnknown(withWeather({}))).toThrow(
      "Invalid weather.cells: missing"
    );
  });

  it("rejects null cells", () => {
    expect(() => scenarioFromUnknown(withWeather({ cells: null }))).toThrow(
      "Invalid weather.cells: expected an array (got null)"
    );
  });

  it("accepts exactly MAX_WEATHER_CELLS cells", () => {
    const cells = Array.from({ length: MAX_WEATHER_CELLS }, () => ({
      ...validCell,
    }));
    const value = withWeather({ cells });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("rejects MAX_WEATHER_CELLS + 1 cells", () => {
    const cells = Array.from({ length: MAX_WEATHER_CELLS + 1 }, () => ({
      ...validCell,
    }));
    expect(() => scenarioFromUnknown(withWeather({ cells }))).toThrow(
      `Invalid weather.cells: must contain at most ${MAX_WEATHER_CELLS} elements`
    );
  });

  it.each([
    ["latitude", -90],
    ["latitude", 90],
    ["longitude", -180],
    ["longitude", 180],
  ] as const)("accepts boundary cell %s=%s", (field, bound) => {
    const cell = { ...validCell, [field]: bound };
    const value = withWeather({ cells: [cell] });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    ["latitude", -90.0001],
    ["latitude", 90.0001],
    ["longitude", -180.0001],
    ["longitude", 180.0001],
  ] as const)("rejects just-outside cell %s=%s", (field, bound) => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({ cells: [{ ...validCell, [field]: bound }] })
      )
    ).toThrow(
      new RegExp(`Invalid weather.cells\\[0\\]\\.${field}: must be in`)
    );
  });

  it.each([[WEATHER_RADIUS_NM_MIN], [WEATHER_RADIUS_NM_MAX]] as const)(
    "accepts boundary radiusNm %s",
    (radiusNm) => {
      const value = withWeather({ cells: [{ ...validCell, radiusNm }] });
      expect(scenarioFromUnknown(value)).toEqual(value);
    }
  );

  it.each([[0.49], [200.01]] as const)(
    "rejects just-outside radiusNm %s",
    (radiusNm) => {
      expect(() =>
        scenarioFromUnknown(
          withWeather({ cells: [{ ...validCell, radiusNm }] })
        )
      ).toThrow(
        `Invalid weather.cells[0].radiusNm: must be in [${WEATHER_RADIUS_NM_MIN}, ${WEATHER_RADIUS_NM_MAX}]`
      );
    }
  );

  it.each([...WEATHER_CELL_INTENSITIES])(
    "accepts intensity %s",
    (intensity) => {
      const value = withWeather({ cells: [{ ...validCell, intensity }] });
      expect(scenarioFromUnknown(value)).toEqual(value);
    }
  );

  it.each(["light", "UNKNOWN", ""] as const)(
    "rejects invalid intensity %p",
    (intensity) => {
      expect(() =>
        scenarioFromUnknown(
          withWeather({ cells: [{ ...validCell, intensity }] })
        )
      ).toThrow(/Invalid weather.cells\[0\]\.intensity: must be one of/);
    }
  );

  it("rejects missing intensity", () => {
    const cell = { ...validCell } as Record<string, unknown>;
    delete cell.intensity;
    expect(() => scenarioFromUnknown(withWeather({ cells: [cell] }))).toThrow(
      "Invalid weather.cells[0].intensity: missing"
    );
  });

  it.each([
    ["baseAltitudeFt", WEATHER_ALTITUDE_FT_MIN],
    ["baseAltitudeFt", WEATHER_ALTITUDE_FT_MAX],
    ["topAltitudeFt", WEATHER_ALTITUDE_FT_MIN],
    ["topAltitudeFt", WEATHER_ALTITUDE_FT_MAX],
  ] as const)("accepts boundary %s=%s", (field, bound) => {
    const cell = {
      ...validCell,
      baseAltitudeFt: WEATHER_ALTITUDE_FT_MIN,
      topAltitudeFt: WEATHER_ALTITUDE_FT_MAX,
      [field]: bound,
    };
    const value = withWeather({ cells: [cell] });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    ["baseAltitudeFt", -1],
    ["baseAltitudeFt", 60001],
    ["topAltitudeFt", -1],
    ["topAltitudeFt", 60001],
  ] as const)("rejects just-outside %s=%s", (field, bound) => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [
            {
              ...validCell,
              baseAltitudeFt: 0,
              topAltitudeFt: 60000,
              [field]: bound,
            },
          ],
        })
      )
    ).toThrow(
      `Invalid weather.cells[0].${field}: must be in [${WEATHER_ALTITUDE_FT_MIN}, ${WEATHER_ALTITUDE_FT_MAX}]`
    );
  });

  it("accepts null optional altitudes", () => {
    const value = withWeather({
      cells: [{ ...validCell, baseAltitudeFt: null, topAltitudeFt: null }],
    });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("accepts omitted optional altitudes", () => {
    const cell = {
      latitude: 35.0,
      longitude: 139.0,
      radiusNm: 10,
      intensity: "LIGHT" as const,
    };
    const value = withWeather({ cells: [cell] });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("accepts baseAltitudeFt equal to topAltitudeFt", () => {
    const value = withWeather({
      cells: [{ ...validCell, baseAltitudeFt: 5000, topAltitudeFt: 5000 }],
    });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("rejects baseAltitudeFt greater than topAltitudeFt", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [{ ...validCell, baseAltitudeFt: 5001, topAltitudeFt: 5000 }],
        })
      )
    ).toThrow(
      "Invalid weather.cells[0]: baseAltitudeFt must be less than or equal to topAltitudeFt"
    );
  });

  it.each([
    ["driftSpeedKt", WEATHER_DRIFT_SPEED_KT_MIN],
    ["driftSpeedKt", WEATHER_DRIFT_SPEED_KT_MAX],
    ["driftHeadingDeg", WEATHER_DRIFT_HEADING_DEG_MIN],
    ["driftHeadingDeg", WEATHER_DRIFT_HEADING_DEG_MAX],
  ] as const)("accepts boundary %s=%s", (field, bound) => {
    const cell = {
      ...validCell,
      driftSpeedKt: WEATHER_DRIFT_SPEED_KT_MIN,
      driftHeadingDeg: WEATHER_DRIFT_HEADING_DEG_MIN,
      [field]: bound,
    };
    const value = withWeather({ cells: [cell] });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    ["driftSpeedKt", -0.1],
    ["driftSpeedKt", 150.01],
    ["driftHeadingDeg", -0.1],
    ["driftHeadingDeg", 360.01],
  ] as const)("rejects just-outside %s=%s", (field, bound) => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [
            {
              ...validCell,
              driftSpeedKt: 10,
              driftHeadingDeg: 90,
              [field]: bound,
            },
          ],
        })
      )
    ).toThrow(
      field === "driftSpeedKt"
        ? `Invalid weather.cells[0].driftSpeedKt: must be in [${WEATHER_DRIFT_SPEED_KT_MIN}, ${WEATHER_DRIFT_SPEED_KT_MAX}]`
        : `Invalid weather.cells[0].driftHeadingDeg: must be in [${WEATHER_DRIFT_HEADING_DEG_MIN}, ${WEATHER_DRIFT_HEADING_DEG_MAX}]`
    );
  });

  it("accepts null optional drift fields", () => {
    const value = withWeather({
      cells: [{ ...validCell, driftSpeedKt: null, driftHeadingDeg: null }],
    });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("accepts omitted optional drift fields", () => {
    const value = withWeather({ cells: [validCell] });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("accepts driftSpeedKt 0 with a heading", () => {
    const value = withWeather({
      cells: [{ ...validCell, driftSpeedKt: 0, driftHeadingDeg: 45 }],
    });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("accepts driftSpeedKt 0 without a heading", () => {
    const value = withWeather({
      cells: [{ ...validCell, driftSpeedKt: 0 }],
    });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("rejects driftSpeedKt greater than 0 without driftHeadingDeg", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [{ ...validCell, driftSpeedKt: 12 }],
        })
      )
    ).toThrow(
      "Invalid weather.cells[0]: driftHeadingDeg is required when driftSpeedKt is greater than 0"
    );
  });

  it("rejects driftHeadingDeg without driftSpeedKt", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [{ ...validCell, driftHeadingDeg: 180 }],
        })
      )
    ).toThrow(
      "Invalid weather.cells[0]: driftSpeedKt is required when driftHeadingDeg is set"
    );
  });

  it("rejects non-finite drift fields", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [
            {
              ...validCell,
              driftSpeedKt: Number.NaN,
              driftHeadingDeg: 90,
            },
          ],
        })
      )
    ).toThrow("Invalid weather.cells[0].driftSpeedKt: must be a finite number");
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [
            {
              ...validCell,
              driftSpeedKt: 10,
              driftHeadingDeg: Number.POSITIVE_INFINITY,
            },
          ],
        })
      )
    ).toThrow(
      "Invalid weather.cells[0].driftHeadingDeg: must be a finite number"
    );
  });

  it("rejects non-number drift fields", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [
            {
              ...validCell,
              driftSpeedKt: "25",
              driftHeadingDeg: 90,
            },
          ],
        })
      )
    ).toThrow(
      "Invalid weather.cells[0].driftSpeedKt: expected a number (got string)"
    );
  });

  it("accepts exactly MAX_WIND_PROFILE_LEVELS ascending levels", () => {
    const windProfile = Array.from(
      { length: MAX_WIND_PROFILE_LEVELS },
      (_, i) => ({
        altitudeFt: i * 1000,
        directionDeg: 180,
        speedKt: 10,
      })
    );
    const value = withWeather({ cells: [validCell], windProfile });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("rejects MAX_WIND_PROFILE_LEVELS + 1 levels", () => {
    const windProfile = Array.from(
      { length: MAX_WIND_PROFILE_LEVELS + 1 },
      (_, i) => ({
        altitudeFt: i * 1000,
        directionDeg: 180,
        speedKt: 10,
      })
    );
    expect(() =>
      scenarioFromUnknown(withWeather({ cells: [validCell], windProfile }))
    ).toThrow(
      `Invalid weather.windProfile: must contain at most ${MAX_WIND_PROFILE_LEVELS} elements`
    );
  });

  it.each([
    ["altitudeFt", WEATHER_ALTITUDE_FT_MIN],
    ["altitudeFt", WEATHER_ALTITUDE_FT_MAX],
    ["directionDeg", WIND_DIRECTION_DEG_MIN],
    ["directionDeg", WIND_DIRECTION_DEG_MAX],
    ["speedKt", WIND_SPEED_KT_MIN],
    ["speedKt", WIND_SPEED_KT_MAX],
  ] as const)("accepts boundary wind %s=%s", (field, bound) => {
    const level = { ...validWindLevel, [field]: bound };
    const value = withWeather({ cells: [validCell], windProfile: [level] });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    ["altitudeFt", -1],
    ["altitudeFt", 60001],
    ["directionDeg", 0],
    ["directionDeg", 361],
    ["speedKt", -1],
    ["speedKt", 100],
  ] as const)("rejects just-outside wind %s=%s", (field, bound) => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [validCell],
          windProfile: [{ ...validWindLevel, [field]: bound }],
        })
      )
    ).toThrow(
      new RegExp(`Invalid weather.windProfile\\[0\\]\\.${field}: must be in`)
    );
  });

  it("accepts strictly ascending windProfile altitudes", () => {
    const value = withWeather({
      cells: [validCell],
      windProfile: [
        { altitudeFt: 1000, directionDeg: 180, speedKt: 5 },
        { altitudeFt: 1001, directionDeg: 190, speedKt: 6 },
      ],
    });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("rejects equal consecutive windProfile altitudes", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [validCell],
          windProfile: [
            { altitudeFt: 1000, directionDeg: 180, speedKt: 5 },
            { altitudeFt: 1000, directionDeg: 190, speedKt: 6 },
          ],
        })
      )
    ).toThrow(
      "Invalid weather.windProfile: altitudes must be strictly ascending"
    );
  });

  it("rejects descending windProfile altitudes", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [validCell],
          windProfile: [
            { altitudeFt: 2000, directionDeg: 180, speedKt: 5 },
            { altitudeFt: 1999, directionDeg: 190, speedKt: 6 },
          ],
        })
      )
    ).toThrow(
      "Invalid weather.windProfile: altitudes must be strictly ascending"
    );
  });

  it("throws on first weather error without collecting later ones", () => {
    expect(() =>
      assertWeather({
        cells: [
          { ...validCell, radiusNm: 0.49 },
          { ...validCell, intensity: "NOPE" },
        ],
      })
    ).toThrow(/radiusNm/);
  });

  it.each([
    ["null", null],
    ["array", []],
    ["string", "cell"],
  ] as const)("rejects %s weather cell entry", (_label, cell) => {
    expect(() => scenarioFromUnknown(withWeather({ cells: [cell] }))).toThrow(
      "Invalid weather.cells[0]: expected a non-null object"
    );
  });

  it("rejects non-string intensity with exact type message", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({ cells: [{ ...validCell, intensity: 1 }] })
      )
    ).toThrow(
      "Invalid weather.cells[0].intensity: expected a string (got number)"
    );
  });

  it("rejects unknown intensity with the full enum list", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({ cells: [{ ...validCell, intensity: "NOPE" }] })
      )
    ).toThrow(
      `Invalid weather.cells[0].intensity: must be one of ${WEATHER_CELL_INTENSITIES.join(", ")}`
    );
  });

  it.each([
    ["baseAltitudeFt", "x"],
    ["topAltitudeFt", true],
  ] as const)("rejects non-number optional altitude %s", (field, bad) => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({ cells: [{ ...validCell, [field]: bad }] })
      )
    ).toThrow(
      `Invalid weather.cells[0].${field}: expected a number (got ${typeof bad})`
    );
  });

  it.each([
    ["baseAltitudeFt", Number.NaN],
    ["topAltitudeFt", Number.POSITIVE_INFINITY],
  ] as const)("rejects non-finite optional altitude %s", (field, bad) => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({ cells: [{ ...validCell, [field]: bad }] })
      )
    ).toThrow(`Invalid weather.cells[0].${field}: must be a finite number`);
  });

  it("rejects non-integer optional altitude with field path", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({ cells: [{ ...validCell, baseAltitudeFt: 1.5 }] })
      )
    ).toThrow("Invalid weather.cells[0].baseAltitudeFt: must be an integer");
  });

  it("accepts only baseAltitudeFt without topAltitudeFt", () => {
    const cell = {
      latitude: 35.0,
      longitude: 139.0,
      radiusNm: 10,
      intensity: "LIGHT" as const,
      baseAltitudeFt: 5000,
    };
    const value = withWeather({ cells: [cell] });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("accepts only topAltitudeFt without baseAltitudeFt", () => {
    const cell = {
      latitude: 35.0,
      longitude: 139.0,
      radiusNm: 10,
      intensity: "LIGHT" as const,
      topAltitudeFt: 5000,
    };
    const value = withWeather({ cells: [cell] });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    ["null", null],
    ["array", []],
    ["string", "level"],
  ] as const)("rejects %s windProfile entry", (_label, level) => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({ cells: [validCell], windProfile: [level] })
      )
    ).toThrow("Invalid weather.windProfile[0]: expected a non-null object");
  });

  it("rejects non-array windProfile with exact type message", () => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({ cells: [validCell], windProfile: "nope" })
      )
    ).toThrow("Invalid weather.windProfile: expected an array (got string)");
  });

  it("rejects non-array cells with exact type message", () => {
    expect(() => scenarioFromUnknown(withWeather({ cells: 3 }))).toThrow(
      "Invalid weather.cells: expected an array (got number)"
    );
  });

  it("rejects array weather root with exact array token", () => {
    expect(() => scenarioFromUnknown(withWeather([]))).toThrow(
      "Invalid weather: expected a non-null object (got array)"
    );
  });

  it.each([
    ["altitudeFt", 1.5],
    ["directionDeg", 1.5],
    ["speedKt", 1.5],
  ] as const)("rejects non-integer wind %s with field path", (field, bad) => {
    expect(() =>
      scenarioFromUnknown(
        withWeather({
          cells: [validCell],
          windProfile: [{ ...validWindLevel, [field]: bad }],
        })
      )
    ).toThrow(`Invalid weather.windProfile[0].${field}: must be an integer`);
  });
});

describe("assertAutoSpawn / scenario autoSpawn block", () => {
  it.each([undefined, null] as const)(
    "accepts absent or null autoSpawn (%p)",
    (autoSpawn) => {
      const value = { aircraft: [validAircraft], autoSpawn };
      expect(scenarioFromUnknown(value)).toEqual(value);
    }
  );

  it("accepts a minimal valid autoSpawn block", () => {
    const value = withAutoSpawn(validAutoSpawn);
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    ["array", []],
    ["string", "x"],
    ["number", 1],
  ] as const)("rejects non-object autoSpawn %s", (_label, autoSpawn) => {
    expect(() => scenarioFromUnknown(withAutoSpawn(autoSpawn))).toThrow(
      /Invalid autoSpawn: expected a non-null object/
    );
  });

  it.each([
    [AUTO_SPAWN_INTERVAL_SECONDS_MIN],
    [AUTO_SPAWN_INTERVAL_SECONDS_MAX],
  ] as const)("accepts boundary intervalSeconds %s", (intervalSeconds) => {
    const value = withAutoSpawn({ ...validAutoSpawn, intervalSeconds });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    [AUTO_SPAWN_INTERVAL_SECONDS_MIN - 1],
    [AUTO_SPAWN_INTERVAL_SECONDS_MAX + 1],
  ] as const)("rejects just-outside intervalSeconds %s", (intervalSeconds) => {
    expect(() =>
      scenarioFromUnknown(withAutoSpawn({ ...validAutoSpawn, intervalSeconds }))
    ).toThrow(
      `Invalid autoSpawn.intervalSeconds: must be in [${AUTO_SPAWN_INTERVAL_SECONDS_MIN}, ${AUTO_SPAWN_INTERVAL_SECONDS_MAX}]`
    );
  });

  it.each([
    [AUTO_SPAWN_MAX_AIRCRAFT_MIN],
    [AUTO_SPAWN_MAX_AIRCRAFT_MAX],
  ] as const)("accepts boundary maxAircraft %s", (maxAircraft) => {
    const value = withAutoSpawn({ ...validAutoSpawn, maxAircraft });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    [AUTO_SPAWN_MAX_AIRCRAFT_MIN - 1],
    [AUTO_SPAWN_MAX_AIRCRAFT_MAX + 1],
  ] as const)("rejects just-outside maxAircraft %s", (maxAircraft) => {
    expect(() =>
      scenarioFromUnknown(withAutoSpawn({ ...validAutoSpawn, maxAircraft }))
    ).toThrow(
      `Invalid autoSpawn.maxAircraft: must be in [${AUTO_SPAWN_MAX_AIRCRAFT_MIN}, ${AUTO_SPAWN_MAX_AIRCRAFT_MAX}]`
    );
  });

  it("accepts exactly AUTO_SPAWN_TEMPLATES_MAX templates", () => {
    const templates = Array.from({ length: AUTO_SPAWN_TEMPLATES_MAX }, (_, i) =>
      templateWithCallsign(`TPL${i}`)
    );
    const value = withAutoSpawn({ ...validAutoSpawn, templates });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("rejects AUTO_SPAWN_TEMPLATES_MAX + 1 templates", () => {
    const templates = Array.from(
      { length: AUTO_SPAWN_TEMPLATES_MAX + 1 },
      (_, i) => templateWithCallsign(`TPL${i}`)
    );
    expect(() =>
      scenarioFromUnknown(withAutoSpawn({ ...validAutoSpawn, templates }))
    ).toThrow(
      `Invalid autoSpawn.templates: must contain ${AUTO_SPAWN_TEMPLATES_MIN}..${AUTO_SPAWN_TEMPLATES_MAX} elements`
    );
  });

  it("rejects empty templates", () => {
    expect(() =>
      scenarioFromUnknown(withAutoSpawn({ ...validAutoSpawn, templates: [] }))
    ).toThrow(
      `Invalid autoSpawn.templates: must contain ${AUTO_SPAWN_TEMPLATES_MIN}..${AUTO_SPAWN_TEMPLATES_MAX} elements`
    );
  });

  it("rejects template without initialPosition", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          ...validAutoSpawn,
          templates: [{ flightPlan: validAircraft.flightPlan }],
        })
      )
    ).toThrow(
      "Invalid autoSpawn.templates: each must have flightPlan and initialPosition"
    );
  });

  it("rejects template with null initialPosition", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          ...validAutoSpawn,
          templates: [
            {
              flightPlan: validAircraft.flightPlan,
              initialPosition: null,
            },
          ],
        })
      )
    ).toThrow(
      "Invalid autoSpawn.templates: each must have flightPlan and initialPosition"
    );
  });

  it("validates template flightPlan with autoSpawn.templates field path", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          ...validAutoSpawn,
          templates: [
            {
              flightPlan: { ...validAircraft.flightPlan, callsign: "" },
              initialPosition: validAircraft.initialPosition,
            },
          ],
        })
      )
    ).toThrow(
      "Invalid autoSpawn.templates[0] flightPlan.callsign: must be a non-blank string"
    );
  });

  it("accepts null seed and omitted templateWeights", () => {
    const value = withAutoSpawn({ ...validAutoSpawn, seed: null });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("accepts int32 seed", () => {
    const value = withAutoSpawn({ ...validAutoSpawn, seed: 7 });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it("rejects non-integer seed", () => {
    expect(() =>
      scenarioFromUnknown(withAutoSpawn({ ...validAutoSpawn, seed: 1.5 }))
    ).toThrow("Invalid autoSpawn.seed: must be an integer");
  });

  it("accepts null templateWeights", () => {
    const value = withAutoSpawn({
      ...validAutoSpawn,
      templateWeights: null,
    });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    [AUTO_SPAWN_TEMPLATE_WEIGHT_MIN],
    [AUTO_SPAWN_TEMPLATE_WEIGHT_MAX],
  ] as const)("accepts boundary templateWeights element %s", (weight) => {
    const value = withAutoSpawn({
      ...validAutoSpawn,
      templateWeights: [weight],
    });
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    [AUTO_SPAWN_TEMPLATE_WEIGHT_MIN - 1],
    [AUTO_SPAWN_TEMPLATE_WEIGHT_MAX + 1],
  ] as const)("rejects just-outside templateWeights element %s", (weight) => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({ ...validAutoSpawn, templateWeights: [weight] })
      )
    ).toThrow(
      `Invalid autoSpawn.templateWeights[0]: must be in [${AUTO_SPAWN_TEMPLATE_WEIGHT_MIN}, ${AUTO_SPAWN_TEMPLATE_WEIGHT_MAX}]`
    );
  });

  it("rejects templateWeights length mismatch", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          ...validAutoSpawn,
          templates: [templateWithCallsign("A"), templateWithCallsign("B")],
          templateWeights: [1],
        })
      )
    ).toThrow(
      "Invalid autoSpawn.templateWeights: length must match templates length"
    );
  });

  it("rejects null templateWeights element", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          ...validAutoSpawn,
          templateWeights: [null],
        })
      )
    ).toThrow("Invalid autoSpawn.templateWeights[0]: missing");
  });

  it("throws on first autoSpawn error without collecting later ones", () => {
    expect(() =>
      assertAutoSpawn({
        intervalSeconds: 4,
        maxAircraft: 101,
        templates: [],
      })
    ).toThrow(/intervalSeconds/);
  });

  it("rejects missing templates", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          intervalSeconds: 60,
          maxAircraft: 10,
        })
      )
    ).toThrow("Invalid autoSpawn.templates: missing");
  });

  it("rejects null templates with exact null token", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          intervalSeconds: 60,
          maxAircraft: 10,
          templates: null,
        })
      )
    ).toThrow("Invalid autoSpawn.templates: expected an array (got null)");
  });

  it("rejects non-array templates with exact type message", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          intervalSeconds: 60,
          maxAircraft: 10,
          templates: "nope",
        })
      )
    ).toThrow("Invalid autoSpawn.templates: expected an array (got string)");
  });

  it.each([
    ["null", null],
    ["number", 1],
    ["string", "tmpl"],
  ] as const)("rejects %s template entry", (_label, template) => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({ ...validAutoSpawn, templates: [template] })
      )
    ).toThrow(
      "Invalid autoSpawn.templates: each must have flightPlan and initialPosition"
    );
  });

  it("rejects function template entries even with plan-like properties", () => {
    const weird = Object.assign(() => undefined, {
      flightPlan: validAircraft.flightPlan,
      initialPosition: validAircraft.initialPosition,
    });
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({ ...validAutoSpawn, templates: [weird] })
      )
    ).toThrow(
      "Invalid autoSpawn.templates: each must have flightPlan and initialPosition"
    );
  });

  it("rejects missing flightPlan on template", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          ...validAutoSpawn,
          templates: [{ initialPosition: validAircraft.initialPosition }],
        })
      )
    ).toThrow(
      "Invalid autoSpawn.templates: each must have flightPlan and initialPosition"
    );
  });

  it("rejects array autoSpawn root with exact array token", () => {
    expect(() => scenarioFromUnknown(withAutoSpawn([]))).toThrow(
      "Invalid autoSpawn: expected a non-null object (got array)"
    );
  });

  it("rejects non-number seed with exact type message", () => {
    expect(() =>
      scenarioFromUnknown(withAutoSpawn({ ...validAutoSpawn, seed: "7" }))
    ).toThrow("Invalid autoSpawn.seed: expected a number (got string)");
  });

  it("rejects non-finite seed", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({ ...validAutoSpawn, seed: Number.NaN })
      )
    ).toThrow("Invalid autoSpawn.seed: must be a finite number");
  });

  it("rejects non-array templateWeights with exact type message", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({ ...validAutoSpawn, templateWeights: "nope" })
      )
    ).toThrow(
      "Invalid autoSpawn.templateWeights: expected an array (got string)"
    );
  });

  it("rejects undefined templateWeights element", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          ...validAutoSpawn,
          templateWeights: [undefined],
        })
      )
    ).toThrow("Invalid autoSpawn.templateWeights[0]: missing");
  });

  it("rejects non-number templateWeights element with exact type message", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          ...validAutoSpawn,
          templateWeights: ["1"],
        })
      )
    ).toThrow(
      "Invalid autoSpawn.templateWeights[0]: expected a number (got string)"
    );
  });

  it("rejects non-finite templateWeights element", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({
          ...validAutoSpawn,
          templateWeights: [Number.POSITIVE_INFINITY],
        })
      )
    ).toThrow("Invalid autoSpawn.templateWeights[0]: must be a finite number");
  });

  it("rejects non-integer intervalSeconds with field path", () => {
    expect(() =>
      scenarioFromUnknown(
        withAutoSpawn({ ...validAutoSpawn, intervalSeconds: 5.5 })
      )
    ).toThrow("Invalid autoSpawn.intervalSeconds: must be an integer");
  });
});
