import type { ScenarioJson, ScenarioAircraft } from "@/types/scenario";
import {
  parseScenarioJson,
  scenarioFromUnknown,
  assertInitialPosition,
  toScenarioJsonString,
  getExportFilename,
  hanedaTemplate,
  loadScenarioAndStart,
  parseLoadSuccessBody,
  loadCountsFromSuccessBody,
  MAX_SPAWN_TIME_SECONDS,
} from "./scenario";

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

  it("rejects null flightPlan", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [
          {
            flightPlan: null,
            initialPosition: validAircraft.initialPosition,
          },
        ],
      })
    ).toThrow(
      "Invalid aircraft: each must have flightPlan and initialPosition"
    );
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
      "Invalid aircraft: each must have flightPlan and initialPosition"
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

  it("omits empty callsign from the error label", () => {
    expect(() =>
      scenarioFromUnknown({
        aircraft: [
          {
            flightPlan: { ...validAircraft.flightPlan, callsign: "" },
            initialPosition: {},
          },
        ],
      })
    ).toThrow("Invalid aircraft[0] initialPosition.latitude: missing");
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
      "Invalid aircraft: each must have flightPlan and initialPosition",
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
