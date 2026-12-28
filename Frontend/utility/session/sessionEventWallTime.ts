export function normalizeWallTime(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  if (typeof value === "number") {
    const text = String(value);
    if (text !== "NaN" && text !== "Infinity" && text !== "-Infinity") {
      return text;
    }
  }
  return null;
}
