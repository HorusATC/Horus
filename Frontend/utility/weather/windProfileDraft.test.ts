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

  it("rejects duplicate altitude against siblings", () => {
    expect(
      parseWindProfileLevelDraft(DEFAULT_WIND_PROFILE_DRAFT, [3000])
    ).toEqual({
      ok: false,
      message: "Altitudes must be strictly ascending",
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

  it("formats list lines with index", () => {
    expect(
      formatWindProfileListLine(0, {
        altitudeFt: 3000,
        directionDeg: 270,
        speedKt: 10,
      })
    ).toBe("#1 3000ft 270° 10kt");
  });

  it("reports cap availability", () => {
    expect(canAddWindProfileLevel(0)).toBe(true);
    expect(canAddWindProfileLevel(MAX_WIND_PROFILE_LEVELS)).toBe(false);
  });
});
