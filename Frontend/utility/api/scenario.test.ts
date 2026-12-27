import type { ScenarioJson, ScenarioAircraft } from "@/types/scenario";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  parseScenarioJson,
  scenarioFromUnknown,
  assertInitialPosition,
  assertFlightPlan,
  assertDepart,
  assertProcedureRefs,
  assertAtisSeeds,
  toScenarioJsonString,
  getExportFilename,
  hanedaTemplate,
  loadScenarioAndStart,
  parseLoadSuccessBody,
  loadCountsFromSuccessBody,
  MAX_SPAWN_TIME_SECONDS,
  INT32_MIN,
  INT32_MAX,
} from "./scenario";

const BUNDLED_SCENARIO_PATHS = [
  "data/haneda-template.json",
  "data/quickstart-arrival-open-vector.json",
  "data/quickstart-arrival-sample.json",
  "data/quickstart-departure-sample.json",
  "public/samples/quickstart-arrival-open-vector.json",
  "public/samples/tokyo-approach-scenario.json",
  "public/samples/tokyo-staggered-arrival.json",
  "public/samples/tokyo-weather-scenario.json",
] as const;

const validAircraft: ScenarioAircraft = {
  flightPlan: {
    callsign: "JAL101",
    aircraftType: "B777",
    departureAirport: "RJTT",
    arrivalAirport: "RJAA",
    cruiseAltitude: 35000,
    cruiseSpeed: 450,
    route: [{ fix: "KOITO", action: "CONTINUE" }, { fix: "BOKJO" }],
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

describe("scenarioFromUnknown", () => {
  it("accepts a valid scenario object", () => {
    const value = { aircraft: [validAircraft] };
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([null, "not-an-object", 1, true, undefined])(
    "rejects non-object scenario root %p",
    (value) => {
      expect(() => scenarioFromUnknown(value)).toThrow(
        "Invalid scenario: missing aircraft array"
      );
    }
  );

  it("rejects when aircraft array is missing", () => {
    expect(() => scenarioFromUnknown({})).toThrow(
      "Invalid scenario: missing aircraft array"
    );
  });

  it("rejects when flightPlan is missing", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [{ initialPosition: validAircraft.initialPosition }],
      })
    ).toThrow(
      "Invalid aircraft: each must have flightPlan and initialPosition"
    );
  });

  it("rejects null aircraft entries", () => {
    expect(() => scenarioFromUnknown({ aircraft: [null] })).toThrow(
      "Invalid aircraft: each must have flightPlan and initialPosition"
    );
  });

  it("rejects function aircraft entries even with plan-like properties", () => {
    const weird = Object.assign(() => undefined, {
      flightPlan: validAircraft.flightPlan,
      initialPosition: validAircraft.initialPosition,
    });
    expect(() => scenarioFromUnknown({ aircraft: [weird] })).toThrow(
      "Invalid aircraft: each must have flightPlan and initialPosition"
    );
  });

  it("rejects null flightPlan via assertFlightPlan", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [
          {
            flightPlan: null,
            initialPosition: validAircraft.initialPosition,
          },
        ],
      })
    ).toThrow("Invalid aircraft[0] flightPlan: expected a non-null object");
  });

  it("rejects null initialPosition", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [
          {
            flightPlan: validAircraft.flightPlan,
            initialPosition: null,
          },
        ],
      })
    ).toThrow(
      "Invalid aircraft: each must have flightPlan and initialPosition"
    );
  });

  it("rejects when flightPlan.callsign is not a string", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [
          {
            flightPlan: { ...validAircraft.flightPlan, callsign: 123 },
            initialPosition: validAircraft.initialPosition,
          },
        ],
      })
    ).toThrow(
      "Invalid aircraft[0] flightPlan.callsign: expected a string (got number)"
    );
  });

  it("shares reject messages with parseScenarioJson", () => {
    expect(() => parseScenarioJson("{}")).toThrow(
      "Invalid scenario: missing aircraft array"
    );
    expect(() =>
      parseScenarioJson(
        JSON.stringify({
          aircraft: [{ initialPosition: validAircraft.initialPosition }],
        })
      )
    ).toThrow(
      "Invalid aircraft: each must have flightPlan and initialPosition"
    );
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["0", 0],
    ["1", 1],
    ["86400", MAX_SPAWN_TIME_SECONDS],
  ] as const)("accepts spawnTime %s", (_label, spawnTime) => {
    const value = {
      aircraft: [{ ...validAircraft, spawnTime }],
    };
    expect(scenarioFromUnknown(value)).toEqual(value);
  });

  it.each([
    ["-1", -1],
    ["86401", MAX_SPAWN_TIME_SECONDS + 1],
    ["1.5", 1.5],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["-Infinity", Number.NEGATIVE_INFINITY],
  ] as const)(
    "rejects non-integer or out-of-range spawnTime %s",
    (_label, spawnTime) => {
      expect(() =>
        scenarioFromUnknown({
          aircraft: [{ ...validAircraft, spawnTime }],
        })
      ).toThrow(/Invalid spawnTime: must be an integer/);
    }
  );

  it("rejects string spawnTime as a non-number", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [{ ...validAircraft, spawnTime: "5" as unknown as number }],
      })
    ).toThrow(/Invalid spawnTime: expected a number/);
  });
});

describe("assertInitialPosition via scenarioFromUnknown / parseScenarioJson", () => {
  const withPosition = (initialPosition: unknown) => ({
    aircraft: [
      {
        flightPlan: validAircraft.flightPlan,
        initialPosition,
      },
    ],
  });

  const fieldPrefix = "Invalid aircraft[0] (JAL101) initialPosition";

  it("rejects empty object initialPosition on first missing field", () => {
    expect(() => scenarioFromUnknown(withPosition({}))).toThrow(
      `${fieldPrefix}.latitude: missing`
    );
  });

  it("rejects null initialPosition with the structural message", () => {
    expect(() => scenarioFromUnknown(withPosition(null))).toThrow(
      "Invalid aircraft: each must have flightPlan and initialPosition"
    );
  });

  it.each([
    ["array", []],
    ["string", "x"],
    ["number", 1],
    ["boolean", true],
  ] as const)("rejects %s initialPosition", (_label, value) => {
    expect(() => scenarioFromUnknown(withPosition(value))).toThrow(
      `${fieldPrefix}: expected a non-null object`
    );
  });

  it.each([
    "latitude",
    "longitude",
    "altitude",
    "heading",
    "groundSpeed",
    "verticalSpeed",
  ] as const)("rejects when %s is missing", (field) => {
    const pos = { ...validAircraft.initialPosition } as Record<string, unknown>;
    delete pos[field];
    expect(() => scenarioFromUnknown(withPosition(pos))).toThrow(
      `${fieldPrefix}.${field}: missing`
    );
  });

  it.each([
    "latitude",
    "longitude",
    "altitude",
    "heading",
    "groundSpeed",
    "verticalSpeed",
  ] as const)("rejects when %s is explicitly undefined", (field) => {
    expect(() =>
      scenarioFromUnknown(
        withPosition({ ...validAircraft.initialPosition, [field]: undefined })
      )
    ).toThrow(`${fieldPrefix}.${field}: missing`);
  });

  it("rejects null via assertInitialPosition directly", () => {
    expect(() => assertInitialPosition(null, 0, "JAL101")).toThrow(
      `${fieldPrefix}: expected a non-null object`
    );
  });

  it("formats the label without callsign when omitted", () => {
    expect(() => assertInitialPosition({}, 2)).toThrow(
      "Invalid aircraft[2] initialPosition.latitude: missing"
    );
  });

  it.each([
    "latitude",
    "longitude",
    "altitude",
    "heading",
    "groundSpeed",
    "verticalSpeed",
  ] as const)("rejects non-number %s (string / null / boolean)", (field) => {
    for (const bad of ["35", null, true] as const) {
      expect(() =>
        scenarioFromUnknown(
          withPosition({ ...validAircraft.initialPosition, [field]: bad })
        )
      ).toThrow(
        `${fieldPrefix}.${field}: expected a number (got ${typeof bad})`
      );
    }
  });

  it.each([
    "latitude",
    "longitude",
    "altitude",
    "heading",
    "groundSpeed",
    "verticalSpeed",
  ] as const)("rejects non-finite %s (NaN / Infinity)", (field) => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY] as const) {
      expect(() =>
        scenarioFromUnknown(
          withPosition({ ...validAircraft.initialPosition, [field]: bad })
        )
      ).toThrow(`${fieldPrefix}.${field}: must be a finite number`);
    }
  });

  it.each(["altitude", "heading", "groundSpeed", "verticalSpeed"] as const)(
    "rejects non-integer %s",
    (field) => {
      expect(() =>
        scenarioFromUnknown(
          withPosition({ ...validAircraft.initialPosition, [field]: 1.5 })
        )
      ).toThrow(`${fieldPrefix}.${field}: must be an integer`);
    }
  );

  it.each(["altitude", "heading", "groundSpeed", "verticalSpeed"] as const)(
    "rejects int32 overflow %s (e.g. 3000000000)",
    (field) => {
      expect(() =>
        scenarioFromUnknown(
          withPosition({
            ...validAircraft.initialPosition,
            [field]: 3000000000,
          })
        )
      ).toThrow(
        `${fieldPrefix}.${field}: must be within int32 [${INT32_MIN}, ${INT32_MAX}]`
      );
    }
  );

  it.each(["altitude", "heading", "groundSpeed", "verticalSpeed"] as const)(
    "rejects int32 underflow %s",
    (field) => {
      expect(() =>
        scenarioFromUnknown(
          withPosition({
            ...validAircraft.initialPosition,
            [field]: INT32_MIN - 1,
          })
        )
      ).toThrow(
        `${fieldPrefix}.${field}: must be within int32 [${INT32_MIN}, ${INT32_MAX}]`
      );
    }
  );

  it.each(["altitude", "heading", "groundSpeed", "verticalSpeed"] as const)(
    "accepts int32 boundary %s",
    (field) => {
      for (const value of [INT32_MIN, INT32_MAX] as const) {
        const scenario = withPosition({
          ...validAircraft.initialPosition,
          [field]: value,
        });
        expect(scenarioFromUnknown(scenario)).toEqual(scenario);
      }
    }
  );

  it.each([
    [-90.1, "latitude"],
    [90.1, "latitude"],
    [-180.1, "longitude"],
    [180.1, "longitude"],
  ] as const)("rejects out-of-range %s=%s", (value, field) => {
    const min = field === "latitude" ? -90 : -180;
    const max = field === "latitude" ? 90 : 180;
    expect(() =>
      scenarioFromUnknown(
        withPosition({ ...validAircraft.initialPosition, [field]: value })
      )
    ).toThrow(`${fieldPrefix}.${field}: must be in [${min}, ${max}]`);
  });

  it.each([
    ["latitude", -90],
    ["latitude", 90],
    ["longitude", -180],
    ["longitude", 180],
  ] as const)("accepts boundary %s=%s", (field, value) => {
    const scenario = withPosition({
      ...validAircraft.initialPosition,
      [field]: value,
    });
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it("includes aircraft index and callsign in parseScenarioJson errors", () => {
    expect(() =>
      parseScenarioJson(
        JSON.stringify({
          aircraft: [
            validAircraft,
            {
              flightPlan: { ...validAircraft.flightPlan, callsign: "ANA102" },
              initialPosition: {},
            },
          ],
        })
      )
    ).toThrow("Invalid aircraft[1] (ANA102) initialPosition.latitude: missing");
  });

  it("rejects blank callsign before initialPosition checks", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [
          {
            flightPlan: { ...validAircraft.flightPlan, callsign: "" },
            initialPosition: {},
          },
        ],
      })
    ).toThrow(
      "Invalid aircraft[0] flightPlan.callsign: must be a non-blank string"
    );
  });
});

describe("assertFlightPlan via scenarioFromUnknown / parseScenarioJson", () => {
  const withPlan = (flightPlan: unknown) => ({
    aircraft: [
      {
        flightPlan,
        initialPosition: validAircraft.initialPosition,
      },
    ],
  });

  const fieldPrefix = "Invalid aircraft[0] (JAL101) flightPlan";

  it("rejects null via assertFlightPlan directly", () => {
    expect(() => assertFlightPlan(null, 0, "JAL101")).toThrow(
      "Invalid aircraft[0] (JAL101) flightPlan: expected a non-null object"
    );
  });

  it("formats the label without callsign when omitted", () => {
    expect(() => assertFlightPlan({}, 2)).toThrow(
      "Invalid aircraft[2] flightPlan.callsign: missing"
    );
  });

  it.each([
    ["array", []],
    ["string", "x"],
    ["number", 1],
    ["boolean", true],
  ] as const)("rejects %s flightPlan", (_label, value) => {
    expect(() => scenarioFromUnknown(withPlan(value))).toThrow(
      "Invalid aircraft[0] flightPlan: expected a non-null object"
    );
  });

  it("rejects empty object flightPlan on first missing field", () => {
    expect(() => scenarioFromUnknown(withPlan({}))).toThrow(
      "Invalid aircraft[0] flightPlan.callsign: missing"
    );
  });

  it.each([
    "callsign",
    "departureAirport",
    "arrivalAirport",
    "cruiseAltitude",
    "cruiseSpeed",
    "route",
  ] as const)("rejects when %s is missing", (field) => {
    const plan = { ...validAircraft.flightPlan } as Record<string, unknown>;
    delete plan[field];
    const expectedCallsign =
      field === "callsign" ? undefined : validAircraft.flightPlan.callsign;
    const prefix = expectedCallsign
      ? `Invalid aircraft[0] (${expectedCallsign}) flightPlan`
      : "Invalid aircraft[0] flightPlan";
    expect(() => scenarioFromUnknown(withPlan(plan))).toThrow(
      `${prefix}.${field}: missing`
    );
  });

  it.each([
    "callsign",
    "departureAirport",
    "arrivalAirport",
    "cruiseAltitude",
    "cruiseSpeed",
    "route",
  ] as const)("rejects when %s is explicitly undefined", (field) => {
    const expectedCallsign =
      field === "callsign" ? undefined : validAircraft.flightPlan.callsign;
    const prefix = expectedCallsign
      ? `Invalid aircraft[0] (${expectedCallsign}) flightPlan`
      : "Invalid aircraft[0] flightPlan";
    expect(() =>
      scenarioFromUnknown(
        withPlan({ ...validAircraft.flightPlan, [field]: undefined })
      )
    ).toThrow(`${prefix}.${field}: missing`);
  });

  it.each(["", "   ", "\t"] as const)(
    "rejects blank callsign %j",
    (callsign) => {
      expect(() =>
        scenarioFromUnknown(withPlan({ ...validAircraft.flightPlan, callsign }))
      ).toThrow(
        "Invalid aircraft[0] flightPlan.callsign: must be a non-blank string"
      );
    }
  );

  it.each(["departureAirport", "arrivalAirport"] as const)(
    "accepts blank %s",
    (field) => {
      for (const blank of ["", "   "] as const) {
        const scenario = withPlan({
          ...validAircraft.flightPlan,
          [field]: blank,
        });
        expect(scenarioFromUnknown(scenario)).toEqual(scenario);
      }
    }
  );

  it.each(["departureAirport", "arrivalAirport"] as const)(
    "accepts lowercase and padded 4-letter %s",
    (field) => {
      for (const code of ["rjtt", " RJAA ", "AbCd"] as const) {
        const scenario = withPlan({
          ...validAircraft.flightPlan,
          [field]: code,
        });
        expect(scenarioFromUnknown(scenario)).toEqual(scenario);
      }
    }
  );

  it.each(["departureAirport", "arrivalAirport"] as const)(
    "rejects malformed ICAO %s",
    (field) => {
      for (const bad of ["RJ", "RJTTT", "RJ1T", "1234", "rj tı"] as const) {
        expect(() =>
          scenarioFromUnknown(
            withPlan({ ...validAircraft.flightPlan, [field]: bad })
          )
        ).toThrow(`${fieldPrefix}.${field}: must be a 4-letter ICAO code`);
      }
    }
  );

  it.each(["departureAirport", "arrivalAirport"] as const)(
    "rejects non-string %s",
    (field) => {
      expect(() =>
        scenarioFromUnknown(
          withPlan({ ...validAircraft.flightPlan, [field]: 123 })
        )
      ).toThrow(`${fieldPrefix}.${field}: expected a string (got number)`);
    }
  );

  it.each(["cruiseAltitude", "cruiseSpeed"] as const)(
    "rejects non-number %s",
    (field) => {
      for (const bad of ["35000", null, true] as const) {
        expect(() =>
          scenarioFromUnknown(
            withPlan({ ...validAircraft.flightPlan, [field]: bad })
          )
        ).toThrow(
          `${fieldPrefix}.${field}: expected a number (got ${typeof bad})`
        );
      }
    }
  );

  it.each(["cruiseAltitude", "cruiseSpeed"] as const)(
    "rejects non-finite %s",
    (field) => {
      for (const bad of [Number.NaN, Number.POSITIVE_INFINITY] as const) {
        expect(() =>
          scenarioFromUnknown(
            withPlan({ ...validAircraft.flightPlan, [field]: bad })
          )
        ).toThrow(`${fieldPrefix}.${field}: must be a finite number`);
      }
    }
  );

  it.each(["cruiseAltitude", "cruiseSpeed"] as const)(
    "rejects non-integer %s",
    (field) => {
      expect(() =>
        scenarioFromUnknown(
          withPlan({ ...validAircraft.flightPlan, [field]: 1.5 })
        )
      ).toThrow(`${fieldPrefix}.${field}: must be an integer`);
    }
  );

  it.each(["cruiseAltitude", "cruiseSpeed"] as const)(
    "rejects int32 overflow %s",
    (field) => {
      expect(() =>
        scenarioFromUnknown(
          withPlan({ ...validAircraft.flightPlan, [field]: 3000000000 })
        )
      ).toThrow(
        `${fieldPrefix}.${field}: must be within int32 [${INT32_MIN}, ${INT32_MAX}]`
      );
    }
  );

  it.each(["cruiseAltitude", "cruiseSpeed"] as const)(
    "rejects int32 underflow %s",
    (field) => {
      expect(() =>
        scenarioFromUnknown(
          withPlan({ ...validAircraft.flightPlan, [field]: INT32_MIN - 1 })
        )
      ).toThrow(
        `${fieldPrefix}.${field}: must be within int32 [${INT32_MIN}, ${INT32_MAX}]`
      );
    }
  );

  it.each(["cruiseAltitude", "cruiseSpeed"] as const)(
    "accepts int32 boundary %s",
    (field) => {
      for (const value of [INT32_MIN, INT32_MAX] as const) {
        const scenario = withPlan({
          ...validAircraft.flightPlan,
          [field]: value,
        });
        expect(scenarioFromUnknown(scenario)).toEqual(scenario);
      }
    }
  );

  it("rejects non-array route", () => {
    expect(() =>
      scenarioFromUnknown(
        withPlan({ ...validAircraft.flightPlan, route: "KOITO" })
      )
    ).toThrow(`${fieldPrefix}.route: expected an array (got string)`);
  });

  it("rejects null route", () => {
    expect(() =>
      scenarioFromUnknown(
        withPlan({ ...validAircraft.flightPlan, route: null })
      )
    ).toThrow(`${fieldPrefix}.route: expected an array (got null)`);
  });

  it("accepts empty route array", () => {
    const scenario = withPlan({ ...validAircraft.flightPlan, route: [] });
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it.each([
    ["null", null],
    ["array", []],
    ["string", "x"],
    ["number", 1],
  ] as const)("rejects %s waypoint", (_label, waypoint) => {
    expect(() =>
      scenarioFromUnknown(
        withPlan({ ...validAircraft.flightPlan, route: [waypoint] })
      )
    ).toThrow(`${fieldPrefix}.route[0]: expected a non-null object`);
  });

  it("rejects missing waypoint fix", () => {
    expect(() =>
      scenarioFromUnknown(
        withPlan({ ...validAircraft.flightPlan, route: [{}] })
      )
    ).toThrow(`${fieldPrefix}.route[0].fix: missing`);
  });

  it.each(["", "   "] as const)("rejects blank waypoint fix %j", (fix) => {
    expect(() =>
      scenarioFromUnknown(
        withPlan({ ...validAircraft.flightPlan, route: [{ fix }] })
      )
    ).toThrow(`${fieldPrefix}.route[0].fix: must be a non-blank string`);
  });

  it("rejects non-string waypoint fix", () => {
    expect(() =>
      scenarioFromUnknown(
        withPlan({ ...validAircraft.flightPlan, route: [{ fix: 1 }] })
      )
    ).toThrow(`${fieldPrefix}.route[0].fix: expected a string (got number)`);
  });

  it("accepts route waypoints that omit optional altitude and speed", () => {
    const scenario = withPlan({
      ...validAircraft.flightPlan,
      route: [{ fix: "KOITO" }],
    });
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it.each(["altitude", "speed"] as const)(
    "rejects non-integer optional waypoint %s",
    (field) => {
      expect(() =>
        scenarioFromUnknown(
          withPlan({
            ...validAircraft.flightPlan,
            route: [{ fix: "KOITO", [field]: 1.5 }],
          })
        )
      ).toThrow(`${fieldPrefix}.route[0].${field}: must be an integer`);
    }
  );

  it.each(["altitude", "speed"] as const)(
    "rejects int32 overflow optional waypoint %s",
    (field) => {
      expect(() =>
        scenarioFromUnknown(
          withPlan({
            ...validAircraft.flightPlan,
            route: [{ fix: "KOITO", [field]: 3000000000 }],
          })
        )
      ).toThrow(
        `${fieldPrefix}.route[0].${field}: must be within int32 [${INT32_MIN}, ${INT32_MAX}]`
      );
    }
  );

  it.each(["altitude", "speed"] as const)(
    "accepts int32 boundary optional waypoint %s",
    (field) => {
      for (const value of [INT32_MIN, INT32_MAX] as const) {
        const scenario = withPlan({
          ...validAircraft.flightPlan,
          route: [{ fix: "KOITO", [field]: value }],
        });
        expect(scenarioFromUnknown(scenario)).toEqual(scenario);
      }
    }
  );

  it("rejects duplicate callsigns across aircraft", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [
          validAircraft,
          {
            ...validAircraft,
            flightPlan: { ...validAircraft.flightPlan, callsign: "JAL101" },
          },
        ],
      })
    ).toThrow("Duplicate callsign: JAL101");
  });

  it("accepts distinct callsigns across aircraft", () => {
    const scenario = {
      aircraft: [
        validAircraft,
        {
          ...validAircraft,
          flightPlan: { ...validAircraft.flightPlan, callsign: "ANA102" },
        },
      ],
    };
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it("includes aircraft index and callsign in flightPlan errors", () => {
    expect(() =>
      parseScenarioJson(
        JSON.stringify({
          aircraft: [
            validAircraft,
            {
              flightPlan: {
                ...validAircraft.flightPlan,
                callsign: "ANA102",
                cruiseAltitude: 1.5,
              },
              initialPosition: validAircraft.initialPosition,
            },
          ],
        })
      )
    ).toThrow(
      "Invalid aircraft[1] (ANA102) flightPlan.cruiseAltitude: must be an integer"
    );
  });
});

const validDepart = {
  airportIcao: "RJTT",
  runwayDesignator: "34L",
  climbAltitudeFt: 9000,
};

function withDepart(
  depart: unknown,
  extras: Record<string, unknown> = {}
): { aircraft: ScenarioAircraft[] } {
  return {
    aircraft: [{ ...validAircraft, ...extras, depart } as ScenarioAircraft],
  };
}

describe("assertDepart via scenarioFromUnknown / parseScenarioJson", () => {
  const departPrefix = "Invalid aircraft[0] (JAL101) depart";

  it("accepts omitted and null depart", () => {
    expect(scenarioFromUnknown({ aircraft: [validAircraft] })).toEqual({
      aircraft: [validAircraft],
    });
    const withNull: unknown = {
      aircraft: [{ ...validAircraft, depart: null }],
    };
    expect(scenarioFromUnknown(withNull)).toEqual(withNull);
  });

  it("accepts a valid depart object", () => {
    const scenario = withDepart(validDepart);
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it("accepts depart with optional initialHeadingDeg omitted", () => {
    const scenario = withDepart({ ...validDepart });
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it("accepts depart with null initialHeadingDeg", () => {
    const scenario: unknown = withDepart({
      ...validDepart,
      initialHeadingDeg: null,
    });
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it.each([0, 359.999] as const)(
    "accepts initialHeadingDeg boundary %p",
    (initialHeadingDeg) => {
      const scenario = withDepart({ ...validDepart, initialHeadingDeg });
      expect(scenarioFromUnknown(scenario)).toEqual(scenario);
    }
  );

  it.each([1000, 45000] as const)(
    "accepts climbAltitudeFt boundary %p",
    (climbAltitudeFt) => {
      const scenario = withDepart({ ...validDepart, climbAltitudeFt });
      expect(scenarioFromUnknown(scenario)).toEqual(scenario);
    }
  );

  it("accepts airportIcao with surrounding whitespace that trims to 4 letters", () => {
    const scenario = withDepart({ ...validDepart, airportIcao: " rjtt " });
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it("rejects non-object via assertDepart directly", () => {
    expect(() => assertDepart("x", 0, "JAL101")).toThrow(
      `${departPrefix}: expected a non-null object`
    );
  });

  it.each([
    ["array", []],
    ["string", "x"],
    ["number", 1],
    ["boolean", true],
  ] as const)("rejects %s depart", (_label, depart) => {
    expect(() => scenarioFromUnknown(withDepart(depart))).toThrow(
      `${departPrefix}: expected a non-null object`
    );
  });

  it("rejects empty depart object", () => {
    expect(() => scenarioFromUnknown(withDepart({}))).toThrow(
      `${departPrefix}.airportIcao: missing`
    );
  });

  it.each(["", "   "] as const)(
    "rejects blank airportIcao %j",
    (airportIcao) => {
      expect(() =>
        scenarioFromUnknown(withDepart({ ...validDepart, airportIcao }))
      ).toThrow(`${departPrefix}.airportIcao: must be a non-blank string`);
    }
  );

  it.each(["RJ1T", "RJT", "RJTTT", "1234"] as const)(
    "rejects malformed airportIcao %j",
    (airportIcao) => {
      expect(() =>
        scenarioFromUnknown(withDepart({ ...validDepart, airportIcao }))
      ).toThrow(`${departPrefix}.airportIcao: must be a 4-letter ICAO code`);
    }
  );

  it("rejects non-string airportIcao", () => {
    expect(() =>
      scenarioFromUnknown(withDepart({ ...validDepart, airportIcao: 1 }))
    ).toThrow(`${departPrefix}.airportIcao: expected a string (got number)`);
  });

  it.each(["", "   "] as const)(
    "rejects blank runwayDesignator %j",
    (runwayDesignator) => {
      expect(() =>
        scenarioFromUnknown(withDepart({ ...validDepart, runwayDesignator }))
      ).toThrow(`${departPrefix}.runwayDesignator: must be a non-blank string`);
    }
  );

  it("rejects missing runwayDesignator", () => {
    expect(() =>
      scenarioFromUnknown(
        withDepart({
          airportIcao: validDepart.airportIcao,
          climbAltitudeFt: validDepart.climbAltitudeFt,
        })
      )
    ).toThrow(`${departPrefix}.runwayDesignator: missing`);
  });

  it("rejects non-string runwayDesignator", () => {
    expect(() =>
      scenarioFromUnknown(withDepart({ ...validDepart, runwayDesignator: 34 }))
    ).toThrow(
      `${departPrefix}.runwayDesignator: expected a string (got number)`
    );
  });

  it("rejects missing climbAltitudeFt", () => {
    expect(() =>
      scenarioFromUnknown(
        withDepart({
          airportIcao: validDepart.airportIcao,
          runwayDesignator: validDepart.runwayDesignator,
        })
      )
    ).toThrow(`${departPrefix}.climbAltitudeFt: missing`);
  });

  it.each(["9000", null, true] as const)(
    "rejects non-number climbAltitudeFt %p",
    (climbAltitudeFt) => {
      expect(() =>
        scenarioFromUnknown(withDepart({ ...validDepart, climbAltitudeFt }))
      ).toThrow(
        `${departPrefix}.climbAltitudeFt: expected a number (got ${typeof climbAltitudeFt})`
      );
    }
  );

  it.each([Number.NaN, Number.POSITIVE_INFINITY] as const)(
    "rejects non-finite climbAltitudeFt %p",
    (climbAltitudeFt) => {
      expect(() =>
        scenarioFromUnknown(withDepart({ ...validDepart, climbAltitudeFt }))
      ).toThrow(`${departPrefix}.climbAltitudeFt: must be a finite number`);
    }
  );

  it("rejects non-integer climbAltitudeFt", () => {
    expect(() =>
      scenarioFromUnknown(
        withDepart({ ...validDepart, climbAltitudeFt: 9000.5 })
      )
    ).toThrow(`${departPrefix}.climbAltitudeFt: must be an integer`);
  });

  it("rejects int32 overflow climbAltitudeFt before range", () => {
    expect(() =>
      scenarioFromUnknown(
        withDepart({ ...validDepart, climbAltitudeFt: 3000000000 })
      )
    ).toThrow(
      `${departPrefix}.climbAltitudeFt: must be within int32 [${INT32_MIN}, ${INT32_MAX}]`
    );
  });

  it.each([999, 45001] as const)(
    "rejects climbAltitudeFt out of range %p",
    (climbAltitudeFt) => {
      expect(() =>
        scenarioFromUnknown(withDepart({ ...validDepart, climbAltitudeFt }))
      ).toThrow(`${departPrefix}.climbAltitudeFt: must be in [1000, 45000]`);
    }
  );

  it.each(["90", true, []] as const)(
    "rejects non-number initialHeadingDeg %p",
    (initialHeadingDeg) => {
      expect(() =>
        scenarioFromUnknown(withDepart({ ...validDepart, initialHeadingDeg }))
      ).toThrow(
        `${departPrefix}.initialHeadingDeg: expected a number (got ${typeof initialHeadingDeg})`
      );
    }
  );

  it.each([Number.NaN, Number.POSITIVE_INFINITY] as const)(
    "rejects non-finite initialHeadingDeg %p",
    (initialHeadingDeg) => {
      expect(() =>
        scenarioFromUnknown(withDepart({ ...validDepart, initialHeadingDeg }))
      ).toThrow(`${departPrefix}.initialHeadingDeg: must be a finite number`);
    }
  );

  it.each([-0.1, 360, 360.0, 400] as const)(
    "rejects initialHeadingDeg out of range %p",
    (initialHeadingDeg) => {
      expect(() =>
        scenarioFromUnknown(withDepart({ ...validDepart, initialHeadingDeg }))
      ).toThrow(`${departPrefix}.initialHeadingDeg: must be in [0, 360)`);
    }
  );

  it("includes aircraft index and callsign in depart errors", () => {
    expect(() =>
      parseScenarioJson(
        JSON.stringify({
          aircraft: [
            validAircraft,
            {
              ...validAircraft,
              flightPlan: { ...validAircraft.flightPlan, callsign: "ANA102" },
              depart: { ...validDepart, climbAltitudeFt: 500 },
            },
          ],
        })
      )
    ).toThrow(
      "Invalid aircraft[1] (ANA102) depart.climbAltitudeFt: must be in [1000, 45000]"
    );
  });
});

describe("assertProcedureRefs via scenarioFromUnknown / parseScenarioJson", () => {
  const procPrefix = "Invalid aircraft[0] (JAL101)";

  it("accepts omitted and null procedureId / transitionId", () => {
    const withNullIds: unknown = {
      aircraft: [
        {
          ...validAircraft,
          procedureId: null,
          transitionId: null,
        },
      ],
    };
    expect(scenarioFromUnknown(withNullIds)).toEqual(withNullIds);
  });

  it("accepts string procedureId and transitionId including blank", () => {
    const scenario = {
      aircraft: [
        {
          ...validAircraft,
          procedureId: "OSHIMA1A",
          transitionId: "",
        },
      ],
    };
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it.each(["procedureId", "transitionId"] as const)(
    "rejects non-string %s",
    (field) => {
      expect(() =>
        scenarioFromUnknown({
          aircraft: [{ ...validAircraft, [field]: 123 }],
        })
      ).toThrow(`${procPrefix} ${field}: expected a string (got number)`);
    }
  );

  it("rejects non-string via assertProcedureRefs directly", () => {
    expect(() =>
      assertProcedureRefs({ procedureId: true }, 0, "JAL101")
    ).toThrow(`${procPrefix} procedureId: expected a string (got boolean)`);
  });
});

describe("assertAtisSeeds via scenarioFromUnknown / parseScenarioJson", () => {
  it("accepts omitted and null atis", () => {
    expect(scenarioFromUnknown({ aircraft: [validAircraft] })).toEqual({
      aircraft: [validAircraft],
    });
    const withNull: unknown = { aircraft: [validAircraft], atis: null };
    expect(scenarioFromUnknown(withNull)).toEqual(withNull);
  });

  it("accepts empty atis array", () => {
    const scenario = { aircraft: [validAircraft], atis: [] };
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it("accepts valid atis seeds", () => {
    const scenario = {
      aircraft: [validAircraft],
      atis: [{ icao: "RJTT", runwayInUse: "34L" }],
    };
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it("accepts icao with surrounding whitespace that trims to 4 letters", () => {
    const scenario = {
      aircraft: [validAircraft],
      atis: [{ icao: " rjaa ", runwayInUse: "16L" }],
    };
    expect(scenarioFromUnknown(scenario)).toEqual(scenario);
  });

  it.each([
    ["object", {}],
    ["string", "x"],
    ["number", 1],
    ["boolean", false],
  ] as const)("rejects non-array atis %s", (_label, atis) => {
    expect(() =>
      scenarioFromUnknown({ aircraft: [validAircraft], atis })
    ).toThrow(`Invalid atis: expected an array (got ${typeof atis})`);
  });

  it("rejects non-array via assertAtisSeeds directly", () => {
    expect(() => assertAtisSeeds("x")).toThrow(
      "Invalid atis: expected an array (got string)"
    );
  });

  it.each([
    ["null", null],
    ["array", []],
    ["string", "x"],
    ["number", 1],
  ] as const)("rejects %s atis element", (_label, seed) => {
    expect(() =>
      scenarioFromUnknown({ aircraft: [validAircraft], atis: [seed] })
    ).toThrow("Invalid atis[0]: expected a non-null object");
  });

  it("rejects missing icao", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [validAircraft],
        atis: [{ runwayInUse: "34L" }],
      })
    ).toThrow("Invalid atis[0].icao: missing");
  });

  it.each(["", "   "] as const)("rejects blank icao %j", (icao) => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [validAircraft],
        atis: [{ icao, runwayInUse: "34L" }],
      })
    ).toThrow("Invalid atis[0].icao: must be a non-blank string");
  });

  it.each(["RJ1T", "RJT", "RJTTT"] as const)(
    "rejects malformed icao %j",
    (icao) => {
      expect(() =>
        scenarioFromUnknown({
          aircraft: [validAircraft],
          atis: [{ icao, runwayInUse: "34L" }],
        })
      ).toThrow("Invalid atis[0].icao: must be a 4-letter ICAO code");
    }
  );

  it("rejects non-string icao", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [validAircraft],
        atis: [{ icao: 1, runwayInUse: "34L" }],
      })
    ).toThrow("Invalid atis[0].icao: expected a string (got number)");
  });

  it("rejects missing runwayInUse", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [validAircraft],
        atis: [{ icao: "RJTT" }],
      })
    ).toThrow("Invalid atis[0].runwayInUse: missing");
  });

  it.each(["", "   "] as const)(
    "rejects blank runwayInUse %j",
    (runwayInUse) => {
      expect(() =>
        scenarioFromUnknown({
          aircraft: [validAircraft],
          atis: [{ icao: "RJTT", runwayInUse }],
        })
      ).toThrow("Invalid atis[0].runwayInUse: must be a non-blank string");
    }
  );

  it("rejects non-string runwayInUse", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [validAircraft],
        atis: [{ icao: "RJTT", runwayInUse: 34 }],
      })
    ).toThrow("Invalid atis[0].runwayInUse: expected a string (got number)");
  });

  it("indexes atis errors from zero", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [validAircraft],
        atis: [
          { icao: "RJTT", runwayInUse: "34L" },
          { icao: "BAD", runwayInUse: "16R" },
        ],
      })
    ).toThrow("Invalid atis[1].icao: must be a 4-letter ICAO code");
  });
});

describe("parseScenarioJson", () => {
  it.each<[string, string, ScenarioJson]>([
    [
      "valid single aircraft",
      JSON.stringify({ aircraft: [validAircraft] }),
      { aircraft: [validAircraft] },
    ],
    [
      "valid with metadata",
      JSON.stringify({
        scenarioName: "Test",
        description: "Desc",
        createdAt: "2026-03-08",
        aircraft: [validAircraft],
      }),
      {
        scenarioName: "Test",
        description: "Desc",
        createdAt: "2026-03-08",
        aircraft: [validAircraft],
      },
    ],
    [
      "valid empty aircraft array",
      JSON.stringify({ aircraft: [] }),
      { aircraft: [] },
    ],
    [
      "valid multiple aircraft",
      JSON.stringify({
        aircraft: [
          validAircraft,
          {
            ...validAircraft,
            flightPlan: { ...validAircraft.flightPlan, callsign: "ANA102" },
          },
        ],
      }),
      {
        aircraft: [
          validAircraft,
          {
            ...validAircraft,
            flightPlan: { ...validAircraft.flightPlan, callsign: "ANA102" },
          },
        ],
      },
    ],
  ])("parses %s", (_, json, expected) => {
    const result = parseScenarioJson(json);
    expect(result).toEqual(expected);
  });

  it.each<[string, string, string]>([
    [
      "missing aircraft array",
      "{}",
      "Invalid scenario: missing aircraft array",
    ],
    [
      "aircraft is null",
      '{"aircraft":null}',
      "Invalid scenario: missing aircraft array",
    ],
    [
      "aircraft is string",
      '{"aircraft":"x"}',
      "Invalid scenario: missing aircraft array",
    ],
    [
      "missing flightPlan",
      JSON.stringify({
        aircraft: [{ initialPosition: validAircraft.initialPosition }],
      }),
      "Invalid aircraft: each must have flightPlan and initialPosition",
    ],
    [
      "missing initialPosition",
      JSON.stringify({
        aircraft: [{ flightPlan: validAircraft.flightPlan }],
      }),
      "Invalid aircraft: each must have flightPlan and initialPosition",
    ],
    [
      "flightPlan.callsign is number",
      JSON.stringify({
        aircraft: [
          {
            flightPlan: { ...validAircraft.flightPlan, callsign: 123 },
            initialPosition: validAircraft.initialPosition,
          },
        ],
      }),
      "Invalid aircraft[0] flightPlan.callsign: expected a string (got number)",
    ],
    ["invalid JSON syntax", "{ invalid }", "JSON"],
  ])("throws for %s", (_, json, expectedMessage) => {
    expect(() => parseScenarioJson(json)).toThrow(expectedMessage);
  });

  it.each([-1, 1.5])("rejects invalid spawnTime %p", (spawnTime) => {
    expect(() =>
      parseScenarioJson(
        JSON.stringify({
          aircraft: [{ ...validAircraft, spawnTime }],
        })
      )
    ).toThrow(/Invalid spawnTime/);
  });
});

describe("toScenarioJsonString", () => {
  it.each<[ScenarioJson, boolean]>([
    [{ aircraft: [] }, true],
    [{ aircraft: [] }, false],
    [{ scenarioName: "X", aircraft: [validAircraft] }, true],
  ])("serializes scenario (pretty=%s)", (scenario, pretty) => {
    const result = toScenarioJsonString(scenario, pretty);
    expect(JSON.parse(result)).toEqual(scenario);
  });

  it("produces pretty-printed JSON when pretty=true", () => {
    const result = toScenarioJsonString({ aircraft: [] }, true);
    expect(result).toContain("\n");
  });

  it("produces minified JSON when pretty=false", () => {
    const result = toScenarioJsonString({ aircraft: [] }, false);
    expect(result).toBe('{"aircraft":[]}');
  });

  it("round-trips through parseScenarioJson", () => {
    const scenario: ScenarioJson = {
      scenarioName: "RoundTrip",
      aircraft: [validAircraft],
    };
    const json = toScenarioJsonString(scenario);
    const parsed = parseScenarioJson(json);
    expect(parsed).toEqual(scenario);
  });
});

describe("hanedaTemplate", () => {
  it("is valid ScenarioJson with 28 aircraft", () => {
    expect(hanedaTemplate.aircraft).toHaveLength(28);
    expect(hanedaTemplate.scenarioName).toBe("Haneda Samples (T09)");
    for (const ac of hanedaTemplate.aircraft) {
      expect(ac.flightPlan).toBeDefined();
      expect(ac.flightPlan.callsign).toBeDefined();
      expect(ac.initialPosition).toBeDefined();
      expect(typeof ac.initialPosition.latitude).toBe("number");
      expect(typeof ac.initialPosition.longitude).toBe("number");
    }
  });

  it("round-trips through parseScenarioJson", () => {
    const json = toScenarioJsonString(hanedaTemplate);
    const parsed = parseScenarioJson(json);
    expect(parsed.aircraft).toHaveLength(hanedaTemplate.aircraft.length);
    expect(parsed.scenarioName).toBe(hanedaTemplate.scenarioName);
    expect(parsed.createdAt).toBe(hanedaTemplate.createdAt);
  });
});

describe("bundled scenario JSON round-trip", () => {
  it.each(BUNDLED_SCENARIO_PATHS)("parses and round-trips %s", (relative) => {
    const raw = readFileSync(join(__dirname, "../..", relative), "utf8");
    const parsed = parseScenarioJson(raw);
    expect(Array.isArray(parsed.aircraft)).toBe(true);
    expect(parsed.aircraft.length).toBeGreaterThan(0);
    const again = parseScenarioJson(toScenarioJsonString(parsed));
    expect(again).toEqual(parsed);
  });
});

describe("loadScenarioAndStart", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("returns ok: true on 200 without requiring count fields", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve(""),
    });
    const result = await loadScenarioAndStart({ aircraft: [validAircraft] });
    expect(result).toEqual({ ok: true, message: "Scenario loaded" });
  });

  it("parses optional aircraftCount/spawnedCount/scheduledCount from load JSON", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: () =>
        Promise.resolve(
          JSON.stringify({
            success: true,
            aircraftCount: 3,
            spawnedCount: 1,
            scheduledCount: 2,
          })
        ),
    });
    const result = await loadScenarioAndStart({ aircraft: [validAircraft] });
    expect(result).toEqual({
      ok: true,
      message: "Scenario loaded",
      aircraftCount: 3,
      spawnedCount: 1,
      scheduledCount: 2,
    });
  });

  it("keeps zero counts from the load success body", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: () =>
        Promise.resolve(
          JSON.stringify({
            aircraftCount: 0,
            spawnedCount: 0,
            scheduledCount: 0,
          })
        ),
    });
    const result = await loadScenarioAndStart({ aircraft: [] });
    expect(result).toEqual({
      ok: true,
      message: "Scenario loaded",
      aircraftCount: 0,
      spawnedCount: 0,
      scheduledCount: 0,
    });
  });

  it("ignores non-integer count fields in the load success body", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: () =>
        Promise.resolve(
          JSON.stringify({
            aircraftCount: "3",
            spawnedCount: 1.5,
            scheduledCount: -1,
          })
        ),
    });
    const result = await loadScenarioAndStart({ aircraft: [validAircraft] });
    expect(result).toEqual({ ok: true, message: "Scenario loaded" });
  });

  it.each(["null", '"x"', "0", "[]", "{"])(
    "ignores non-object load success body %s without failing the load",
    async (body) => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(body),
      });
      const result = await loadScenarioAndStart({ aircraft: [validAircraft] });
      expect(result).toEqual({ ok: true, message: "Scenario loaded" });
      expect(result).not.toHaveProperty("aircraftCount");
      expect(result).not.toHaveProperty("spawnedCount");
      expect(result).not.toHaveProperty("scheduledCount");
    }
  );

  it("extracts message from JSON body on 400", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      text: () =>
        Promise.resolve(
          JSON.stringify({
            success: false,
            message: "Duplicate callsign: JAL101",
          })
        ),
    });
    const result = await loadScenarioAndStart({ aircraft: [validAircraft] });
    expect(result).toEqual({
      ok: false,
      message: "Duplicate callsign: JAL101",
    });
  });

  it("falls back to response text when JSON has no message", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      text: () => Promise.resolve('{"error":"Unknown"}'),
    });
    const result = await loadScenarioAndStart({ aircraft: [validAircraft] });
    expect(result.ok).toBe(false);
    expect(result.message).toBe('{"error":"Unknown"}');
  });

  it("falls back to response text when body is not JSON", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      text: () => Promise.resolve("Plain text error"),
    });
    const result = await loadScenarioAndStart({ aircraft: [validAircraft] });
    expect(result).toEqual({ ok: false, message: "Plain text error" });
  });

  it("returns HTTP status when body is empty", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: () => Promise.resolve(""),
    });
    const result = await loadScenarioAndStart({ aircraft: [validAircraft] });
    expect(result.ok).toBe(false);
    expect(result.message).toBe("HTTP 400");
  });

  it("returns error string on fetch throw", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("Network error"));
    const result = await loadScenarioAndStart({ aircraft: [validAircraft] });
    expect(result).toEqual({ ok: false, message: "Error: Network error" });
  });
});

describe("loadCountsFromSuccessBody", () => {
  it("returns empty counts when JSON.parse throws", () => {
    expect(loadCountsFromSuccessBody("{")).toEqual({});
    expect(loadCountsFromSuccessBody("{")).toBeDefined();
  });

  it("forwards parsed counts for a valid object body", () => {
    expect(
      loadCountsFromSuccessBody(
        JSON.stringify({ aircraftCount: 3, spawnedCount: 1, scheduledCount: 2 })
      )
    ).toEqual({ aircraftCount: 3, spawnedCount: 1, scheduledCount: 2 });
  });
});

describe("parseLoadSuccessBody", () => {
  it("throws for invalid JSON", () => {
    expect(() => parseLoadSuccessBody("{")).toThrow();
  });

  it("returns empty counts for non-objects", () => {
    expect(parseLoadSuccessBody("null")).toEqual({});
    expect(parseLoadSuccessBody("[]")).toEqual({});
    expect(parseLoadSuccessBody("0")).toEqual({});
    expect(parseLoadSuccessBody('"x"')).toEqual({});
    expect(Object.keys(parseLoadSuccessBody("null"))).toEqual([]);
  });

  it("does not throw when the body is JSON null or a primitive", () => {
    expect(() => parseLoadSuccessBody("null")).not.toThrow();
    expect(() => parseLoadSuccessBody("0")).not.toThrow();
    expect(() => parseLoadSuccessBody('"x"')).not.toThrow();
    expect(() => parseLoadSuccessBody("[]")).not.toThrow();
  });

  it("parses zero counts without treating them as missing", () => {
    expect(
      parseLoadSuccessBody(
        JSON.stringify({
          aircraftCount: 0,
          spawnedCount: 0,
          scheduledCount: 0,
        })
      )
    ).toEqual({
      aircraftCount: 0,
      spawnedCount: 0,
      scheduledCount: 0,
    });
  });
});

describe("getExportFilename", () => {
  it.each<[ScenarioJson, number | undefined, RegExp]>([
    [{ aircraft: [] }, 1234567890, /^scenario-export-1234567890\.json$/],
    [
      { scenarioName: "Tokyo", aircraft: [] },
      undefined,
      /^scenario-Tokyo-\d+\.json$/,
    ],
    [
      { scenarioName: "Space In Name", aircraft: [] },
      1,
      /^scenario-Space-In-Name-1\.json$/,
    ],
  ])(
    "generates filename for scenario with name %s",
    (scenario, ts, pattern) => {
      const name = getExportFilename(scenario, ts);
      expect(name).toMatch(pattern);
    }
  );
});
