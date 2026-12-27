import {
  WEATHER_ALTITUDE_BAND_DEFAULT,
  WEATHER_ALTITUDE_BANDS,
  weatherCellOverlapsBand,
} from "./weatherAltitudeBand";

describe("weatherCellOverlapsBand", () => {
  it("defaults the band enum to ALL", () => {
    expect(WEATHER_ALTITUDE_BAND_DEFAULT).toBe("ALL");
    expect(WEATHER_ALTITUDE_BANDS[0]).toBe("ALL");
  });

  it("returns true for ALL regardless of cell altitudes", () => {
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 50000, topAltitudeFt: 55000 },
        "ALL"
      )
    ).toBe(true);
    expect(weatherCellOverlapsBand({}, "ALL")).toBe(true);
  });

  it("treats inclusive edges as overlapping", () => {
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 10000, topAltitudeFt: 15000 },
        "SFC_10000"
      )
    ).toBe(true);
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 5000, topAltitudeFt: 10000 },
        "10000_FL200"
      )
    ).toBe(true);
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 20000, topAltitudeFt: 25000 },
        "10000_FL200"
      )
    ).toBe(true);
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 40000, topAltitudeFt: 45000 },
        "FL300_FL400"
      )
    ).toBe(true);
  });

  it("rejects cells that do not touch the band", () => {
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 10001, topAltitudeFt: 15000 },
        "SFC_10000"
      )
    ).toBe(false);
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 0, topAltitudeFt: 9999 },
        "10000_FL200"
      )
    ).toBe(false);
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 20000, topAltitudeFt: 40000 },
        "SFC_10000"
      )
    ).toBe(false);
  });

  it("uses missing base 0 ft and missing top 60000 ft", () => {
    expect(weatherCellOverlapsBand({ topAltitudeFt: 5000 }, "SFC_10000")).toBe(
      true
    );
    expect(
      weatherCellOverlapsBand({ baseAltitudeFt: 50000 }, "FL400_PLUS")
    ).toBe(true);
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: null, topAltitudeFt: null },
        "ALL"
      )
    ).toBe(true);
  });

  it("keeps unbanded cells visible in every closed and open band", () => {
    for (const band of WEATHER_ALTITUDE_BANDS) {
      expect(weatherCellOverlapsBand({}, band)).toBe(true);
      expect(
        weatherCellOverlapsBand(
          { baseAltitudeFt: null, topAltitudeFt: null },
          band
        )
      ).toBe(true);
    }
  });

  it("treats FL400+ as open-ended at and above 40000 ft", () => {
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 40000, topAltitudeFt: 41000 },
        "FL400_PLUS"
      )
    ).toBe(true);
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 39000, topAltitudeFt: 40000 },
        "FL400_PLUS"
      )
    ).toBe(true);
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 35000, topAltitudeFt: 39999 },
        "FL400_PLUS"
      )
    ).toBe(false);
    expect(
      weatherCellOverlapsBand(
        { baseAltitudeFt: 50000, topAltitudeFt: 60000 },
        "FL400_PLUS"
      )
    ).toBe(true);
  });
});
