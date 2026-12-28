import {
  DEFAULT_WIND_PROFILE_DRAFT,
  MAX_WIND_PROFILE_LEVELS,
  canAddWindProfileLevel,
  formatWindProfileListLine,
  parseWindProfileLevelDraft,
  parseWindProfileLevelsForApply,
  sortWindProfileLevelsAscending,
  windProfileDraftFromLevel,
} from "./windProfileDraft";

describe("windProfileDraft", () => {
  it("prefills a draft from a level", () => {
    expect(
      windProfileDraftFromLevel({
        altitudeFt: 5000,
        directionDeg: 180,
        speedKt: 25,
      })
    ).toEqual({
      altitudeFt: "5000",
      directionDeg: "180",
      speedKt: "25",
    });
  });

  it("parses a valid add draft", () => {
    expect(parseWindProfileLevelDraft(DEFAULT_WIND_PROFILE_DRAFT, [])).toEqual({
      ok: true,
      level: { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
    });
  });

  it("accepts inclusive constraint bounds", () => {
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "0", directionDeg: "1", speedKt: "0" },
        []
      )
    ).toEqual({
      ok: true,
      level: { altitudeFt: 0, directionDeg: 1, speedKt: 0 },
    });
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "60000", directionDeg: "360", speedKt: "99" },
        []
      )
    ).toEqual({
      ok: true,
      level: { altitudeFt: 60000, directionDeg: 360, speedKt: 99 },
    });
  });

  it("rejects out-of-range altitude", () => {
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "60001", directionDeg: "270", speedKt: "10" },
        []
      )
    ).toEqual({
      ok: false,
      message: "Altitude must be a whole number from 0 to 60000",
    });
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "-1", directionDeg: "270", speedKt: "10" },
        []
      )
    ).toEqual({
      ok: false,
      message: "Altitude must be a whole number from 0 to 60000",
    });
  });

  it("rejects out-of-range direction", () => {
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "3000", directionDeg: "0", speedKt: "10" },
        []
      )
    ).toEqual({
      ok: false,
      message: "Direction must be a whole number from 1 to 360",
    });
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "3000", directionDeg: "361", speedKt: "10" },
        []
      )
    ).toEqual({
      ok: false,
      message: "Direction must be a whole number from 1 to 360",
    });
  });

  it("rejects out-of-range speed", () => {
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "3000", directionDeg: "270", speedKt: "100" },
        []
      )
    ).toEqual({
      ok: false,
      message: "Speed must be a whole number from 0 to 99",
    });
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "3000", directionDeg: "270", speedKt: "-1" },
        []
      )
    ).toEqual({
      ok: false,
      message: "Speed must be a whole number from 0 to 99",
    });
  });

  it("rejects empty or non-integer draft fields", () => {
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "", directionDeg: "270", speedKt: "10" },
        []
      )
    ).toEqual({
      ok: false,
      message: "Altitude must be a whole number from 0 to 60000",
    });
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "3000.5", directionDeg: "270", speedKt: "10" },
        []
      )
    ).toEqual({
      ok: false,
      message: "Altitude must be a whole number from 0 to 60000",
    });
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "3000", directionDeg: "abc", speedKt: "10" },
        []
      )
    ).toEqual({
      ok: false,
      message: "Direction must be a whole number from 1 to 360",
    });
    expect(
      parseWindProfileLevelDraft(
        { altitudeFt: "3000", directionDeg: "270", speedKt: "" },
        []
      )
    ).toEqual({
      ok: false,
      message: "Speed must be a whole number from 0 to 99",
    });
  });

  it("rejects duplicate altitude against siblings", () => {
    expect(
      parseWindProfileLevelDraft(DEFAULT_WIND_PROFILE_DRAFT, [3000])
    ).toEqual({
      ok: false,
      message: "Altitudes must be strictly ascending",
    });
  });

  it("sorts levels ascending", () => {
    expect(
      sortWindProfileLevelsAscending([
        { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
        { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
      ])
    ).toEqual([
      { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
      { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
    ]);
  });

  it("validates apply payload", () => {
    expect(
      parseWindProfileLevelsForApply([
        { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
        { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
      ])
    ).toEqual({
      ok: true,
      levels: [
        { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
        { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
      ],
    });
  });

  it("accepts an empty apply list", () => {
    expect(parseWindProfileLevelsForApply([])).toEqual({
      ok: true,
      levels: [],
    });
  });

  it("accepts apply at the level cap", () => {
    const levels = Array.from({ length: MAX_WIND_PROFILE_LEVELS }, (_, i) => ({
      altitudeFt: (i + 1) * 1000,
      directionDeg: 270,
      speedKt: 10,
    }));
    expect(parseWindProfileLevelsForApply(levels)).toEqual({
      ok: true,
      levels,
    });
  });

  it("rejects apply when over cap", () => {
    const levels = Array.from(
      { length: MAX_WIND_PROFILE_LEVELS + 1 },
      (_, i) => ({
        altitudeFt: (i + 1) * 1000,
        directionDeg: 270,
        speedKt: 10,
      })
    );
    expect(parseWindProfileLevelsForApply(levels)).toEqual({
      ok: false,
      message: `Maximum ${MAX_WIND_PROFILE_LEVELS} wind profile levels`,
    });
  });

  it("rejects apply when a level is outside wind constraints", () => {
    expect(
      parseWindProfileLevelsForApply([
        { altitudeFt: 3000, directionDeg: 0, speedKt: 10 },
      ])
    ).toEqual({
      ok: false,
      message: "Direction must be a whole number from 1 to 360",
    });
    expect(
      parseWindProfileLevelsForApply([
        { altitudeFt: -1, directionDeg: 270, speedKt: 10 },
      ])
    ).toEqual({
      ok: false,
      message: "Altitude must be a whole number from 0 to 60000",
    });
    expect(
      parseWindProfileLevelsForApply([
        { altitudeFt: 3000, directionDeg: 270, speedKt: 100 },
      ])
    ).toEqual({
      ok: false,
      message: "Speed must be a whole number from 0 to 99",
    });
  });

  it("rejects apply when altitudes are not strictly ascending after sort", () => {
    expect(
      parseWindProfileLevelsForApply([
        { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
        { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
      ])
    ).toEqual({
      ok: false,
      message: "Altitudes must be strictly ascending",
    });
  });

  it("formats list lines with index", () => {
    expect(
      formatWindProfileListLine(0, {
        altitudeFt: 3000,
        directionDeg: 270,
        speedKt: 10,
      })
    ).toBe("#1 3000ft 270° 10kt");
    expect(
      formatWindProfileListLine(1, {
        altitudeFt: 10000,
        directionDeg: 240,
        speedKt: 40,
      })
    ).toBe("#2 10000ft 240° 40kt");
  });

  it("reports cap availability", () => {
    expect(canAddWindProfileLevel(0)).toBe(true);
    expect(canAddWindProfileLevel(MAX_WIND_PROFILE_LEVELS - 1)).toBe(true);
    expect(canAddWindProfileLevel(MAX_WIND_PROFILE_LEVELS)).toBe(false);
  });
});
