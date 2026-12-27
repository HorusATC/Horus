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
});
