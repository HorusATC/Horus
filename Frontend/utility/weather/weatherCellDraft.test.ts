import {
  DEFAULT_WEATHER_CELL_DRAFT,
  MAX_WEATHER_CELLS,
  canAddWeatherCell,
  formatDriftHeadingDeg,
  formatWeatherCellListLine,
  isWeatherAltitudeBandInvalid,
  parseWeatherCellDraft,
  weatherCellDraftFromCell,
} from "./weatherCellDraft";

describe("weatherCellDraft", () => {
  it("prefills a draft from a cell with full-precision coordinates and blank optionals", () => {
    const preciseLatitude = 35.54999812768139;
    const preciseLongitude = 139.88130829413612;
    expect(
      weatherCellDraftFromCell({
        latitude: preciseLatitude,
        longitude: preciseLongitude,
        radiusNm: 10,
        intensity: "MODERATE",
      })
    ).toEqual({
      latitude: String(preciseLatitude),
      longitude: String(preciseLongitude),
      radiusNm: "10",
      intensity: "MODERATE",
      baseAltitudeFt: "",
      topAltitudeFt: "",
      driftSpeedKt: "",
      driftHeadingDeg: "",
    });
    expect(String(preciseLatitude)).not.toBe(preciseLatitude.toFixed(4));
    expect(String(preciseLongitude)).not.toBe(preciseLongitude.toFixed(4));
    expect(
      weatherCellDraftFromCell({
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 12.5,
        intensity: "HEAVY",
        baseAltitudeFt: 1000,
        topAltitudeFt: 8000,
        driftSpeedKt: 25,
        driftHeadingDeg: 90,
      })
    ).toEqual({
      latitude: "35.55",
      longitude: "139.78",
      radiusNm: "12.5",
      intensity: "HEAVY",
      baseAltitudeFt: "1000",
      topAltitudeFt: "8000",
      driftSpeedKt: "25",
      driftHeadingDeg: "90",
    });
    expect(
      weatherCellDraftFromCell({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        baseAltitudeFt: null,
        topAltitudeFt: null,
        driftSpeedKt: null,
        driftHeadingDeg: null,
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
    expect(
      weatherCellDraftFromCell({
        latitude: 0,
        longitude: 0,
        radiusNm: 0.5,
        intensity: "EXTREME",
        driftSpeedKt: 0,
      })
    ).toEqual({
      latitude: "0",
      longitude: "0",
      radiusNm: "0.5",
      intensity: "EXTREME",
      baseAltitudeFt: "",
      topAltitudeFt: "",
      driftSpeedKt: "0",
      driftHeadingDeg: "",
    });
  });

  it("exposes defaults matching Tokyo approach and MODERATE", () => {
    expect(DEFAULT_WEATHER_CELL_DRAFT).toEqual({
      latitude: "35.55",
      longitude: "139.78",
      radiusNm: "10",
      intensity: "MODERATE",
      baseAltitudeFt: "",
      topAltitudeFt: "",
      driftSpeedKt: "",
      driftHeadingDeg: "",
    });
    expect(MAX_WEATHER_CELLS).toBe(20);
  });

  it("parses the default draft into a cell without altitude or drift keys", () => {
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

  it("accepts blank optional altitudes and drift as omitted", () => {
    const parsed = parseWeatherCellDraft({
      ...DEFAULT_WEATHER_CELL_DRAFT,
      baseAltitudeFt: "   ",
      topAltitudeFt: "",
      driftSpeedKt: "  ",
      driftHeadingDeg: "",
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
    ).toBe("#1 MODERATE 35.5500, 139.7800 · 10 NM");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        baseAltitudeFt: null,
        topAltitudeFt: null,
      })
    ).toBe("#1 MODERATE 35.5500, 139.7800 · 10 NM");
    expect(
      formatWeatherCellListLine(1, {
        latitude: 35.5,
        longitude: 139.7,
        radiusNm: 12.5,
        intensity: "HEAVY",
        baseAltitudeFt: 1000,
        topAltitudeFt: 25000,
      })
    ).toBe("#2 HEAVY 35.5000, 139.7000 · 12.5 NM · 1000–25000 ft");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        baseAltitudeFt: 500,
      })
    ).toBe("#1 LIGHT 1.0000, 2.0000 · 3 NM · base 500 ft");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "EXTREME",
        topAltitudeFt: 9000,
      })
    ).toBe("#1 EXTREME 1.0000, 2.0000 · 3 NM · top 9000 ft");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        baseAltitudeFt: 0,
        topAltitudeFt: 0,
      })
    ).toBe("#1 LIGHT 1.0000, 2.0000 · 3 NM · 0–0 ft");
  });

  it("formats list coordinates to fixed 4 decimals without changing cell values", () => {
    const advected = {
      latitude: 35.54999812768139,
      longitude: 139.88130829413613,
      radiusNm: 10,
      intensity: "MODERATE" as const,
      driftSpeedKt: 25,
      driftHeadingDeg: 90,
    };
    expect(formatWeatherCellListLine(0, advected)).toBe(
      "#1 MODERATE 35.5500, 139.8813 · 10 NM · drift 25 kt / 090"
    );
    expect(advected.latitude).toBe(35.54999812768139);
    expect(advected.longitude).toBe(139.88130829413613);
    expect(
      formatWeatherCellListLine(0, {
        latitude: -35.55,
        longitude: -179.99995,
        radiusNm: 10,
        intensity: "LIGHT",
      })
    ).toBe("#1 LIGHT -35.5500, -180.0000 · 10 NM");
    expect(
      formatWeatherCellListLine(0, {
        latitude: -12.34567,
        longitude: 179.99994,
        radiusNm: 5,
        intensity: "HEAVY",
      })
    ).toBe("#1 HEAVY -12.3457, 179.9999 · 5 NM");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
      })
    ).toBe("#1 MODERATE 35.5500, 139.7800 · 10 NM");
  });

  it.each([
    [0, "000"],
    [90, "090"],
    [9.5, "009.5"],
    [90.25, "090.25"],
    [360, "360"],
    [0.5, "000.5"],
  ] as const)("formats drift heading %s as %s", (heading, expected) => {
    expect(formatDriftHeadingDeg(heading)).toBe(expected);
  });

  it.each([
    ["0", 0],
    ["150", 150],
  ] as const)("accepts drift speed boundary %s", (text, value) => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        driftSpeedKt: text,
        driftHeadingDeg: "090",
      })
    ).toEqual({
      ok: true,
      cell: {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        driftSpeedKt: value,
        driftHeadingDeg: 90,
      },
    });
  });

  it.each([
    ["0", 0],
    ["360", 360],
  ] as const)("accepts drift heading boundary %s", (text, value) => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        driftSpeedKt: "25",
        driftHeadingDeg: text,
      })
    ).toEqual({
      ok: true,
      cell: {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        driftSpeedKt: 25,
        driftHeadingDeg: value,
      },
    });
  });

  it("rejects drift speed above 150", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        driftSpeedKt: "150.01",
        driftHeadingDeg: "090",
      })
    ).toEqual({
      ok: false,
      message: "Drift speed must be a number from 0 to 150 kt",
    });
  });

  it("rejects drift heading above 360", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        driftSpeedKt: "25",
        driftHeadingDeg: "360.01",
      })
    ).toEqual({
      ok: false,
      message: "Drift heading must be a number from 0 to 360 degrees",
    });
  });

  it("rejects negative drift speed and heading", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        driftSpeedKt: "-0.1",
        driftHeadingDeg: "090",
      })
    ).toEqual({
      ok: false,
      message: "Drift speed must be a number from 0 to 150 kt",
    });
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        driftSpeedKt: "10",
        driftHeadingDeg: "-0.1",
      })
    ).toEqual({
      ok: false,
      message: "Drift heading must be a number from 0 to 360 degrees",
    });
  });

  it("requires heading when drift speed is greater than 0", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        driftSpeedKt: "12",
        driftHeadingDeg: "",
      })
    ).toEqual({
      ok: false,
      message: "Drift heading is required when drift speed is greater than 0",
    });
  });

  it("requires speed when drift heading is set", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        driftSpeedKt: "",
        driftHeadingDeg: "180",
      })
    ).toEqual({
      ok: false,
      message: "Drift speed is required when drift heading is set",
    });
  });

  it("allows drift speed 0 without a heading", () => {
    const parsed = parseWeatherCellDraft({
      ...DEFAULT_WEATHER_CELL_DRAFT,
      driftSpeedKt: "0",
      driftHeadingDeg: "",
    });
    expect(parsed).toEqual({
      ok: true,
      cell: {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        driftSpeedKt: 0,
      },
    });
    if (parsed.ok) {
      expect(Object.keys(parsed.cell).sort()).toEqual([
        "driftSpeedKt",
        "intensity",
        "latitude",
        "longitude",
        "radiusNm",
      ]);
    }
  });

  it("allows drift speed 0 with a heading", () => {
    expect(
      parseWeatherCellDraft({
        ...DEFAULT_WEATHER_CELL_DRAFT,
        driftSpeedKt: "0",
        driftHeadingDeg: "45",
      })
    ).toEqual({
      ok: true,
      cell: {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        driftSpeedKt: 0,
        driftHeadingDeg: 45,
      },
    });
  });

  it("formats list lines with drift when present", () => {
    expect(
      formatWeatherCellListLine(0, {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        driftSpeedKt: 25,
        driftHeadingDeg: 90,
      })
    ).toBe("#1 MODERATE 35.5500, 139.7800 · 10 NM · drift 25 kt / 090");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
        baseAltitudeFt: 1000,
        topAltitudeFt: 8000,
        driftSpeedKt: 25,
        driftHeadingDeg: 9.5,
      })
    ).toBe(
      "#1 MODERATE 35.5500, 139.7800 · 10 NM · 1000–8000 ft · drift 25 kt / 009.5"
    );
    expect(
      formatWeatherCellListLine(0, {
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        driftSpeedKt: 0,
      })
    ).toBe("#1 LIGHT 1.0000, 2.0000 · 3 NM · drift 0 kt");
    expect(
      formatWeatherCellListLine(0, {
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "LIGHT",
        driftSpeedKt: null,
        driftHeadingDeg: null,
      })
    ).toBe("#1 LIGHT 1.0000, 2.0000 · 3 NM");
    const headingOnly = formatWeatherCellListLine(0, {
      latitude: 1,
      longitude: 2,
      radiusNm: 3,
      intensity: "LIGHT",
      driftHeadingDeg: 90,
    });
    expect(headingOnly).toBe("#1 LIGHT 1.0000, 2.0000 · 3 NM");
    expect(headingOnly).not.toContain("drift");
    expect(headingOnly).not.toContain("undefined");
    const headingOnlyUndefinedSpeed = formatWeatherCellListLine(0, {
      latitude: 1,
      longitude: 2,
      radiusNm: 3,
      intensity: "LIGHT",
      driftSpeedKt: undefined,
      driftHeadingDeg: 90,
    });
    expect(headingOnlyUndefinedSpeed).toBe("#1 LIGHT 1.0000, 2.0000 · 3 NM");
    expect(headingOnlyUndefinedSpeed).not.toContain("drift");
  });
});
