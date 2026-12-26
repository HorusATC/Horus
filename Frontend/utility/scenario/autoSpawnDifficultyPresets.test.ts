import {
  AUTO_SPAWN_DIFFICULTY_IDS,
  AUTO_SPAWN_DIFFICULTY_PRESETS,
  DEFAULT_AUTO_SPAWN_DIFFICULTY_ID,
  difficultyForAutoSpawnValues,
} from "./autoSpawnDifficultyPresets";

describe("autoSpawnDifficultyPresets", () => {
  it("lists EASY NORMAL HARD CUSTOM with NORMAL as default", () => {
    expect([...AUTO_SPAWN_DIFFICULTY_IDS]).toEqual([
      "EASY",
      "NORMAL",
      "HARD",
      "CUSTOM",
    ]);
    expect(DEFAULT_AUTO_SPAWN_DIFFICULTY_ID).toBe("NORMAL");
  });

  it("maps EASY NORMAL HARD to interval and cap", () => {
    expect(AUTO_SPAWN_DIFFICULTY_PRESETS).toEqual({
      EASY: { intervalSeconds: 120, maxAircraft: 5 },
      NORMAL: { intervalSeconds: 60, maxAircraft: 10 },
      HARD: { intervalSeconds: 30, maxAircraft: 20 },
    });
  });

  it("resolves matching values to the preset id", () => {
    expect(difficultyForAutoSpawnValues(120, 5)).toBe("EASY");
    expect(difficultyForAutoSpawnValues(60, 10)).toBe("NORMAL");
    expect(difficultyForAutoSpawnValues(30, 20)).toBe("HARD");
  });

  it("resolves values that match no preset to CUSTOM", () => {
    expect(difficultyForAutoSpawnValues(15, 10)).toBe("CUSTOM");
    expect(difficultyForAutoSpawnValues(60, 5)).toBe("CUSTOM");
    expect(difficultyForAutoSpawnValues(30, 10)).toBe("CUSTOM");
    expect(difficultyForAutoSpawnValues(180, 50)).toBe("CUSTOM");
  });
});
