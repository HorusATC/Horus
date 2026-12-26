import type {
  AutoSpawnIntervalSeconds,
  AutoSpawnMaxAircraft,
} from "@/utility/scenario/autoSpawnTemplates";

export const AUTO_SPAWN_DIFFICULTY_IDS = [
  "EASY",
  "NORMAL",
  "HARD",
  "CUSTOM",
] as const;

export type AutoSpawnDifficultyId = (typeof AUTO_SPAWN_DIFFICULTY_IDS)[number];

type AutoSpawnDifficultyPresetValues = {
  intervalSeconds: AutoSpawnIntervalSeconds;
  maxAircraft: AutoSpawnMaxAircraft;
};

export const AUTO_SPAWN_DIFFICULTY_PRESETS: Readonly<
  Record<"EASY" | "NORMAL" | "HARD", AutoSpawnDifficultyPresetValues>
> = {
  EASY: { intervalSeconds: 120, maxAircraft: 5 },
  NORMAL: { intervalSeconds: 60, maxAircraft: 10 },
  HARD: { intervalSeconds: 30, maxAircraft: 20 },
};

export const DEFAULT_AUTO_SPAWN_DIFFICULTY_ID: AutoSpawnDifficultyId = "NORMAL";

export function difficultyForAutoSpawnValues(
  intervalSeconds: AutoSpawnIntervalSeconds,
  maxAircraft: AutoSpawnMaxAircraft
): AutoSpawnDifficultyId {
  const entries = Object.entries(AUTO_SPAWN_DIFFICULTY_PRESETS) as Array<
    ["EASY" | "NORMAL" | "HARD", AutoSpawnDifficultyPresetValues]
  >;
  for (const [id, values] of entries) {
    if (
      values.intervalSeconds === intervalSeconds &&
      values.maxAircraft === maxAircraft
    ) {
      return id;
    }
  }
  return "CUSTOM";
}
