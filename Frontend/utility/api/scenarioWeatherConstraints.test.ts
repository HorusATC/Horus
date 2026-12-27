import {
  WEATHER_ALTITUDE_FT_MAX,
  WEATHER_ALTITUDE_FT_MIN,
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
  assertWeather,
  weatherCellConstraintIssue,
  windProfileAscendingIssue,
  windProfileLevelConstraintIssue,
} from "./scenario";

const valid = {
  latitude: 35,
  longitude: 139,
  radiusNm: 10,
  intensity: "MODERATE",
  baseAltitudeFt: null as number | null,
  topAltitudeFt: null as number | null,
  driftSpeedKt: null as number | null,
  driftHeadingDeg: null as number | null,
};

describe("weatherCellConstraintIssue", () => {
  it("rejects out-of-range coordinates radius and intensity", () => {
    expect(weatherCellConstraintIssue({ ...valid, latitude: 91 })).toBe(
      "latitude"
    );
    expect(weatherCellConstraintIssue({ ...valid, longitude: -181 })).toBe(
      "longitude"
    );
    expect(
      weatherCellConstraintIssue({
        ...valid,
        radiusNm: WEATHER_RADIUS_NM_MAX + 1,
      })
    ).toBe("radiusNm");
    expect(weatherCellConstraintIssue({ ...valid, intensity: "GALE" })).toBe(
      "intensity"
    );
  });

  it("rejects invalid altitude bands and drift pairing", () => {
    expect(weatherCellConstraintIssue({ ...valid, baseAltitudeFt: 1.5 })).toBe(
      "baseAltitudeFt"
    );
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: WEATHER_ALTITUDE_FT_MAX + 1,
      })
    ).toBe("baseAltitudeFt");
    expect(weatherCellConstraintIssue({ ...valid, topAltitudeFt: -1 })).toBe(
      "topAltitudeFt"
    );
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: 2000,
        topAltitudeFt: 1000,
      })
    ).toBe("baseAboveTop");
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: WEATHER_ALTITUDE_FT_MAX,
        topAltitudeFt: WEATHER_ALTITUDE_FT_MAX - 1,
      })
    ).toBe("baseAboveTop");
    expect(
      weatherCellConstraintIssue({
        ...valid,
        driftSpeedKt: WEATHER_DRIFT_SPEED_KT_MAX + 1,
      })
    ).toBe("driftSpeedKt");
    expect(weatherCellConstraintIssue({ ...valid, driftHeadingDeg: 400 })).toBe(
      "driftHeadingDeg"
    );
    expect(weatherCellConstraintIssue({ ...valid, driftSpeedKt: 10 })).toBe(
      "driftHeadingRequired"
    );
    expect(weatherCellConstraintIssue({ ...valid, driftHeadingDeg: 90 })).toBe(
      "driftSpeedRequired"
    );
    expect(
      weatherCellConstraintIssue({
        ...valid,
        driftSpeedKt: Number.NaN,
      })
    ).toBe("driftSpeedKt");
    expect(
      weatherCellConstraintIssue({
        ...valid,
        driftHeadingDeg: Number.POSITIVE_INFINITY,
      })
    ).toBe("driftHeadingDeg");
  });

  it("accepts valid cells including equal altitudes and zero drift with heading", () => {
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: 1000,
        topAltitudeFt: 1000,
        driftSpeedKt: 0,
        driftHeadingDeg: 360,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: null,
        topAltitudeFt: null,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: null,
        topAltitudeFt: 5000,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: 5000,
        topAltitudeFt: null,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: null,
        topAltitudeFt: WEATHER_ALTITUDE_FT_MIN,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: WEATHER_ALTITUDE_FT_MAX,
        topAltitudeFt: null,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: WEATHER_ALTITUDE_FT_MIN,
        topAltitudeFt: WEATHER_ALTITUDE_FT_MIN,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: WEATHER_ALTITUDE_FT_MAX,
        topAltitudeFt: WEATHER_ALTITUDE_FT_MAX,
      })
    ).toBeNull();
  });

  it("accepts inclusive cell limits and rejects just-outside values", () => {
    expect(weatherCellConstraintIssue({ ...valid, latitude: -90 })).toBeNull();
    expect(weatherCellConstraintIssue({ ...valid, latitude: 90 })).toBeNull();
    expect(weatherCellConstraintIssue({ ...valid, latitude: -90.1 })).toBe(
      "latitude"
    );
    expect(
      weatherCellConstraintIssue({ ...valid, longitude: -180 })
    ).toBeNull();
    expect(weatherCellConstraintIssue({ ...valid, longitude: 180 })).toBeNull();
    expect(weatherCellConstraintIssue({ ...valid, longitude: -180.1 })).toBe(
      "longitude"
    );
    expect(weatherCellConstraintIssue({ ...valid, longitude: 180.1 })).toBe(
      "longitude"
    );
    expect(
      weatherCellConstraintIssue({
        ...valid,
        radiusNm: WEATHER_RADIUS_NM_MIN,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        radiusNm: WEATHER_RADIUS_NM_MAX,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        radiusNm: WEATHER_RADIUS_NM_MIN - 0.1,
      })
    ).toBe("radiusNm");
    expect(
      weatherCellConstraintIssue({
        ...valid,
        baseAltitudeFt: WEATHER_ALTITUDE_FT_MIN - 1,
      })
    ).toBe("baseAltitudeFt");
    expect(
      weatherCellConstraintIssue({
        ...valid,
        topAltitudeFt: WEATHER_ALTITUDE_FT_MAX + 1,
      })
    ).toBe("topAltitudeFt");
    expect(
      weatherCellConstraintIssue({
        ...valid,
        driftSpeedKt: WEATHER_DRIFT_SPEED_KT_MIN,
        driftHeadingDeg: WEATHER_DRIFT_HEADING_DEG_MIN,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        driftSpeedKt: WEATHER_DRIFT_SPEED_KT_MAX,
        driftHeadingDeg: WEATHER_DRIFT_HEADING_DEG_MAX,
      })
    ).toBeNull();
    expect(
      weatherCellConstraintIssue({
        ...valid,
        driftSpeedKt: WEATHER_DRIFT_SPEED_KT_MIN - 1,
        driftHeadingDeg: 90,
      })
    ).toBe("driftSpeedKt");
    expect(
      weatherCellConstraintIssue({
        ...valid,
        driftSpeedKt: 10,
        driftHeadingDeg: WEATHER_DRIFT_HEADING_DEG_MIN - 1,
      })
    ).toBe("driftHeadingDeg");
    expect(
      weatherCellConstraintIssue({
        ...valid,
        driftSpeedKt: 10,
        driftHeadingDeg: Number.NaN,
      })
    ).toBe("driftHeadingDeg");
  });
});

describe("windProfileLevelConstraintIssue", () => {
  it("rejects non-integers and out-of-range fields", () => {
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: 1.5,
        directionDeg: 90,
        speedKt: 10,
      })
    ).toBe("altitudeFt");
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: 0,
        directionDeg: 0,
        speedKt: 10,
      })
    ).toBe("directionDeg");
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: 0,
        directionDeg: 90,
        speedKt: 100,
      })
    ).toBe("speedKt");
  });

  it("accepts inclusive range boundaries", () => {
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: WEATHER_ALTITUDE_FT_MIN,
        directionDeg: WIND_DIRECTION_DEG_MIN,
        speedKt: WIND_SPEED_KT_MIN,
      })
    ).toBeNull();
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: WEATHER_ALTITUDE_FT_MAX,
        directionDeg: WIND_DIRECTION_DEG_MAX,
        speedKt: WIND_SPEED_KT_MAX,
      })
    ).toBeNull();
  });

  it("rejects each wind field independently at the shared limits", () => {
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: WEATHER_ALTITUDE_FT_MAX + 1,
        directionDeg: WIND_DIRECTION_DEG_MIN,
        speedKt: WIND_SPEED_KT_MIN,
      })
    ).toBe("altitudeFt");
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: WEATHER_ALTITUDE_FT_MIN,
        directionDeg: WIND_DIRECTION_DEG_MAX + 1,
        speedKt: WIND_SPEED_KT_MIN,
      })
    ).toBe("directionDeg");
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: WEATHER_ALTITUDE_FT_MIN,
        directionDeg: WIND_DIRECTION_DEG_MIN,
        speedKt: WIND_SPEED_KT_MAX + 1,
      })
    ).toBe("speedKt");
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: WEATHER_ALTITUDE_FT_MIN,
        directionDeg: WIND_DIRECTION_DEG_MIN,
        speedKt: 1.5,
      })
    ).toBe("speedKt");
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: WEATHER_ALTITUDE_FT_MIN - 1,
        directionDeg: WIND_DIRECTION_DEG_MIN,
        speedKt: WIND_SPEED_KT_MIN,
      })
    ).toBe("altitudeFt");
    expect(
      windProfileLevelConstraintIssue({
        altitudeFt: WEATHER_ALTITUDE_FT_MIN,
        directionDeg: WIND_DIRECTION_DEG_MIN,
        speedKt: WIND_SPEED_KT_MIN - 1,
      })
    ).toBe("speedKt");
  });
});

describe("windProfileAscendingIssue", () => {
  it("rejects non-ascending and sparse altitudes", () => {
    expect(windProfileAscendingIssue([0, 1000])).toBeNull();
    expect(windProfileAscendingIssue([0, 0])).toBe("notAscending");
    expect(windProfileAscendingIssue([1000, 0])).toBe("notAscending");
    expect(
      windProfileAscendingIssue([undefined as unknown as number, 10])
    ).toBe("notAscending");
    expect(
      windProfileAscendingIssue([10, undefined as unknown as number])
    ).toBe("notAscending");
  });
});

describe("assertWeather field check order", () => {
  it("reports latitude before radiusNm type errors on multi-invalid cells", () => {
    expect(() =>
      assertWeather({
        cells: [
          {
            latitude: 91,
            longitude: 139,
            radiusNm: "x",
            intensity: "LIGHT",
          },
        ],
      })
    ).toThrow("Invalid weather.cells[0].latitude: must be in [-90, 90]");
  });

  it("rejects out-of-range cell altitudes with the shared altitude limits", () => {
    expect(() =>
      assertWeather({
        cells: [
          {
            latitude: 35,
            longitude: 139,
            radiusNm: 10,
            intensity: "LIGHT",
            baseAltitudeFt: WEATHER_ALTITUDE_FT_MAX + 1,
          },
        ],
      })
    ).toThrow(
      `Invalid weather.cells[0].baseAltitudeFt: must be in [0, ${WEATHER_ALTITUDE_FT_MAX}]`
    );
    expect(() =>
      assertWeather({
        cells: [
          {
            latitude: 35,
            longitude: 139,
            radiusNm: 10,
            intensity: "LIGHT",
            topAltitudeFt: -1,
          },
        ],
      })
    ).toThrow("Invalid weather.cells[0].topAltitudeFt: must be in [0, 60000]");
  });
});
