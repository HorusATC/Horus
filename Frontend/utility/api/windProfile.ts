import type { components } from "@/types/api.generated";

export type WindProfileLevel = components["schemas"]["WindProfileLevelDto"];

function isPlainLevelRecord(entry: unknown): entry is Record<string, unknown> {
  return entry !== null && typeof entry === "object" && !Array.isArray(entry);
}

export function parseWindProfileLevels(
  value: unknown
): WindProfileLevel[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const levels: WindProfileLevel[] = [];
  for (const entry of value) {
    if (!isPlainLevelRecord(entry)) {
      return null;
    }
    const altitudeFt = entry.altitudeFt;
    const directionDeg = entry.directionDeg;
    const speedKt = entry.speedKt;
    if (
      !Number.isInteger(altitudeFt) ||
      !Number.isInteger(directionDeg) ||
      !Number.isInteger(speedKt)
    ) {
      return null;
    }
    levels.push({
      altitudeFt,
      directionDeg,
      speedKt,
    });
  }
  levels.sort((left, right) => left.altitudeFt - right.altitudeFt);
  return levels;
}

export function formatWindProfileLevelLine(level: WindProfileLevel): string {
  return `${level.altitudeFt}ft ${level.directionDeg}° ${level.speedKt}kt`;
}
