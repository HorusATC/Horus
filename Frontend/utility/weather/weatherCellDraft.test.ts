import {
  DEFAULT_WEATHER_CELL_DRAFT,
  MAX_WEATHER_CELLS,
  canAddWeatherCell,
  formatWeatherCellListLine,
  isWeatherAltitudeBandInvalid,
  parseWeatherCellDraft,
} from "./weatherCellDraft";

describe("weatherCellDraft", () => {
  it("exposes defaults matching Tokyo approach and MODERATE", () => {
    expect(DEFAULT_WEATHER_CELL_DRAFT).toEqual({
      latitude: "35.55",
      longitude: "139.78",
      radiusNm: "10",
      intensity: "MODERATE",
      baseAltitudeFt: "",
      topAltitudeFt: "",
    });
    expect(MAX_WEATHER_CELLS).toBe(20);
  });

  it("parses the default draft into a cell without altitude keys", () => {
    const parsed = parseWeatherCellDraft(DEFAULT_WEATHER_CELL_DRAFT);
    expect(parsed).toEqual({
      ok: true,
      cell: {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
      },
    });
    if (parsed.ok) {
      expect(Object.keys(parsed.cell).sort()).toEqual([
        "intensity",
        "latitude",
        "longitude",
        "radiusNm",
      ]);
    }
  });

  it("accepts blank optional altitudes as omitted", () => {
    const parsed = parseWeatherCellDraft({
      ...DEFAULT_WEATHER_CELL_DRAFT,
      baseAltitudeFt: "   ",
      topAltitudeFt: "",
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
    if (parsed.ok) {
      expect(Object.keys(parsed.cell).sort()).toEqual([
        "intensity",
        "latitude",
        "longitude",
        "radiusNm",
      ]);
    }
  });

  it("accepts both altitudes when base is less than or equal to top", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        baseAltitudeFt: "1000",
        topAltitudeFt: "1000",
      })
    ).toEqual({
      ok: true,
      cell: {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        baseAltitudeFt: 1000,
        topAltitudeFt: 1000,
      },
    });
  });

  it("accepts only one optional altitude", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        baseAltitudeFt: "5000",
      })
    ).toEqual({
      ok: true,
      cell: {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        baseAltitudeFt: 5000,
      },
    });
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        topAltitudeFt: "12000",
      })
    ).toEqual({
      ok: true,
      cell: {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        topAltitudeFt: 12000,
      },
    });
  });

  it.each(["LIGHT", "MODERATE", "HEAVY", "EXTREME"] as const)(
    "accepts intensity %s",
    (intensity) => {
      expect(
        parseWeatherCellDraft({
          ...DEFAULT_WEATHER_CELL_DRAFT,
          intensity,
        })
      ).toEqual({
        ok: true,
        cell: {
          latitude: 35.55,
          longitude: 139.78,
          radiusNm: 10,
          intensity,
        },
      });
    }
  );

  it("rejects latitude outside -90..90", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        latitude: "90.1",
      })
    ).toEqual({
      ok: false,
      message: "Latitude must be a number from -90 to 90",
    });
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        latitude: "-90.1",
      })
    ).toEqual({
      ok: false,
      message: "Latitude must be a number from -90 to 90",
    });
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        latitude: "abc",
      })
    ).toEqual({
      ok: false,
      message: "Latitude must be a number from -90 to 90",
    });
  });

  it("rejects longitude outside -180..180", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        longitude: "180.1",
      })
    ).toEqual({
      ok: false,
      message: "Longitude must be a number from -180 to 180",
    });
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        longitude: "-180.1",
      })
    ).toEqual({
      ok: false,
      message: "Longitude must be a number from -180 to 180",
    });
  });

  it("rejects radius outside 0.5..200", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        radiusNm: "0.49",
      })
    ).toEqual({
      ok: false,
      message: "Radius must be a number from 0.5 to 200 NM",
    });
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        radiusNm: "200.1",
      })
    ).toEqual({
      ok: false,
      message: "Radius must be a number from 0.5 to 200 NM",
    });
  });

  it("accepts radius bounds inclusively", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        radiusNm: "0.5",
      })
    ).toMatchObject({ ok: true, cell: { radiusNm: 0.5 } });
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        radiusNm: "200",
      })
    ).toMatchObject({ ok: true, cell: { radiusNm: 200 } });
  });

  it("rejects unknown intensity", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        intensity: "SEVERE",
      })
    ).toEqual({
      ok: false,
      message: "Intensity must be LIGHT, MODERATE, HEAVY, or EXTREME",
    });
  });

  it("rejects non-integer and out-of-range altitudes", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        baseAltitudeFt: "1000.5",
      })
    ).toEqual({
      ok: false,
      message: "Base altitude must be a whole number from 0 to 60000",
    });
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        topAltitudeFt: "60001",
      })
    ).toEqual({
      ok: false,
      message: "Top altitude must be a whole number from 0 to 60000",
    });
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        baseAltitudeFt: "-1",
      })
    ).toEqual({
      ok: false,
      message: "Base altitude must be a whole number from 0 to 60000",
    });
  });

  it("rejects base altitude greater than top altitude", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        baseAltitudeFt: "2000",
        topAltitudeFt: "1000",
      })
    ).toEqual({
      ok: false,
      message: "Base altitude must be less than or equal to top altitude",
    });
  });

  it("reports altitude band validity only when both sides are numbers", () => {
    expect(isWeatherAltitudeBandInvalid(undefined, 1000)).toBe(false);
    expect(isWeatherAltitudeBandInvalid(1000, undefined)).toBe(false);
    expect(isWeatherAltitudeBandInvalid(undefined, undefined)).toBe(false);
    expect(isWeatherAltitudeBandInvalid(1000, 1000)).toBe(false);
    expect(isWeatherAltitudeBandInvalid(0, 1)).toBe(false);
    expect(isWeatherAltitudeBandInvalid(2000, 1000)).toBe(true);
    expect(isWeatherAltitudeBandInvalid("2000" as never, 1000)).toBe(false);
    expect(isWeatherAltitudeBandInvalid(2000, "1000" as never)).toBe(false);
  });

  it("enforces the 20-cell add cap", () => {
    expect(canAddWeatherCell(19)).toBe(true);
    expect(canAddWeatherCell(20)).toBe(false);
    expect(canAddWeatherCell(21)).toBe(false);
  });

  it("formats list lines with optional altitude bands", () => {
    expect(
      formatWeatherCellListLine(0, {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
      })
    ).toBe("#1 MODERATE 35.55, 139.78 · 10 NM");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        baseAltitudeFt: null,
        topAltitudeFt: null,
      })
    ).toBe("#1 MODERATE 35.55, 139.78 · 10 NM");
    expect(
      formatWeatherCellListLine(1, {
        latitude: 35.5,
        longitude: 139.7,
        radiusNm: 12.5,
        intensity: "HEAVY",
        baseAltitudeFt: 1000,
        topAltitudeFt: 25000,
      })
    ).toBe("#2 HEAVY 35.5, 139.7 · 12.5 NM · 1000–25000 ft");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        baseAltitudeFt: 500,
      })
    ).toBe("#1 LIGHT 1, 2 · 3 NM · base 500 ft");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "EXTREME",
        topAltitudeFt: 9000,
      })
    ).toBe("#1 EXTREME 1, 2 · 3 NM · top 9000 ft");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        baseAltitudeFt: 0,
        topAltitudeFt: 0,
      })
    ).toBe("#1 LIGHT 1, 2 · 3 NM · 0–0 ft");
  });
});
