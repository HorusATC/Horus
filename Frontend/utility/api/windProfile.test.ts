import {
  formatWindProfileLevelLine,
  parseWindProfileLevels,
  windProfileLevelsEqual,
  type WindProfileLevel,
} from "./windProfile";

describe("parseWindProfileLevels", () => {
  it("returns null when the value is absent", () => {
    expect(parseWindProfileLevels(undefined)).toBeNull();
  });

  it("returns null when the value is null", () => {
    expect(parseWindProfileLevels(null)).toBeNull();
  });

  it("returns null when the value is an empty array", () => {
    expect(parseWindProfileLevels([])).toBeNull();
  });

  it("returns null when the value is not an array", () => {
    expect(parseWindProfileLevels("not-an-array")).toBeNull();
    expect(parseWindProfileLevels(1)).toBeNull();
    expect(parseWindProfileLevels({ altitudeFt: 1 })).toBeNull();
  });

  it("returns levels sorted by ascending altitude", () => {
    expect(
      parseWindProfileLevels([
        { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
        { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
      ])
    ).toEqual([
      { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
      { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
    ]);
  });

  it("returns null when any entry is not a plain object", () => {
    expect(
      parseWindProfileLevels([
        { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
        null,
      ])
    ).toBeNull();
    expect(
      parseWindProfileLevels([
        Object.assign(() => undefined, {
          altitudeFt: 3000,
          directionDeg: 240,
          speedKt: 15,
        }),
      ])
    ).toBeNull();
  });

  it("returns null when an entry is an array with level-like fields", () => {
    const arrayEntry = Object.assign([3000, 240, 15], {
      altitudeFt: 3000,
      directionDeg: 240,
      speedKt: 15,
    });
    expect(parseWindProfileLevels([arrayEntry])).toBeNull();
  });

  it("returns null when any field is not an integer", () => {
    expect(
      parseWindProfileLevels([
        { altitudeFt: 3000.5, directionDeg: 240, speedKt: 15 },
      ])
    ).toBeNull();
    expect(
      parseWindProfileLevels([
        { altitudeFt: 3000, directionDeg: "240", speedKt: 15 },
      ])
    ).toBeNull();
    expect(
      parseWindProfileLevels([
        { altitudeFt: "3000", directionDeg: 240, speedKt: 15 },
      ])
    ).toBeNull();
    expect(
      parseWindProfileLevels([
        { altitudeFt: 3000, directionDeg: 240, speedKt: "15" },
      ])
    ).toBeNull();
    expect(
      parseWindProfileLevels([
        { altitudeFt: 3000, directionDeg: 240, speedKt: Number.NaN },
      ])
    ).toBeNull();
    expect(
      parseWindProfileLevels([{ altitudeFt: 3000, directionDeg: 240 }])
    ).toBeNull();
  });

  it("keeps a single valid level", () => {
    expect(
      parseWindProfileLevels([{ altitudeFt: 0, directionDeg: 360, speedKt: 0 }])
    ).toEqual([{ altitudeFt: 0, directionDeg: 360, speedKt: 0 }]);
  });
});

describe("windProfileLevelsEqual", () => {
  const base = [
    { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
    { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
  ];

  it("treats matching levels as equal", () => {
    expect(windProfileLevelsEqual(base, [...base])).toBe(true);
  });

  it("treats two empty lists as equal", () => {
    expect(windProfileLevelsEqual([], [])).toBe(true);
  });

  it("rejects different lengths", () => {
    expect(windProfileLevelsEqual(base, base.slice(0, 1))).toBe(false);
  });

  it("rejects a changed altitude", () => {
    expect(
      windProfileLevelsEqual(base, [
        { altitudeFt: 4000, directionDeg: 240, speedKt: 15 },
        { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
      ])
    ).toBe(false);
  });

  it("rejects a changed direction", () => {
    expect(
      windProfileLevelsEqual(base, [
        { altitudeFt: 3000, directionDeg: 250, speedKt: 15 },
        { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
      ])
    ).toBe(false);
  });

  it("rejects sparse lists that share a length", () => {
    const sparseLeft: WindProfileLevel[] = [];
    sparseLeft[1] = { altitudeFt: 3000, directionDeg: 240, speedKt: 15 };
    const denseRight: WindProfileLevel[] = [
      { altitudeFt: 0, directionDeg: 0, speedKt: 0 },
      { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
    ];
    expect(windProfileLevelsEqual(sparseLeft, denseRight)).toBe(false);

    const denseLeft: WindProfileLevel[] = [
      { altitudeFt: 0, directionDeg: 0, speedKt: 0 },
      { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
    ];
    const sparseRight: WindProfileLevel[] = [];
    sparseRight[1] = { altitudeFt: 3000, directionDeg: 240, speedKt: 15 };
    expect(windProfileLevelsEqual(denseLeft, sparseRight)).toBe(false);
  });

  it("rejects a changed speed", () => {
    expect(
      windProfileLevelsEqual(base, [
        { altitudeFt: 3000, directionDeg: 240, speedKt: 20 },
        { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
      ])
    ).toBe(false);
  });
});

describe("formatWindProfileLevelLine", () => {
  it("formats altitude direction and speed", () => {
    expect(
      formatWindProfileLevelLine({
        altitudeFt: 3000,
        directionDeg: 240,
        speedKt: 15,
      })
    ).toBe("3000ft 240° 15kt");
  });

  it("formats zero altitude and calm speed", () => {
    expect(
      formatWindProfileLevelLine({
        altitudeFt: 0,
        directionDeg: 90,
        speedKt: 0,
      })
    ).toBe("0ft 90° 0kt");
  });
});
