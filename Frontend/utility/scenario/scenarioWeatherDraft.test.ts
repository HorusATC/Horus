import {
  DEFAULT_FPS_WEATHER_CELL_DRAFT,
  DEFAULT_FPS_WIND_LEVEL_DRAFT,
  allocateWeatherRowId,
  formatWeatherCellSummary,
  mergeScenarioWeatherBlock,
  parseWeatherCellDraftFields,
  parseWindLevelDraftFields,
  resetWeatherRowIdCounterForTests,
  sortWindLevelsAscending,
  weatherCellToDraft,
  weatherConstraintIssueToDraftField,
  windLevelToDraft,
  type ScenarioWeatherBlock,
  type ScenarioWeatherCell,
  type ScenarioWindLevel,
} from "./scenarioWeatherDraft";
import {
  toScenarioJsonString,
  parseScenarioJson,
} from "@/utility/api/scenario";
import type { ScenarioJson } from "@/types/scenario";
import type { WeatherCellConstraintIssue } from "@/utility/api/scenario";

const sampleCell: ScenarioWeatherCell = {
  latitude: 35.5,
  longitude: 139.8,
  radiusNm: 12,
  intensity: "HEAVY",
  baseAltitudeFt: 1000,
  topAltitudeFt: 20000,
  driftSpeedKt: 25,
  driftHeadingDeg: 90,
};

const sampleLevel: ScenarioWindLevel = {
  altitudeFt: 3000,
  directionDeg: 270,
  speedKt: 15,
};

describe("scenarioWeatherDraft", () => {
  beforeEach(() => {
    resetWeatherRowIdCounterForTests();
  });

  it("round-trips a cell draft including drift", () => {
    const draft = weatherCellToDraft(sampleCell);
    const parsed = parseWeatherCellDraftFields(draft);
    expect(parsed).toEqual({ ok: true, cell: sampleCell });
  });

  it("omits blank optional cell fields", () => {
    const parsed = parseWeatherCellDraftFields({
      ...DEFAULT_FPS_WEATHER_CELL_DRAFT,
      latitude: "35.1",
      longitude: "139.2",
      radiusNm: "8",
      intensity: "LIGHT",
    });
    expect(parsed).toEqual({
      ok: true,
      cell: {
        latitude: 35.1,
        longitude: 139.2,
        radiusNm: 8,
        intensity: "LIGHT",
      },
    });
  });

  it("reports per-field cell validation errors", () => {
    const parsed = parseWeatherCellDraftFields({
      ...DEFAULT_FPS_WEATHER_CELL_DRAFT,
      latitude: "91",
      longitude: "200",
      radiusNm: "0.1",
      intensity: "GALE",
      baseAltitudeFt: "1.5",
      topAltitudeFt: "-1",
      driftSpeedKt: "200",
      driftHeadingDeg: "400",
    });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.errors.latitude).toBe("fps.weather.error.latitude");
    expect(parsed.errors.longitude).toBe("fps.weather.error.longitude");
    expect(parsed.errors.radiusNm).toBe("fps.weather.error.radiusNm");
    expect(parsed.errors.intensity).toBe("fps.weather.error.intensity");
    expect(parsed.errors.baseAltitudeFt).toBe(
      "fps.weather.error.baseAltitudeFt"
    );
    expect(parsed.errors.topAltitudeFt).toBe("fps.weather.error.topAltitudeFt");
    expect(parsed.errors.driftSpeedKt).toBe("fps.weather.error.driftSpeedKt");
    expect(parsed.errors.driftHeadingDeg).toBe(
      "fps.weather.error.driftHeadingDeg"
    );
  });

  it("requires drift heading when speed is greater than zero", () => {
    const parsed = parseWeatherCellDraftFields({
      ...DEFAULT_FPS_WEATHER_CELL_DRAFT,
      driftSpeedKt: "10",
      driftHeadingDeg: "",
    });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.errors.driftHeadingDeg).toBe(
      "fps.weather.error.driftHeadingRequired"
    );
  });

  it("requires drift speed when heading is set", () => {
    const parsed = parseWeatherCellDraftFields({
      ...DEFAULT_FPS_WEATHER_CELL_DRAFT,
      driftSpeedKt: "",
      driftHeadingDeg: "90",
    });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.errors.driftSpeedKt).toBe(
      "fps.weather.error.driftSpeedRequired"
    );
  });

  it("rejects base above top", () => {
    const parsed = parseWeatherCellDraftFields({
      ...DEFAULT_FPS_WEATHER_CELL_DRAFT,
      baseAltitudeFt: "20000",
      topAltitudeFt: "1000",
    });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) {
      return;
    }
    expect(parsed.errors.form).toBe("fps.weather.error.baseAboveTop");
  });

  it("maps every shared constraint issue onto a draft field", () => {
    const cases: Array<[WeatherCellConstraintIssue, string]> = [
      ["latitude", "form"],
      ["longitude", "form"],
      ["radiusNm", "form"],
      ["intensity", "form"],
      ["baseAltitudeFt", "form"],
      ["topAltitudeFt", "form"],
      ["baseAboveTop", "form"],
      ["driftSpeedKt", "driftSpeedKt"],
      ["driftHeadingDeg", "driftHeadingDeg"],
      ["driftHeadingRequired", "driftHeadingDeg"],
      ["driftSpeedRequired", "driftSpeedKt"],
    ];
    for (const [issue, field] of cases) {
      expect(weatherConstraintIssueToDraftField(issue)).toBe(field);
    }
  });

  it("round-trips a wind level draft", () => {
    const draft = windLevelToDraft(sampleLevel);
    const parsed = parseWindLevelDraftFields(draft, []);
    expect(parsed).toEqual({ ok: true, level: sampleLevel });
  });

  it("rejects wind field errors and duplicate altitudes", () => {
    const bad = parseWindLevelDraftFields(
      {
        altitudeFt: "x",
        directionDeg: "0",
        speedKt: "100",
      },
      []
    );
    expect(bad.ok).toBe(false);
    if (bad.ok) {
      return;
    }
    expect(bad.errors.altitudeFt).toBe("fps.weather.error.altitudeFt");
    expect(bad.errors.directionDeg).toBe("fps.weather.error.directionDeg");
    expect(bad.errors.speedKt).toBe("fps.weather.error.speedKt");

    const duplicate = parseWindLevelDraftFields(
      { ...DEFAULT_FPS_WIND_LEVEL_DRAFT, altitudeFt: "3000" },
      [3000]
    );
    expect(duplicate.ok).toBe(false);
    if (duplicate.ok) {
      return;
    }
    expect(duplicate.errors.form).toBe(
      "fps.weather.error.altitudeNotAscending"
    );
  });

  it("sorts wind levels ascending by altitude", () => {
    const sorted = sortWindLevelsAscending([
      { altitudeFt: 10000, directionDeg: 180, speedKt: 20 },
      { altitudeFt: 0, directionDeg: 90, speedKt: 5 },
    ]);
    expect(sorted.map((level) => level.altitudeFt)).toEqual([0, 10000]);
  });

  it("omits weather when cells and wind are empty", () => {
    expect(
      mergeScenarioWeatherBlock({
        previous: undefined,
        cells: [],
        windProfile: [],
      })
    ).toBeUndefined();
  });

  it("removes weather when the last cell and level are cleared", () => {
    const previous: ScenarioWeatherBlock = {
      cells: [sampleCell],
      windProfile: [sampleLevel],
    };
    expect(
      mergeScenarioWeatherBlock({
        previous,
        cells: [],
        windProfile: [],
      })
    ).toBeUndefined();
  });

  it("keeps weather when extras remain after clearing cells and wind", () => {
    const previous = {
      cells: [sampleCell],
      windProfile: [sampleLevel],
      note: "keep",
    } as ScenarioWeatherBlock & { note: string };
    expect(
      mergeScenarioWeatherBlock({
        previous,
        cells: [],
        windProfile: [],
      })
    ).toEqual({ note: "keep", cells: [] });
  });

  it("preserves imported key order and windProfile null", () => {
    const previous = {
      note: "keep",
      cells: [sampleCell],
      windProfile: null,
    } as ScenarioWeatherBlock & { note: string; windProfile: null };
    const merged = mergeScenarioWeatherBlock({
      previous,
      cells: [sampleCell],
      windProfile: [],
    });
    expect(merged).toEqual({
      note: "keep",
      cells: [sampleCell],
      windProfile: null,
    });
    expect(JSON.stringify(merged)).toBe(
      JSON.stringify({
        note: "keep",
        cells: [sampleCell],
        windProfile: null,
      })
    );
  });

  it("appends cells and wind keys when previous omitted them", () => {
    const previous = { note: "keep" } as ScenarioWeatherBlock & {
      note: string;
    };
    const merged = mergeScenarioWeatherBlock({
      previous,
      cells: [sampleCell],
      windProfile: [sampleLevel],
    });
    expect(JSON.stringify(merged)).toBe(
      JSON.stringify({
        note: "keep",
        cells: [sampleCell],
        windProfile: [sampleLevel],
      })
    );
    const windOnly = mergeScenarioWeatherBlock({
      previous: undefined,
      cells: [],
      windProfile: [sampleLevel],
    });
    expect(JSON.stringify(windOnly)).toBe(
      JSON.stringify({
        cells: [],
        windProfile: [sampleLevel],
      })
    );
    const windThenCells = mergeScenarioWeatherBlock({
      previous: {
        windProfile: [sampleLevel],
        cells: [sampleCell],
      },
      cells: [sampleCell],
      windProfile: [sampleLevel],
    });
    expect(JSON.stringify(windThenCells)).toBe(
      JSON.stringify({
        windProfile: [sampleLevel],
        cells: [sampleCell],
      })
    );
  });

  it("exports scenarios without weather byte-for-byte", () => {
    const scenario: ScenarioJson = {
      aircraft: [
        {
          flightPlan: {
            callsign: "JAL101",
            departureAirport: "RJTT",
            arrivalAirport: "RJAA",
            cruiseAltitude: 31000,
            cruiseSpeed: 450,
            route: [{ fix: "KOITO", action: "CONTINUE" }],
          },
          initialPosition: {
            latitude: 35.5,
            longitude: 139.8,
            altitude: 31000,
            heading: 90,
            groundSpeed: 450,
            verticalSpeed: 0,
          },
        },
      ],
    };
    const exported = toScenarioJsonString(scenario);
    expect(exported).toBe(
      toScenarioJsonString({ aircraft: scenario.aircraft })
    );
    expect(exported.includes('"weather"')).toBe(false);
    expect(parseScenarioJson(exported)).toEqual(scenario);
  });

  it("round-trips weather through scenario JSON", () => {
    const weather = mergeScenarioWeatherBlock({
      previous: undefined,
      cells: [sampleCell],
      windProfile: [
        sampleLevel,
        { altitudeFt: 10000, directionDeg: 250, speedKt: 30 },
      ],
    });
    const scenario: ScenarioJson = {
      aircraft: [
        {
          flightPlan: {
            callsign: "JAL101",
            departureAirport: "RJTT",
            arrivalAirport: "RJAA",
            cruiseAltitude: 31000,
            cruiseSpeed: 450,
            route: [{ fix: "KOITO", action: "CONTINUE" }],
          },
          initialPosition: {
            latitude: 35.5,
            longitude: 139.8,
            altitude: 31000,
            heading: 90,
            groundSpeed: 450,
            verticalSpeed: 0,
          },
        },
      ],
      weather,
    };
    const again = parseScenarioJson(toScenarioJsonString(scenario));
    expect(again.weather).toEqual(weather);
  });
});

describe("scenarioWeatherDraft helpers", () => {
  beforeEach(() => {
    resetWeatherRowIdCounterForTests();
  });

  it("resets and increments stable row ids", () => {
    expect(allocateWeatherRowId()).toBe("wx-row-1");
    expect(allocateWeatherRowId()).toBe("wx-row-2");
    resetWeatherRowIdCounterForTests();
    expect(allocateWeatherRowId()).toBe("wx-row-1");
  });

  it("maps null and undefined optional cell fields to blank drafts", () => {
    expect(
      weatherCellToDraft({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        baseAltitudeFt: null,
        topAltitudeFt: undefined,
        driftSpeedKt: null,
        driftHeadingDeg: undefined,
      })
    ).toEqual({
      latitude: "1",
      longitude: "2",
      radiusNm: "3",
      intensity: "LIGHT",
      baseAltitudeFt: "",
      topAltitudeFt: "",
      driftSpeedKt: "",
      driftHeadingDeg: "",
    });
  });

  it("treats whitespace-only optional fields as omitted", () => {
    const parsed = parseWeatherCellDraftFields({
      ...DEFAULT_FPS_WEATHER_CELL_DRAFT,
      baseAltitudeFt: "  ",
      topAltitudeFt: "\t",
      driftSpeedKt: "   ",
      driftHeadingDeg: "\t",
    });
    expect(parsed).toEqual({
      ok: true,
      cell: {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
      },
    });
  });

  it("formats cell summaries for altitude and drift variants", () => {
    expect(
      formatWeatherCellSummary({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
      })
    ).toBe("LIGHT 1, 2 · 3 NM");
    expect(
      formatWeatherCellSummary({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        baseAltitudeFt: 100,
        topAltitudeFt: 200,
      })
    ).toBe("LIGHT 1, 2 · 3 NM · 100–200 ft");
    expect(
      formatWeatherCellSummary({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        baseAltitudeFt: 100,
      })
    ).toBe("LIGHT 1, 2 · 3 NM · base 100 ft");
    expect(
      formatWeatherCellSummary({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        topAltitudeFt: 200,
      })
    ).toBe("LIGHT 1, 2 · 3 NM · top 200 ft");
    expect(
      formatWeatherCellSummary({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "HEAVY",
        driftSpeedKt: 12,
        driftHeadingDeg: 90,
      })
    ).toBe("HEAVY 1, 2 · 3 NM · drift 12 kt / 90");
    expect(
      formatWeatherCellSummary({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "HEAVY",
        driftSpeedKt: 12,
      })
    ).toBe("HEAVY 1, 2 · 3 NM · drift 12 kt");
    expect(
      formatWeatherCellSummary({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        driftHeadingDeg: 90,
      })
    ).toBe("LIGHT 1, 2 · 3 NM");
  });

  it("merges wind-only weather and preserves extras", () => {
    expect(
      mergeScenarioWeatherBlock({
        previous: undefined,
        cells: [],
        windProfile: [sampleLevel],
      })
    ).toEqual({ cells: [], windProfile: [sampleLevel] });
    expect(
      mergeScenarioWeatherBlock({
        previous: { cells: [], note: "x" } as ScenarioWeatherBlock & {
          note: string;
        },
        cells: [sampleCell],
        windProfile: [],
      })
    ).toEqual({ note: "x", cells: [sampleCell] });
    expect(
      mergeScenarioWeatherBlock({
        previous: {
          cells: [sampleCell],
          windProfile: [sampleLevel],
          keep: true,
        } as ScenarioWeatherBlock & { keep: boolean },
        cells: [],
        windProfile: [],
      })
    ).toEqual({ keep: true, cells: [] });
  });
});
