import type { components } from "@/types/api.generated";

export const WEATHER_TIMEOUT_MS = 5000;

export const WEATHER_INTENSITIES = [
  "LIGHT",
  "MODERATE",
  "HEAVY",
  "EXTREME",
] as const;

export type WeatherIntensity = (typeof WEATHER_INTENSITIES)[number];

export type WeatherCell = {
  latitude: number;
  longitude: number;
  radiusNm: number;
  intensity: WeatherIntensity;
  baseAltitudeFt?: number | null;
  topAltitudeFt?: number | null;
};

export type WindProfileLevel = components["schemas"]["WindProfileLevelDto"];

type WeatherResponse = {
  cellCount: number;
  cells: WeatherCell[];
  windProfile?: WindProfileLevel[];
};

type WeatherFailureKind =
  | "http-error"
  | "network"
  | "invalid-response"
  | "aborted";

type WeatherResult =
  | { ok: true; data: WeatherResponse }
  | { ok: false; kind: WeatherFailureKind; message: string };

const INTENSITY_SET: ReadonlySet<string> = new Set(WEATHER_INTENSITIES);

function isOptionalAltitude(value: unknown): boolean {
  return (
    value === undefined || value === null || Number.isFinite(value as number)
  );
}

function parseWindProfileLevels(
  value: unknown
): WindProfileLevel[] | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!Array.isArray(value) || value.length === 0) {
    return undefined;
  }
  const levels: WindProfileLevel[] = [];
  for (const entry of value) {
    if (entry === null || typeof entry !== "object") {
      return undefined;
    }
    const item = entry as Record<string, unknown>;
    if (
      !Number.isInteger(item.altitudeFt) ||
      !Number.isInteger(item.directionDeg) ||
      !Number.isInteger(item.speedKt)
    ) {
      return undefined;
    }
    levels.push({
      altitudeFt: item.altitudeFt as number,
      directionDeg: item.directionDeg as number,
      speedKt: item.speedKt as number,
    });
  }
  levels.sort((a, b) => a.altitudeFt - b.altitudeFt);
  return levels;
}

export function formatWindProfileLevelLine(level: WindProfileLevel): string {
  return `${level.altitudeFt}ft ${level.directionDeg}° ${level.speedKt}kt`;
}

export function parseWeatherResponse(value: unknown): WeatherResponse | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const root = value as Record<string, unknown>;
  if (!Number.isInteger(root.cellCount) || !Array.isArray(root.cells)) {
    return null;
  }
  const cellCount = root.cellCount as number;
  if (root.cells.length !== cellCount) {
    return null;
  }

  const cells: WeatherCell[] = [];
  for (const entry of root.cells) {
    if (entry === null || typeof entry !== "object") {
      return null;
    }
    const item = entry as Record<string, unknown>;
    const latitude = item.latitude;
    const longitude = item.longitude;
    const radiusNm = item.radiusNm;
    const intensity = item.intensity;
    if (
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      typeof radiusNm !== "number" ||
      typeof intensity !== "string" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      !Number.isFinite(radiusNm) ||
      radiusNm <= 0 ||
      !INTENSITY_SET.has(intensity) ||
      !isOptionalAltitude(item.baseAltitudeFt) ||
      !isOptionalAltitude(item.topAltitudeFt)
    ) {
      return null;
    }
    cells.push({
      latitude,
      longitude,
      radiusNm,
      intensity: intensity as WeatherIntensity,
      baseAltitudeFt:
        item.baseAltitudeFt === undefined
          ? null
          : (item.baseAltitudeFt as number | null),
      topAltitudeFt:
        item.topAltitudeFt === undefined
          ? null
          : (item.topAltitudeFt as number | null),
    });
  }

  const parsed: WeatherResponse = { cellCount, cells };
  const windProfile = parseWindProfileLevels(root.windProfile);
  if (windProfile !== undefined) {
    parsed.windProfile = windProfile;
  }
  return parsed;
}

export async function fetchWeather(
  externalSignal?: AbortSignal
): Promise<WeatherResult> {
  if (externalSignal?.aborted) {
    return { ok: false, kind: "aborted", message: "Request aborted" };
  }

  const controller = new AbortController();
  const onExternalAbort = () => {
    controller.abort();
  };
  if (externalSignal !== undefined) {
    externalSignal.addEventListener("abort", onExternalAbort);
  }
  const timeoutId = setTimeout(() => controller.abort(), WEATHER_TIMEOUT_MS);

  try {
    const response = await fetch("/api/scenario/weather", {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        kind: "http-error",
        message: `HTTP ${response.status}`,
      };
    }
    const bodyText = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(bodyText) as unknown;
    } catch {
      return {
        ok: false,
        kind: "invalid-response",
        message: "Invalid JSON",
      };
    }
    const data = parseWeatherResponse(parsed);
    if (data === null) {
      return {
        ok: false,
        kind: "invalid-response",
        message: "Invalid weather schema",
      };
    }
    return { ok: true, data };
  } catch {
    if (externalSignal?.aborted) {
      return { ok: false, kind: "aborted", message: "Request aborted" };
    }
    return {
      ok: false,
      kind: "network",
      message: "Request timed out or failed",
    };
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal !== undefined) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}
