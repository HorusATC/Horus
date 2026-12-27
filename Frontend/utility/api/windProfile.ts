import type { components } from "@/types/api.generated";

export type WindProfileLevel = components["schemas"]["WindProfileLevelDto"];

function isPlainLevelRecord(entry: unknown): entry is Record<string, unknown> {
  return entry !== null && typeof entry === "object" && !Array.isArray(entry);
}

function isIntegerNumber(value: unknown): value is number {
  if (typeof value !== "number") {
    return false;
  }
  return Number.isInteger(Number(value));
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
      !isIntegerNumber(altitudeFt) ||
      !isIntegerNumber(directionDeg) ||
      !isIntegerNumber(speedKt)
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

export function windProfileLevelsEqual(
  left: readonly WindProfileLevel[],
  right: readonly WindProfileLevel[]
): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index += 1) {
    const leftLevel = left[index];
    const rightLevel = right[index];
    if (leftLevel === undefined || rightLevel === undefined) {
      return false;
    }
    if (
      leftLevel.altitudeFt !== rightLevel.altitudeFt ||
      leftLevel.directionDeg !== rightLevel.directionDeg ||
      leftLevel.speedKt !== rightLevel.speedKt
    ) {
      return false;
    }
  }
  return true;
}

export function formatWindProfileLevelLine(level: WindProfileLevel): string {
  return `${level.altitudeFt}ft ${level.directionDeg}° ${level.speedKt}kt`;
}
